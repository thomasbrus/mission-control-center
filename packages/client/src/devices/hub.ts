import {
  LEGO_DEVICE_TYPE_ID,
  PYBRICKS_STATUS_FLAG,
  PYBRICKS_TELEMETRY_LEVEL,
  PYBRICKS_TELEMETRY_MANUFACTURER,
  getLegoDeviceName,
  isMotorWithRotationSensorDeviceId,
  type PybricksTelemetryLevel,
} from "../ble/constants"
import {
  ensureRuntimeRunning,
  stopUserProgram,
  type FlashProgress,
} from "../ble/flasher"
import {
  StdoutTelemetryDemuxer,
  decodeNativeForceSensorTelemetry,
  decodeNativeMotorTelemetry,
  encodeSetTelemetryLevel,
  parseCapabilities,
  parsePnpId,
  parsePybricksEvent,
  type HubCapabilities,
  type HubPnpId,
  type NativeTelemetryMessage,
} from "../ble/notifications"
import {
  decodeTelemetryPacket,
  encodeShutdownPayload,
  type AckPacket,
  type HelloPacket,
} from "../protocol/codec"
import {
  DEVICE_TYPE,
  HOST_OPCODE,
  PORT_NAMES,
  SENSOR_COLOR,
  getSensorColorName,
  portIndexToName,
  type DeviceTypeCode,
  type PortName,
} from "../protocol/constants"
import { CommandScheduler } from "../protocol/scheduler"
import type { BleTransport } from "../transport/types"
import { HubBattery, HubImu, HubLight, Motor } from "./devices"
import {
  SnapshotStore,
  createInitialSnapshot,
  type HubSnapshot,
  type SnapshotListener,
} from "./snapshot"

const MAX_STDOUT_LINES = 500

function clearMotorRuntimeTelemetry(
  motors: HubSnapshot["motors"]
): HubSnapshot["motors"] {
  const next: Partial<
    Record<PortName, NonNullable<HubSnapshot["motors"][PortName]>>
  > = {}
  let changed = false
  for (const port of PORT_NAMES) {
    const motor = motors[port]
    if (!motor) {
      continue
    }
    if (
      motor.hasTelemetry ||
      (motor.rawOffset ?? 0) !== 0 ||
      motor.busy ||
      motor.stalled
    ) {
      changed = true
      next[port] = {
        ...motor,
        hasTelemetry: false,
        rawOffset: 0,
        busy: false,
        stalled: false,
      }
    } else {
      next[port] = motor
    }
  }
  return changed ? next : motors
}

export interface ConnectHubOptions {
  transport: BleTransport
  watchdogTimeoutMs?: number
  /** Try starting slot 0 before uploading to reuse a matching runtime (default: false). */
  fastStart?: boolean
  helloTimeoutMs?: number
  postFlashHelloTimeoutMs?: number
  onFlashProgress?: (progress: FlashProgress) => void
}

export interface DisconnectHubOptions {
  /** Stop the running Pybricks user program before dropping BLE (default: true). */
  stopProgram?: boolean
}

export interface StartProgramOptions {
  /** Try starting slot 0 before uploading (default: true on an active BLE connection). */
  fastStart?: boolean
  helloTimeoutMs?: number
  postFlashHelloTimeoutMs?: number
  onFlashProgress?: (progress: FlashProgress) => void
}

export class Hub {
  readonly light: HubLight
  readonly battery: HubBattery
  readonly imu: HubImu
  readonly capabilities: HubCapabilities
  readonly pnpId: HubPnpId | null

  private readonly transport: BleTransport
  private readonly scheduler: CommandScheduler
  private readonly store: SnapshotStore
  private readonly motorMap = new Map<PortName, Motor>()
  private readonly unsubNotification: () => void
  private readonly unsubDisconnect: () => void
  private readonly stdoutDemuxer = new StdoutTelemetryDemuxer()
  private stdoutPartial = ""

  constructor(
    transport: BleTransport,
    capabilities: HubCapabilities,
    pnpId: HubPnpId | null,
    hello: HelloPacket,
    flashedOnConnect: boolean,
    watchdogTimeoutMs: number
  ) {
    this.transport = transport
    this.capabilities = capabilities
    this.pnpId = pnpId

    const heartbeatIntervalMs = Math.min(
      150,
      Math.max(50, Math.floor(watchdogTimeoutMs / 3))
    )

    this.scheduler = new CommandScheduler(transport, {
      maxWriteSize: capabilities.maxWriteSize,
      heartbeatIntervalMs,
      onTransportDisconnected: () => {
        this.handleTransportDisconnect("Hub disconnected")
      },
    })

    this.store = new SnapshotStore(
      createInitialSnapshot(
        transport.name,
        hello.hubType,
        hello.protocolVersion,
        hello.runtimeHash,
        hello.devices,
        flashedOnConnect
      )
    )

    this.light = new HubLight(this.scheduler, this.store)
    this.battery = new HubBattery(this.store)
    this.imu = new HubImu(this.store)

    for (let i = 0; i < hello.devices.length && i < PORT_NAMES.length; i++) {
      if (hello.devices[i] === DEVICE_TYPE.MOTOR) {
        const port = PORT_NAMES[i]!
        this.motorMap.set(port, new Motor(port, this.scheduler, this.store))
      }
    }

    this.unsubNotification = transport.onNotification((data) => {
      this.handleNotification(data)
    })

    this.unsubDisconnect = transport.onDisconnect(() => {
      this.handleTransportDisconnect("Hub disconnected")
    })

    this.scheduler.startHeartbeat()
  }

