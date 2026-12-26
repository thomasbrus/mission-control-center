import { LEGO_DEVICE_TYPE_ID } from "../ble/constants"
import {
  DEVICE_TYPE,
  HUB_TYPE,
  PORT_NAMES,
  SENSOR_COLOR,
  type DeviceTypeCode,
  type HubTypeCode,
  type PortName,
  type SensorColorCode,
} from "../protocol/constants"

export type HubConnectionState =
  "connecting" | "flashing" | "connected" | "disconnected"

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
  /** True once runtime `MOTOR_STATE` telemetry has been received for the current program run. */
  readonly hasTelemetry?: boolean
  /** Signed offset (`physical_raw - angle`, wrapped to `[-180, 179]`) updated on `resetAngle()`. */
  readonly rawOffset?: number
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

export interface ColorSensorSnapshot {
  readonly port: PortName
  readonly h: number
  readonly s: number
  readonly v: number
  readonly reflection: number
  readonly colorCode: SensorColorCode
  readonly colorName: string
  readonly deviceId: number
  readonly deviceName: string
}

export interface UltrasonicSensorSnapshot {
  readonly port: PortName
  readonly distanceMm: number
  readonly minDistanceMm: number
  readonly presence: boolean
  readonly deviceId: number
  readonly deviceName: string
}

export interface ColorDistanceSensorSnapshot {
  readonly port: PortName
  readonly h: number
  readonly s: number
  readonly v: number
  readonly reflection: number
  readonly distancePct: number
  readonly colorCode: SensorColorCode
  readonly colorName: string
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
  readonly colorSensors: Readonly<
    Partial<Record<PortName, ColorSensorSnapshot>>
  >
  readonly ultrasonicSensors: Readonly<
    Partial<Record<PortName, UltrasonicSensorSnapshot>>
  >
  readonly colorDistanceSensors: Readonly<
    Partial<Record<PortName, ColorDistanceSensorSnapshot>>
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
  const forceSensors: Partial<Record<PortName, ForceSensorSnapshot>> = {}
  const colorSensors: Partial<Record<PortName, ColorSensorSnapshot>> = {}
  const ultrasonicSensors: Partial<Record<PortName, UltrasonicSensorSnapshot>> =
    {}
  const colorDistanceSensors: Partial<
    Record<PortName, ColorDistanceSensorSnapshot>
  > = {}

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
        hasTelemetry: false,
        rawOffset: 0,
      }
    } else if (deviceType === DEVICE_TYPE.FORCE_SENSOR) {
      forceSensors[port] = {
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
      colorSensors[port] = {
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
      ultrasonicSensors[port] = {
        port,
        distanceMm: 2000,
        minDistanceMm: 2000,
        presence: false,
        deviceId: LEGO_DEVICE_TYPE_ID.SPIKE_ULTRASONIC_SENSOR,
        deviceName: "Ultrasonic Sensor",
      }
    } else if (deviceType === DEVICE_TYPE.COLOR_DISTANCE_SENSOR) {
      colorDistanceSensors[port] = {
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
    forceSensors,
    colorSensors,
    ultrasonicSensors,
    colorDistanceSensors,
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
