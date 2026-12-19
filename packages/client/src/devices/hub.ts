import {
  LEGO_DEVICE_TYPE_ID,
  PYBRICKS_STATUS_FLAG,
  PYBRICKS_TELEMETRY_MANUFACTURER,
  getLegoDeviceName,
  isEncodedMotorDeviceId,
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
  portIndexToName,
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

export interface ConnectHubOptions {
  transport: BleTransport
  watchdogTimeoutMs?: number
  helloTimeoutMs?: number
  postFlashHelloTimeoutMs?: number
  onFlashProgress?: (progress: FlashProgress) => void
}

export interface DisconnectHubOptions {
  /** Stop the running Pybricks user program before dropping BLE (default: true). */
  stopProgram?: boolean
}

export interface StartProgramOptions {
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
      if (!prev.programRunning && !prev.watchdogTripped) {
        return prev
      }
      return {
        ...prev,
        programRunning: false,
        watchdogTripped: false,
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
      if (decoded.devices[i] === DEVICE_TYPE.MOTOR) {
        const port = PORT_NAMES[i]!
        if (!this.motorMap.has(port)) {
          this.motorMap.set(port, new Motor(port, this.scheduler, this.store))
        }
      }
    }

    this.store.update((prev) => {
      const nextPorts: Partial<Record<PortName, (typeof prev.ports)[PortName]>> = {
        ...prev.ports,
      }
      const nextMotors: Partial<Record<PortName, (typeof prev.motors)[PortName]>> = {
        ...prev.motors,
      }
      for (let i = 0; i < decoded.devices.length && i < PORT_NAMES.length; i++) {
        const port = PORT_NAMES[i]!
        const deviceType = decoded.devices[i]!
        nextPorts[port] = deviceType
        if (deviceType === DEVICE_TYPE.MOTOR && !nextMotors[port]) {
          nextMotors[port] = {
            port,
            angle: 0,
            speed: 0,
            load: 0,
            stalled: false,
            busy: false,
            limits: null,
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
      let nextPorts: Partial<Record<PortName, (typeof prev.ports)[PortName]>> | null = null
      let nextNativePorts: Partial<Record<PortName, (typeof prev.nativePorts)[PortName]>> | null = null
      let nextMotors: Partial<Record<PortName, (typeof prev.motors)[PortName]>> | null = null
      let nextForceSensors: Partial<Record<PortName, (typeof prev.forceSensors)[PortName]>> | null = null
      let changed = !prev.nativeTelemetryActive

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
          if (prev.forceSensors[port]) {
            nextForceSensors ??= { ...prev.forceSensors }
            delete nextForceSensors[port]
          }
          continue
        }

        if (msg.deviceId === LEGO_DEVICE_TYPE_ID.SPIKE_FORCE_SENSOR) {
          const decoded = decodeNativeForceSensorTelemetry(msg.payload)
          if (!decoded) {
            continue
          }
          nextForceSensors ??= { ...prev.forceSensors }
          const existing = nextForceSensors[port]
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
          continue
        }

        if (isEncodedMotorDeviceId(msg.deviceId) && msg.mode === 0) {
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

          nextMotors ??= { ...prev.motors }
          const existing = nextMotors[port]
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
            deviceId: msg.deviceId,
            deviceName,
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

      case "motor_limits": {
        const port = portIndexToName(packet.port)
        this.store.update((prev) => {
          const existing = prev.motors[port]
          if (!existing) {
            return prev
          }
          return {
            ...prev,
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
        this.store.update((prev) => {
          const existing = prev.motors[port]
          if (!existing) {
            return prev
          }
          return {
            ...prev,
            motors: {
              ...prev.motors,
              [port]: {
                ...existing,
                angle: packet.angle,
                speed: packet.speed,
                load: packet.load,
                stalled: packet.stalled,
                busy: packet.busy,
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
      helloTimeoutMs: options.helloTimeoutMs,
      postFlashHelloTimeoutMs: options.postFlashHelloTimeoutMs,
      onFlashProgress: options.onFlashProgress,
    }
  )

  const decoded = decodeTelemetryPacket(helloPayload)
  if (!decoded || decoded.type !== "hello") {
    throw new Error("Failed to decode HELLO packet from hub.")
  }

  return new Hub(
    transport,
    capabilities,
    pnpId,
    decoded,
    flashed,
    watchdogTimeoutMs
  )
}