  get id(): string | undefined {
    return this.transport.deviceId
  }

  get snapshot(): HubSnapshot {
    return this.store.getSnapshot()
  }

  subscribe(listener: SnapshotListener): () => void {
    return this.store.subscribe(listener)
  }

  motor(port: PortName): Motor {
    const motor = this.motorMap.get(port)
    if (!motor) {
      throw new Error(`No Motor detected on port ${port}`)
    }
    return motor
  }

  motors(): Motor[] {
    return Array.from(this.motorMap.values())
  }

  shutdown(): Promise<AckPacket> {
    return this.scheduler.enqueue(
      "hub:system",
      HOST_OPCODE.SHUTDOWN,
      encodeShutdownPayload()
    )
  }

  /**
   * Controls native Pybricks v4.1+ firmware telemetry streaming
   * (`PBIO_PYBRICKS_COMMAND_WRITE_TELEMETRY` / `SET_LEVEL`).
   */
  setNativeTelemetryLevel(level: PybricksTelemetryLevel): Promise<void> {
    return this.transport.writeControl(encodeSetTelemetryLevel(level))
  }

  clearStdout(): void {
    this.stdoutPartial = ""
    this.store.update((prev) => ({
      ...prev,
      stdout: [],
      lastUpdatedAt: Date.now(),
    }))
  }

  resetForcePeak(port: PortName): void {
    this.store.update((prev) => {
      const existing = prev.forceSensors[port]
      if (!existing) {
        return prev
      }
      return {
        ...prev,
        forceSensors: {
          ...prev.forceSensors,
          [port]: {
            ...existing,
            peakForceN: existing.forceN,
          },
        },
        lastUpdatedAt: Date.now(),
      }
    })
  }

  resetUltrasonicMin(port: PortName): void {
    this.store.update((prev) => {
      const existing = prev.ultrasonicSensors[port]
      if (!existing) {
        return prev
      }
      return {
        ...prev,
        ultrasonicSensors: {
          ...prev.ultrasonicSensors,
          [port]: {
            ...existing,
            minDistanceMm: existing.distanceMm,
          },
        },
        lastUpdatedAt: Date.now(),
      }
    })
  }

  /**
   * Stops the running control runtime on the hub while keeping the BLE connection open.
   */
  async stopProgram(): Promise<void> {
    this.scheduler.stopHeartbeat()
    this.scheduler.failAllPending(new Error("User program stopped"))
    if (this.transport.connected) {
      await stopUserProgram(this.transport, 300)
    }
    this.store.update((prev) => {
      const nextMotors = clearMotorRuntimeTelemetry(prev.motors)
      if (
        !prev.programRunning &&
        !prev.watchdogTripped &&
        nextMotors === prev.motors
      ) {
        return prev
      }
      return {
        ...prev,
        programRunning: false,
        watchdogTripped: false,
        motors: nextMotors,
        lastUpdatedAt: Date.now(),
      }
    })
  }

