import { ensureRuntimeRunning, type FlashProgress } from "../ble/flasher"
import {
  StdoutTelemetryDemuxer,
  parseCapabilities,
  parsePnpId,
  parsePybricksEvent,
  type HubCapabilities,
  type HubPnpId,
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
      this.scheduler.dispose(new Error("Hub disconnected"))
      this.store.update((prev) => ({
        ...prev,
        connectionState: "disconnected",
        lastUpdatedAt: Date.now(),
      }))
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

  clearStdout(): void {
    this.stdoutPartial = ""
    this.store.update((prev) => ({
      ...prev,
      stdout: [],
      lastUpdatedAt: Date.now(),
    }))
  }

  async disconnect(): Promise<void> {
    this.unsubNotification()
    this.unsubDisconnect()
    this.scheduler.dispose(new Error("Disconnected by host"))
    await this.transport.disconnect()
    this.store.update((prev) => ({
      ...prev,
      connectionState: "disconnected",
      lastUpdatedAt: Date.now(),
    }))
  }

  private handleNotification(data: Uint8Array): void {
    const event = parsePybricksEvent(data)
    if (!event) {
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
