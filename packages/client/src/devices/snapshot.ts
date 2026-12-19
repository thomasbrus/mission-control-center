import {
  DEVICE_TYPE,
  HUB_TYPE,
  PORT_NAMES,
  type DeviceTypeCode,
  type HubTypeCode,
  type PortName,
} from "../protocol/constants"

export type HubConnectionState =
  | "connecting"
  | "flashing"
  | "connected"
  | "disconnected"

export interface HubBatterySnapshot {
  readonly voltageMv: number
  readonly percentage: number
}

export interface HubImuSnapshot {
  readonly pitch: number
  readonly roll: number
  readonly heading: number
}

export interface HubLightSnapshot {
  readonly on: boolean
  readonly h: number
  readonly s: number
  readonly v: number
}

export interface MotorLimitsSnapshot {
  readonly speed: number
  readonly acceleration: number
  readonly torque: number
}

export interface MotorSnapshot {
  readonly port: PortName
  readonly angle: number
  readonly speed: number
  readonly load: number
  readonly stalled: boolean
  readonly busy: boolean
  readonly limits: MotorLimitsSnapshot | null
  readonly deviceId?: number
  readonly deviceName?: string
}

export interface ForceSensorSnapshot {
  readonly port: PortName
  readonly forceN: number
  readonly distanceMm: number
  readonly pressed: boolean
  readonly touched: boolean
  readonly peakForceN: number
  readonly deviceId: number
  readonly deviceName: string
}

export interface NativePortTelemetrySnapshot {
  readonly port: PortName
  readonly manufacturer: number
  readonly deviceId: number
  readonly deviceName: string
  readonly mode: number
  readonly payload: Uint8Array
}

export interface HubSnapshot {
  readonly name: string
  readonly connectionState: HubConnectionState
  readonly programRunning: boolean
  readonly hubType: HubTypeCode
  readonly protocolVersion: number
  readonly runtimeHash: number
  readonly flashedOnConnect: boolean
  readonly nativeTelemetryActive: boolean
  readonly watchdogTripped: boolean
  readonly battery: HubBatterySnapshot
  readonly imu: HubImuSnapshot
  readonly light: HubLightSnapshot
  readonly ports: Readonly<Partial<Record<PortName, DeviceTypeCode>>>
  readonly nativePorts: Readonly<
    Partial<Record<PortName, NativePortTelemetrySnapshot>>
  >
  readonly motors: Readonly<Partial<Record<PortName, MotorSnapshot>>>
  readonly forceSensors: Readonly<
    Partial<Record<PortName, ForceSensorSnapshot>>
  >
  readonly stdout: readonly string[]
  readonly lastUpdatedAt: number
}

export type SnapshotListener = (snapshot: HubSnapshot) => void

export function createInitialSnapshot(
  name: string,
  hubType: HubTypeCode = HUB_TYPE.UNKNOWN,
  protocolVersion = 0,
  runtimeHash = 0,
  devices: readonly DeviceTypeCode[] = [],
  flashedOnConnect = false
): HubSnapshot {
  const ports: Partial<Record<PortName, DeviceTypeCode>> = {}
  const motors: Partial<Record<PortName, MotorSnapshot>> = {}

  for (let i = 0; i < devices.length && i < PORT_NAMES.length; i++) {
    const port = PORT_NAMES[i]!
    const deviceType = devices[i]!
    ports[port] = deviceType
    if (deviceType === DEVICE_TYPE.MOTOR) {
      motors[port] = {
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
    name,
    connectionState: "connected",
    programRunning: true,
    hubType,
    protocolVersion,
    runtimeHash,
    flashedOnConnect,
    nativeTelemetryActive: false,
    watchdogTripped: false,
    battery: { voltageMv: 0, percentage: 0 },
    imu: { pitch: 0, roll: 0, heading: 0 },
    light: { on: false, h: 200, s: 100, v: 100 },
    ports,
    nativePorts: {},
    motors,
    forceSensors: {},
    stdout: [],
    lastUpdatedAt: Date.now(),
  }
}

export class SnapshotStore {
  private current: HubSnapshot
  private readonly listeners = new Set<SnapshotListener>()

  constructor(initial: HubSnapshot) {
    this.current = initial
  }

  getSnapshot(): HubSnapshot {
    return this.current
  }

  update(updater: (prev: HubSnapshot) => HubSnapshot): void {
    const next = updater(this.current)
    if (next === this.current) {
      return
    }
    this.current = next
    for (const listener of this.listeners) {
      listener(this.current)
    }
  }

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
}