  /**
   * Starts (or auto-flashes and starts) the control runtime on an already-connected hub.
   */
  async startProgram(options: StartProgramOptions = {}): Promise<void> {
    if (!this.transport.connected) {
      throw new Error("Cannot start program: hub is disconnected.")
    }

    const { helloPayload, flashed } = await ensureRuntimeRunning(
      this.transport,
      this.capabilities,
      {
        fastStart: options.fastStart ?? true,
        helloTimeoutMs: options.helloTimeoutMs,
        postFlashHelloTimeoutMs: options.postFlashHelloTimeoutMs,
        onFlashProgress: options.onFlashProgress,
      }
    )

    const decoded = decodeTelemetryPacket(helloPayload)
    if (!decoded || decoded.type !== "hello") {
      throw new Error("Failed to decode HELLO packet from hub.")
    }

    for (let i = 0; i < decoded.devices.length && i < PORT_NAMES.length; i++) {
      const port = PORT_NAMES[i]!
      if (decoded.devices[i] === DEVICE_TYPE.MOTOR) {
        if (!this.motorMap.has(port)) {
          this.motorMap.set(port, new Motor(port, this.scheduler, this.store))
        }
      } else {
        this.motorMap.delete(port)
      }
    }

    this.store.update((prev) => {
      const nextPorts: Partial<
        Record<PortName, (typeof prev.ports)[PortName]>
      > = {}
      const nextMotors: Partial<
        Record<PortName, (typeof prev.motors)[PortName]>
      > = {}
      const nextForceSensors: Partial<
        Record<PortName, (typeof prev.forceSensors)[PortName]>
      > = {}
      const nextColorSensors: Partial<
        Record<PortName, (typeof prev.colorSensors)[PortName]>
      > = {}
      const nextUltrasonicSensors: Partial<
        Record<PortName, (typeof prev.ultrasonicSensors)[PortName]>
      > = {}
      const nextColorDistanceSensors: Partial<
        Record<PortName, (typeof prev.colorDistanceSensors)[PortName]>
      > = {}

      for (
        let i = 0;
        i < decoded.devices.length && i < PORT_NAMES.length;
        i++
      ) {
        const port = PORT_NAMES[i]!
        const deviceType = decoded.devices[i]!
        const nativeInfo = prev.nativePorts[port]
        nextPorts[port] = deviceType
        if (deviceType === DEVICE_TYPE.MOTOR) {
          const prevMotor = prev.motors[port]
          nextMotors[port] =
            prevMotor?.hasTelemetry === true
              ? prevMotor
              : {
                  port,
                  angle: 0,
                  speed: 0,
                  load: 0,
                  stalled: false,
                  busy: false,
                  limits: prevMotor?.limits ?? null,
                  hasTelemetry: false,
                  rawOffset: 0,
                  ...(nativeInfo &&
                  isMotorWithRotationSensorDeviceId(nativeInfo.deviceId)
                    ? {
                        deviceId: nativeInfo.deviceId,
                        deviceName: nativeInfo.deviceName,
                      }
                    : prevMotor?.deviceId !== undefined
                      ? {
                          deviceId: prevMotor.deviceId,
                          deviceName: prevMotor.deviceName,
                        }
                      : {}),
                }
        } else if (deviceType === DEVICE_TYPE.FORCE_SENSOR) {
          nextForceSensors[port] = prev.forceSensors[port] ?? {
            port,
            forceN: 0,
            distanceMm: 0,
            pressed: false,
            touched: false,
            peakForceN: 0,
            deviceId: LEGO_DEVICE_TYPE_ID.SPIKE_FORCE_SENSOR,
            deviceName: "Force Sensor",
          }
        } else if (deviceType === DEVICE_TYPE.COLOR_SENSOR) {
          nextColorSensors[port] = prev.colorSensors[port] ?? {
            port,
            h: 0,
            s: 0,
            v: 0,
            reflection: 0,
            colorCode: SENSOR_COLOR.NONE,
            colorName: "None",
            deviceId: LEGO_DEVICE_TYPE_ID.SPIKE_COLOR_SENSOR,
            deviceName: "Color Sensor",
          }
        } else if (deviceType === DEVICE_TYPE.ULTRASONIC_SENSOR) {
          nextUltrasonicSensors[port] = prev.ultrasonicSensors[port] ?? {
            port,
            distanceMm: 2000,
            minDistanceMm: 2000,
            presence: false,
            deviceId: LEGO_DEVICE_TYPE_ID.SPIKE_ULTRASONIC_SENSOR,
            deviceName: "Ultrasonic Sensor",
          }
        } else if (deviceType === DEVICE_TYPE.COLOR_DISTANCE_SENSOR) {
          nextColorDistanceSensors[port] = prev.colorDistanceSensors[port] ?? {
            port,
            h: 0,
            s: 0,
            v: 0,
            reflection: 0,
            distancePct: 100,
            colorCode: SENSOR_COLOR.NONE,
            colorName: "None",
            deviceId: LEGO_DEVICE_TYPE_ID.COLOR_DIST_SENSOR,
            deviceName: "Color and Distance Sensor",
          }
        }
      }
      return {
        ...prev,
        programRunning: true,
        watchdogTripped: false,
        hubType: decoded.hubType,
        protocolVersion: decoded.protocolVersion,
        runtimeHash: decoded.runtimeHash,
        flashedOnConnect: prev.flashedOnConnect || flashed,
        ports: nextPorts,
        motors: nextMotors,
        forceSensors: nextForceSensors,
        colorSensors: nextColorSensors,
        ultrasonicSensors: nextUltrasonicSensors,
        colorDistanceSensors: nextColorDistanceSensors,
        lastUpdatedAt: Date.now(),
      }
    })

    this.scheduler.startHeartbeat()
  }

  async disconnect(options: DisconnectHubOptions = {}): Promise<void> {
    const shouldStopProgram = options.stopProgram ?? true
    const wasRunning = this.store.getSnapshot().programRunning

    // Stop heartbeat first so no PING races with STOP_USER_PROGRAM
    this.scheduler.stopHeartbeat()
    this.scheduler.failAllPending(new Error("Disconnected by host"))

    if (shouldStopProgram && wasRunning && this.transport.connected) {
      try {
        await stopUserProgram(this.transport, 300)
      } catch {
        // Best-effort stop before tearing down BLE
      }
    }

    this.unsubNotification()
    this.unsubDisconnect()
    this.scheduler.dispose(new Error("Disconnected by host"))
    await this.transport.disconnect()
    this.store.update((prev) => ({
      ...prev,
      connectionState: "disconnected",
      programRunning: false,
      watchdogTripped: false,
      lastUpdatedAt: Date.now(),
    }))
  }

  private handleTransportDisconnect(reason: string): void {
    this.unsubNotification()
    this.unsubDisconnect()
    this.scheduler.dispose(new Error(reason))
    this.store.update((prev) => {
      if (prev.connectionState === "disconnected") {
        return prev
      }
      return {
        ...prev,
        connectionState: "disconnected",
        programRunning: false,
        watchdogTripped: false,
        lastUpdatedAt: Date.now(),
      }
    })
  }

  private handleNotification(data: Uint8Array): void {
    const event = parsePybricksEvent(data)
    if (!event) {
      return
    }

    if (event.type === "status_report") {
      if ((event.flags & PYBRICKS_STATUS_FLAG.SHUTDOWN) !== 0) {
        this.handleTransportDisconnect("Hub is shutting down")
        void this.transport.disconnect().catch(() => {})
        return
      }

      const prevSnap = this.store.getSnapshot()
      const programStopped =
        prevSnap.programRunning && !event.isUserProgramRunning
      if (programStopped) {
        this.scheduler.stopHeartbeat()
        this.scheduler.failAllPending(new Error("User program stopped on hub"))
      }

      if (
        prevSnap.nativeTelemetryActive !== event.isTelemetryActive ||
        prevSnap.programRunning !== event.isUserProgramRunning
      ) {
        this.store.update((prev) => ({
          ...prev,
          nativeTelemetryActive: event.isTelemetryActive,
          programRunning: event.isUserProgramRunning,
          watchdogTripped: event.isUserProgramRunning
            ? prev.watchdogTripped
            : false,
          motors: programStopped
            ? clearMotorRuntimeTelemetry(prev.motors)
            : prev.motors,
          lastUpdatedAt: Date.now(),
        }))
      }
      return
    }

    if (event.type === "telemetry") {
      this.handleNativeTelemetry(event.messages)
      return
    }

    if (event.type === "stdout") {
      const { packets, text } = this.stdoutDemuxer.push(event.bytes)
      if (text.length > 0) {
        this.appendStdout(text)
      }
      for (const payload of packets) {
        this.handleTelemetryPayload(payload)
      }
      return
    }

    if (event.type === "app_data") {
      this.handleTelemetryPayload(event.payload)
    }
  }

  private handleNativeTelemetry(messages: NativeTelemetryMessage[]): void {
    if (messages.length === 0) {
      return
    }

    this.store.update((prev) => {
      let nextPorts: Partial<
        Record<PortName, (typeof prev.ports)[PortName]>
      > | null = null
      let nextNativePorts: Partial<
        Record<PortName, (typeof prev.nativePorts)[PortName]>
      > | null = null
      let nextMotors: Partial<
        Record<PortName, (typeof prev.motors)[PortName]>
      > | null = null
      let nextForceSensors: Partial<
        Record<PortName, (typeof prev.forceSensors)[PortName]>
      > | null = null
      let nextColorSensors: Partial<
        Record<PortName, (typeof prev.colorSensors)[PortName]>
      > | null = null
      let nextUltrasonicSensors: Partial<
        Record<PortName, (typeof prev.ultrasonicSensors)[PortName]>
      > | null = null
      let nextColorDistanceSensors: Partial<
        Record<PortName, (typeof prev.colorDistanceSensors)[PortName]>
      > | null = null
      let changed = !prev.nativeTelemetryActive

      const clearOtherDevicesOnPort = (
        port: PortName,
        keep: DeviceTypeCode
      ) => {
        if (keep !== DEVICE_TYPE.MOTOR) {
          this.motorMap.delete(port)
          if ((nextMotors ?? prev.motors)[port]) {
            nextMotors ??= { ...prev.motors }
            delete nextMotors[port]
          }
        }
        if (
          keep !== DEVICE_TYPE.FORCE_SENSOR &&
          (nextForceSensors ?? prev.forceSensors)[port]
        ) {
          nextForceSensors ??= { ...prev.forceSensors }
          delete nextForceSensors[port]
        }
        if (
          keep !== DEVICE_TYPE.COLOR_SENSOR &&
          (nextColorSensors ?? prev.colorSensors)[port]
        ) {
          nextColorSensors ??= { ...prev.colorSensors }
          delete nextColorSensors[port]
        }
        if (
          keep !== DEVICE_TYPE.ULTRASONIC_SENSOR &&
          (nextUltrasonicSensors ?? prev.ultrasonicSensors)[port]
        ) {
          nextUltrasonicSensors ??= { ...prev.ultrasonicSensors }
          delete nextUltrasonicSensors[port]
        }
        if (
          keep !== DEVICE_TYPE.COLOR_DISTANCE_SENSOR &&
          (nextColorDistanceSensors ?? prev.colorDistanceSensors)[port]
        ) {
          nextColorDistanceSensors ??= { ...prev.colorDistanceSensors }
          delete nextColorDistanceSensors[port]
        }
      }

      for (const msg of messages) {
        if (
          msg.manufacturer !== PYBRICKS_TELEMETRY_MANUFACTURER.LEGO ||
          msg.location >= PORT_NAMES.length
        ) {
          continue
        }

        const port = PORT_NAMES[msg.location]!
        const deviceName = getLegoDeviceName(msg.deviceId)

        nextNativePorts ??= { ...prev.nativePorts }
        nextNativePorts[port] = {
          port,
          manufacturer: msg.manufacturer,
          deviceId: msg.deviceId,
          deviceName,
          mode: msg.mode,
          payload: msg.payload,
        }
        changed = true

        if (msg.deviceId === LEGO_DEVICE_TYPE_ID.NONE) {
          if (prev.ports[port] !== DEVICE_TYPE.NONE) {
            nextPorts ??= { ...prev.ports }
            nextPorts[port] = DEVICE_TYPE.NONE
          }
          clearOtherDevicesOnPort(port, DEVICE_TYPE.NONE)
          continue
        }

        if (msg.deviceId === LEGO_DEVICE_TYPE_ID.SPIKE_FORCE_SENSOR) {
          const decoded = decodeNativeForceSensorTelemetry(msg.payload)
          if (!decoded) {
            continue
          }
          if (prev.ports[port] !== DEVICE_TYPE.FORCE_SENSOR) {
            nextPorts ??= { ...prev.ports }
            nextPorts[port] = DEVICE_TYPE.FORCE_SENSOR
          }
          clearOtherDevicesOnPort(port, DEVICE_TYPE.FORCE_SENSOR)
          nextForceSensors ??= { ...prev.forceSensors }
          const existing = nextForceSensors[port]
          if (existing && prev.programRunning) {
            nextForceSensors[port] = {
              ...existing,
              deviceId: msg.deviceId,
              deviceName,
            }
          } else {
            nextForceSensors[port] = {
              port,
              forceN: decoded.forceN,
              distanceMm: decoded.distanceMm,
              pressed: decoded.pressed,
              touched: decoded.touched,
              peakForceN: Math.max(existing?.peakForceN ?? 0, decoded.forceN),
              deviceId: msg.deviceId,
              deviceName,
            }
          }
          continue
        }

        if (isMotorWithRotationSensorDeviceId(msg.deviceId) && msg.mode === 0) {
          const decoded = decodeNativeMotorTelemetry(msg.payload)
          if (!decoded) {
            continue
          }

          if (!this.motorMap.has(port)) {
            this.motorMap.set(port, new Motor(port, this.scheduler, this.store))
          }

          if (prev.ports[port] !== DEVICE_TYPE.MOTOR) {
            nextPorts ??= { ...prev.ports }
            nextPorts[port] = DEVICE_TYPE.MOTOR
          }
          clearOtherDevicesOnPort(port, DEVICE_TYPE.MOTOR)

          nextMotors ??= { ...prev.motors }
          const existing = nextMotors[port]
          if (existing && prev.programRunning) {
            nextMotors[port] = {
              ...existing,
              deviceId: msg.deviceId,
              deviceName,
            }
          } else {
            nextMotors[port] = {
              port,
              angle: decoded.angle,
              speed: decoded.speed ?? existing?.speed ?? 0,
              load: existing?.load ?? 0,
              stalled: decoded.stalled ?? existing?.stalled ?? false,
              busy:
                decoded.done !== null
                  ? !decoded.done
                  : (existing?.busy ?? false),
              limits: existing?.limits ?? null,
              hasTelemetry: existing?.hasTelemetry ?? false,
              rawOffset: existing?.rawOffset ?? 0,
              deviceId: msg.deviceId,
              deviceName,
            }
          }
        }
      }

      if (!changed) {
        return prev
      }

      return {
        ...prev,
        nativeTelemetryActive: true,
        ports: nextPorts ?? prev.ports,
        nativePorts: nextNativePorts ?? prev.nativePorts,
        motors: nextMotors ?? prev.motors,
        forceSensors: nextForceSensors ?? prev.forceSensors,
        colorSensors: nextColorSensors ?? prev.colorSensors,
        ultrasonicSensors: nextUltrasonicSensors ?? prev.ultrasonicSensors,
        colorDistanceSensors:
          nextColorDistanceSensors ?? prev.colorDistanceSensors,
        lastUpdatedAt: Date.now(),
      }
    })
  }

  private handleTelemetryPayload(payload: Uint8Array): void {
    const packet = decodeTelemetryPacket(payload)
    if (!packet) {
      return
    }

    switch (packet.type) {
      case "ack": {
        this.scheduler.handleAck(packet)
        break
      }

      case "watchdog_tripped": {
        this.store.update((prev) => ({
          ...prev,
          watchdogTripped: true,
          lastUpdatedAt: Date.now(),
        }))
        break
      }

      case "hub_battery": {
        this.store.update((prev) => ({
          ...prev,
          battery: {
            voltageMv: packet.voltageMv,
            percentage: packet.percentage,
          },
          lastUpdatedAt: Date.now(),
        }))
        break
      }

      case "hub_imu": {
        this.store.update((prev) => ({
          ...prev,
          watchdogTripped: false,
          imu: {
            pitch: packet.pitch,
            roll: packet.roll,
            heading: packet.heading,
          },
          lastUpdatedAt: Date.now(),
        }))
        break
      }

      case "port_state": {
        const port = portIndexToName(packet.port)
        this.applyPortDeviceType(port, packet.deviceType)
        break
      }

      case "motor_limits": {
        const port = portIndexToName(packet.port)
        if (!this.motorMap.has(port)) {
          this.motorMap.set(port, new Motor(port, this.scheduler, this.store))
        }
        this.store.update((prev) => {
          const nativeInfo = prev.nativePorts[port]
          const existing = prev.motors[port] ?? {
            port,
            angle: 0,
            speed: 0,
            load: 0,
            stalled: false,
            busy: false,
            limits: null,
            hasTelemetry: false,
            rawOffset: 0,
            ...(nativeInfo &&
            isMotorWithRotationSensorDeviceId(nativeInfo.deviceId)
              ? {
                  deviceId: nativeInfo.deviceId,
                  deviceName: nativeInfo.deviceName,
                }
              : {}),
          }
          return {
            ...prev,
            ports:
              prev.ports[port] === DEVICE_TYPE.MOTOR
                ? prev.ports
                : { ...prev.ports, [port]: DEVICE_TYPE.MOTOR },
            motors: {
              ...prev.motors,
              [port]: {
                ...existing,
                limits: {
                  speed: packet.speed,
                  acceleration: packet.acceleration,
                  torque: packet.torque,
                },
              },
            },
            lastUpdatedAt: Date.now(),
          }
        })
        break
      }

      case "motor_state": {
        const port = portIndexToName(packet.port)
        if (!this.motorMap.has(port)) {
          this.motorMap.set(port, new Motor(port, this.scheduler, this.store))
        }
        this.store.update((prev) => {
          const nativeInfo = prev.nativePorts[port]
          const existing = prev.motors[port] ?? {
            port,
            angle: 0,
            speed: 0,
            load: 0,
            stalled: false,
            busy: false,
            limits: null,
            hasTelemetry: false,
            rawOffset: 0,
            ...(nativeInfo &&
            isMotorWithRotationSensorDeviceId(nativeInfo.deviceId)
              ? {
                  deviceId: nativeInfo.deviceId,
                  deviceName: nativeInfo.deviceName,
                }
              : {}),
          }
          return {
            ...prev,
            ports:
              prev.ports[port] === DEVICE_TYPE.MOTOR
                ? prev.ports
                : { ...prev.ports, [port]: DEVICE_TYPE.MOTOR },
            motors: {
              ...prev.motors,
              [port]: {
                ...existing,
                angle: packet.angle,
                speed: packet.speed,
                load: packet.load,
                stalled: packet.stalled,
                busy: packet.busy,
                hasTelemetry: true,
                rawOffset: existing.rawOffset ?? 0,
              },
            },
            lastUpdatedAt: Date.now(),
          }
        })
        break
      }

      case "force_sensor_state": {
        const port = portIndexToName(packet.port)
        this.store.update((prev) => {
          const existing = prev.forceSensors[port]
          return {
            ...prev,
            ports:
              prev.ports[port] === DEVICE_TYPE.FORCE_SENSOR
                ? prev.ports
                : { ...prev.ports, [port]: DEVICE_TYPE.FORCE_SENSOR },
            forceSensors: {
              ...prev.forceSensors,
              [port]: {
                port,
                forceN: packet.forceN,
                distanceMm: packet.distanceMm,
                touched: packet.touched,
                pressed: packet.pressed,
                peakForceN: Math.max(existing?.peakForceN ?? 0, packet.forceN),
                deviceId:
                  existing?.deviceId ?? LEGO_DEVICE_TYPE_ID.SPIKE_FORCE_SENSOR,
                deviceName: existing?.deviceName ?? "Force Sensor",
              },
            },
            lastUpdatedAt: Date.now(),
          }
        })
        break
      }

      case "color_sensor_state": {
        const port = portIndexToName(packet.port)
        this.store.update((prev) => {
          const existing = prev.colorSensors[port]
          return {
            ...prev,
            ports:
              prev.ports[port] === DEVICE_TYPE.COLOR_SENSOR
                ? prev.ports
                : { ...prev.ports, [port]: DEVICE_TYPE.COLOR_SENSOR },
            colorSensors: {
              ...prev.colorSensors,
              [port]: {
                port,
                h: packet.h,
                s: packet.s,
                v: packet.v,
                reflection: packet.reflection,
                colorCode: packet.colorCode,
                colorName: getSensorColorName(packet.colorCode),
                deviceId:
                  existing?.deviceId ?? LEGO_DEVICE_TYPE_ID.SPIKE_COLOR_SENSOR,
                deviceName: existing?.deviceName ?? "Color Sensor",
              },
            },
            lastUpdatedAt: Date.now(),
          }
        })
        break
      }

      case "ultrasonic_sensor_state": {
        const port = portIndexToName(packet.port)
        this.store.update((prev) => {
          const existing = prev.ultrasonicSensors[port]
          const prevMin = existing?.minDistanceMm ?? 2000
          return {
            ...prev,
            ports:
              prev.ports[port] === DEVICE_TYPE.ULTRASONIC_SENSOR
                ? prev.ports
                : { ...prev.ports, [port]: DEVICE_TYPE.ULTRASONIC_SENSOR },
            ultrasonicSensors: {
              ...prev.ultrasonicSensors,
              [port]: {
                port,
                distanceMm: packet.distanceMm,
                minDistanceMm:
                  packet.distanceMm < prevMin ? packet.distanceMm : prevMin,
                presence: packet.presence,
                deviceId:
                  existing?.deviceId ??
                  LEGO_DEVICE_TYPE_ID.SPIKE_ULTRASONIC_SENSOR,
                deviceName: existing?.deviceName ?? "Ultrasonic Sensor",
              },
            },
            lastUpdatedAt: Date.now(),
          }
        })
        break
      }

      case "color_distance_sensor_state": {
        const port = portIndexToName(packet.port)
        this.store.update((prev) => {
          const existing = prev.colorDistanceSensors[port]
          return {
            ...prev,
            ports:
              prev.ports[port] === DEVICE_TYPE.COLOR_DISTANCE_SENSOR
                ? prev.ports
                : { ...prev.ports, [port]: DEVICE_TYPE.COLOR_DISTANCE_SENSOR },
            colorDistanceSensors: {
              ...prev.colorDistanceSensors,
              [port]: {
                port,
                h: packet.h,
                s: packet.s,
                v: packet.v,
                reflection: packet.reflection,
                distancePct: packet.distancePct,
                colorCode: packet.colorCode,
                colorName: getSensorColorName(packet.colorCode),
                deviceId:
                  existing?.deviceId ?? LEGO_DEVICE_TYPE_ID.COLOR_DIST_SENSOR,
                deviceName: existing?.deviceName ?? "Color and Distance Sensor",
              },
            },
            lastUpdatedAt: Date.now(),
          }
        })
        break
      }

      case "hello":
        break
    }
  }

  private applyPortDeviceType(
    port: PortName,
    deviceType: DeviceTypeCode
  ): void {
    if (deviceType === DEVICE_TYPE.MOTOR) {
      if (!this.motorMap.has(port)) {
        this.motorMap.set(port, new Motor(port, this.scheduler, this.store))
      }
    } else {
      this.motorMap.delete(port)
    }

    this.store.update((prev) => {
      const nextPorts = { ...prev.ports, [port]: deviceType }
      const nextMotors = { ...prev.motors }
      const nextForceSensors = { ...prev.forceSensors }
      const nextColorSensors = { ...prev.colorSensors }
      const nextUltrasonicSensors = { ...prev.ultrasonicSensors }
      const nextColorDistanceSensors = { ...prev.colorDistanceSensors }
      const nativeInfo = prev.nativePorts[port]

      if (deviceType !== DEVICE_TYPE.MOTOR) {
        delete nextMotors[port]
      }
      if (deviceType !== DEVICE_TYPE.FORCE_SENSOR) {
        delete nextForceSensors[port]
      }
      if (deviceType !== DEVICE_TYPE.COLOR_SENSOR) {
        delete nextColorSensors[port]
      }
      if (deviceType !== DEVICE_TYPE.ULTRASONIC_SENSOR) {
        delete nextUltrasonicSensors[port]
      }
      if (deviceType !== DEVICE_TYPE.COLOR_DISTANCE_SENSOR) {
        delete nextColorDistanceSensors[port]
      }

      if (deviceType === DEVICE_TYPE.MOTOR && !nextMotors[port]) {
        nextMotors[port] = {
          port,
          angle: 0,
          speed: 0,
          load: 0,
          stalled: false,
          busy: false,
          limits: null,
          hasTelemetry: false,
          rawOffset: 0,
          ...(nativeInfo &&
          isMotorWithRotationSensorDeviceId(nativeInfo.deviceId)
            ? {
                deviceId: nativeInfo.deviceId,
                deviceName: nativeInfo.deviceName,
              }
            : {}),
        }
      } else if (
        deviceType === DEVICE_TYPE.FORCE_SENSOR &&
        !nextForceSensors[port]
      ) {
        nextForceSensors[port] = {
          port,
          forceN: 0,
          distanceMm: 0,
          pressed: false,
          touched: false,
          peakForceN: 0,
          deviceId: LEGO_DEVICE_TYPE_ID.SPIKE_FORCE_SENSOR,
          deviceName: "Force Sensor",
        }
      } else if (
        deviceType === DEVICE_TYPE.COLOR_SENSOR &&
        !nextColorSensors[port]
      ) {
        nextColorSensors[port] = {
          port,
          h: 0,
          s: 0,
          v: 0,
          reflection: 0,
          colorCode: SENSOR_COLOR.NONE,
          colorName: "None",
          deviceId: LEGO_DEVICE_TYPE_ID.SPIKE_COLOR_SENSOR,
          deviceName: "Color Sensor",
        }
      } else if (
        deviceType === DEVICE_TYPE.ULTRASONIC_SENSOR &&
        !nextUltrasonicSensors[port]
      ) {
        nextUltrasonicSensors[port] = {
          port,
          distanceMm: 2000,
          minDistanceMm: 2000,
          presence: false,
          deviceId: LEGO_DEVICE_TYPE_ID.SPIKE_ULTRASONIC_SENSOR,
          deviceName: "Ultrasonic Sensor",
        }
      } else if (
        deviceType === DEVICE_TYPE.COLOR_DISTANCE_SENSOR &&
        !nextColorDistanceSensors[port]
      ) {
        nextColorDistanceSensors[port] = {
          port,
          h: 0,
          s: 0,
          v: 0,
          reflection: 0,
          distancePct: 100,
          colorCode: SENSOR_COLOR.NONE,
          colorName: "None",
          deviceId: LEGO_DEVICE_TYPE_ID.COLOR_DIST_SENSOR,
          deviceName: "Color and Distance Sensor",
        }
      }

      return {
        ...prev,
        ports: nextPorts,
        motors: nextMotors,
        forceSensors: nextForceSensors,
        colorSensors: nextColorSensors,
        ultrasonicSensors: nextUltrasonicSensors,
        colorDistanceSensors: nextColorDistanceSensors,
        lastUpdatedAt: Date.now(),
      }
    })
  }

  private appendStdout(chunk: string): void {
    const combined = this.stdoutPartial + chunk
    const parts = combined.split(/\r?\n/)
    this.stdoutPartial = parts.pop() ?? ""
    if (parts.length === 0) {
      return
    }
    this.store.update((prev) => {
      const merged = [...prev.stdout, ...parts]
      const trimmed =
        merged.length > MAX_STDOUT_LINES
          ? merged.slice(merged.length - MAX_STDOUT_LINES)
          : merged
      return {
        ...prev,
        stdout: trimmed,
        lastUpdatedAt: Date.now(),
      }
    })
  }
}

export async function connectHub(options: ConnectHubOptions): Promise<Hub> {
  const { transport } = options
  const watchdogTimeoutMs = options.watchdogTimeoutMs ?? 500

  if (!transport.connected) {
    await transport.connect()
  }

  let pnpBytes: Uint8Array | null = null
  try {
    pnpBytes = await transport.readPnpId()
  } catch {
    pnpBytes = null
  }
  const capBytes = await transport.readCapabilities()

  const pnpId = parsePnpId(pnpBytes)
  const capabilities = parseCapabilities(capBytes)

  const { helloPayload, flashed } = await ensureRuntimeRunning(
    transport,
    capabilities,
    {
      fastStart: options.fastStart ?? false,
      helloTimeoutMs: options.helloTimeoutMs,
      postFlashHelloTimeoutMs: options.postFlashHelloTimeoutMs,
      onFlashProgress: options.onFlashProgress,
    }
  )

  const decoded = decodeTelemetryPacket(helloPayload)
  if (!decoded || decoded.type !== "hello") {
    throw new Error("Failed to decode HELLO packet from hub.")
  }

  const hub = new Hub(
    transport,
    capabilities,
    pnpId,
    decoded,
    flashed,
    watchdogTimeoutMs
  )

  // Opt in to Pybricks v4.1+ native firmware telemetry (best-effort; older firmware rejects 0x08).
  await hub
    .setNativeTelemetryLevel(PYBRICKS_TELEMETRY_LEVEL.MINIMAL)
    .catch(() => {})

  return hub
}
