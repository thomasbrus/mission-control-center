import {
  ACK_STATUS,
  FRAME_SYNC,
  HOST_OPCODE,
  MOTOR_STATE_FLAG,
  STOP_MODE,
  TELEMETRY_PACKET,
  type AckStatusCode,
  type DeviceTypeCode,
  type HostOpcode,
  type HubTypeCode,
  type StopModeName,
} from "./constants"

export interface ParsedFrame {
  seq: number
  opcode: number
  payload: Uint8Array
}

export interface HelloPacket {
  type: "hello"
  protocolVersion: number
  runtimeHash: number
  hubType: HubTypeCode
  portCount: number
  devices: DeviceTypeCode[]
}

export interface AckPacket {
  type: "ack"
  seq: number
  status: AckStatusCode
  errorCode: number
}

export interface WatchdogTrippedPacket {
  type: "watchdog_tripped"
}

export interface HubBatteryPacket {
  type: "hub_battery"
  voltageMv: number
  percentage: number
}

export interface HubImuPacket {
  type: "hub_imu"
  pitch: number
  roll: number
  heading: number
}

export interface MotorLimitsPacket {
  type: "motor_limits"
  port: number
  speed: number
  acceleration: number
  torque: number
}

export interface MotorStatePacket {
  type: "motor_state"
  port: number
  angle: number
  speed: number
  load: number
  flags: number
  stalled: boolean
  busy: boolean
}

export type TelemetryPacket =
  | HelloPacket
  | AckPacket
  | WatchdogTrippedPacket
  | HubBatteryPacket
  | HubImuPacket
  | MotorLimitsPacket
  | MotorStatePacket

const EMPTY_PAYLOAD = new Uint8Array(0)

export function encodeFrame(
  seq: number,
  opcode: HostOpcode | number,
  payload: Uint8Array = EMPTY_PAYLOAD
): Uint8Array {
  if (payload.length > 255) {
    throw new RangeError(`Frame payload too large: ${payload.length} bytes`)
  }
  const frame = new Uint8Array(4 + payload.length)
  frame[0] = FRAME_SYNC
  frame[1] = seq & 0xff
  frame[2] = opcode & 0xff
  frame[3] = payload.length & 0xff
  if (payload.length > 0) {
    frame.set(payload, 4)
  }
  return frame
}

export function encodePingPayload(): Uint8Array {
  return EMPTY_PAYLOAD
}

export function encodeShutdownPayload(): Uint8Array {
  return EMPTY_PAYLOAD
}

export function encodeLightOnPayload(
  h: number,
  s: number,
  v: number
): Uint8Array {
  const buf = new ArrayBuffer(4)
  const view = new DataView(buf)
  view.setUint16(0, Math.max(0, Math.min(360, Math.round(h))), true)
  view.setUint8(2, Math.max(0, Math.min(100, Math.round(s))))
  view.setUint8(3, Math.max(0, Math.min(100, Math.round(v))))
  return new Uint8Array(buf)
}

export function encodeLightOffPayload(): Uint8Array {
  return EMPTY_PAYLOAD
}

export function encodeMotorRunPayload(
  portIndex: number,
  speed: number
): Uint8Array {
  const buf = new ArrayBuffer(3)
  const view = new DataView(buf)
  view.setUint8(0, portIndex & 0xff)
  view.setInt16(1, clampInt16(speed), true)
  return new Uint8Array(buf)
}

export function encodeMotorDcPayload(
  portIndex: number,
  duty: number
): Uint8Array {
  const buf = new ArrayBuffer(2)
  const view = new DataView(buf)
  view.setUint8(0, portIndex & 0xff)
  view.setInt8(1, Math.max(-100, Math.min(100, Math.round(duty))))
  return new Uint8Array(buf)
}

export function encodeMotorStopPayload(
  portIndex: number,
  mode: StopModeName = "brake"
): Uint8Array {
  const buf = new Uint8Array(2)
  buf[0] = portIndex & 0xff
  buf[1] = STOP_MODE[mode]
  return buf
}

export function encodeMotorRunAnglePayload(
  portIndex: number,
  speed: number,
  angle: number,
  thenMode: StopModeName = "hold"
): Uint8Array {
  const buf = new ArrayBuffer(8)
  const view = new DataView(buf)
  view.setUint8(0, portIndex & 0xff)
  view.setInt16(1, clampInt16(speed), true)
  view.setInt32(3, clampInt32(angle), true)
  view.setUint8(7, STOP_MODE[thenMode])
  return new Uint8Array(buf)
}

export function encodeMotorResetAnglePayload(
  portIndex: number,
  angle: number
): Uint8Array {
  const buf = new ArrayBuffer(5)
  const view = new DataView(buf)
  view.setUint8(0, portIndex & 0xff)
  view.setInt32(1, clampInt32(angle), true)
  return new Uint8Array(buf)
}

function clampInt16(value: number): number {
  return Math.max(-32768, Math.min(32767, Math.round(value)))
}

function clampInt32(value: number): number {
  return Math.max(-2147483648, Math.min(2147483647, Math.round(value)))
}

/**
 * Incremental binary frame parser matching the on-hub MicroPython parser.
 * Scans forward to 0xAA whenever stream sync drifts.
 */
export class FrameParser {
  private buffer: number[] = []

  push(chunk: Uint8Array): ParsedFrame[] {
    for (let i = 0; i < chunk.length; i++) {
      const byte = chunk[i]
      if (byte !== undefined) {
        this.buffer.push(byte)
      }
    }

    const frames: ParsedFrame[] = []
    while (this.buffer.length > 0) {
      if (this.buffer[0] !== FRAME_SYNC) {
        const nextSync = this.buffer.indexOf(FRAME_SYNC)
        if (nextSync === -1) {
          this.buffer = []
          break
        }
        this.buffer = this.buffer.slice(nextSync)
      }

      if (this.buffer.length < 4) {
        break
      }

      const seq = this.buffer[1]!
      const opcode = this.buffer[2]!
      const len = this.buffer[3]!
      const totalLen = 4 + len

      if (this.buffer.length < totalLen) {
        break
      }

      const payload = new Uint8Array(this.buffer.slice(4, totalLen))
      this.buffer = this.buffer.slice(totalLen)
      frames.push({ seq, opcode, payload })
    }

    return frames
  }

  reset(): void {
    this.buffer = []
  }
}

export function decodeTelemetryPacket(data: Uint8Array): TelemetryPacket | null {
  if (data.length === 0) {
    return null
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const packetId = view.getUint8(0)

  switch (packetId) {
    case TELEMETRY_PACKET.HELLO: {
      if (data.length < 8) {
        return null
      }
      const protocolVersion = view.getUint8(1)
      const runtimeHash = view.getUint32(2, true)
      const hubType = view.getUint8(6) as HubTypeCode
      const portCount = view.getUint8(7)
      if (data.length < 8 + portCount) {
        return null
      }
      const devices: DeviceTypeCode[] = []
      for (let i = 0; i < portCount; i++) {
        devices.push(view.getUint8(8 + i) as DeviceTypeCode)
      }
      return {
        type: "hello",
        protocolVersion,
        runtimeHash,
        hubType,
        portCount,
        devices,
      }
    }

    case TELEMETRY_PACKET.ACK: {
      if (data.length < 4) {
        return null
      }
      return {
        type: "ack",
        seq: view.getUint8(1),
        status: view.getUint8(2) as AckStatusCode,
        errorCode: view.getUint8(3),
      }
    }

    case TELEMETRY_PACKET.WATCHDOG_TRIPPED: {
      return { type: "watchdog_tripped" }
    }

    case TELEMETRY_PACKET.HUB_BATTERY: {
      if (data.length < 4) {
        return null
      }
      return {
        type: "hub_battery",
        voltageMv: view.getUint16(1, true),
        percentage: view.getUint8(3),
      }
    }

    case TELEMETRY_PACKET.HUB_IMU: {
      if (data.length < 7) {
        return null
      }
      return {
        type: "hub_imu",
        pitch: view.getInt16(1, true),
        roll: view.getInt16(3, true),
        heading: view.getInt16(5, true),
      }
    }

    case TELEMETRY_PACKET.MOTOR_LIMITS: {
      if (data.length < 8) {
        return null
      }
      return {
        type: "motor_limits",
        port: view.getUint8(1),
        speed: view.getInt16(2, true),
        acceleration: view.getInt16(4, true),
        torque: view.getInt16(6, true),
      }
    }

    case TELEMETRY_PACKET.MOTOR_STATE: {
      if (data.length < 11) {
        return null
      }
      const flags = view.getUint8(10)
      return {
        type: "motor_state",
        port: view.getUint8(1),
        angle: view.getInt32(2, true),
        speed: view.getInt16(6, true),
        load: view.getInt16(8, true),
        flags,
        stalled: (flags & MOTOR_STATE_FLAG.STALLED) !== 0,
        busy: (flags & MOTOR_STATE_FLAG.BUSY) !== 0,
      }
    }

    default:
      return null
  }
}

export function encodeTelemetryPacket(packet: TelemetryPacket): Uint8Array {
  switch (packet.type) {
    case "hello": {
      const buf = new ArrayBuffer(8 + packet.devices.length)
      const view = new DataView(buf)
      view.setUint8(0, TELEMETRY_PACKET.HELLO)
      view.setUint8(1, packet.protocolVersion & 0xff)
      view.setUint32(2, packet.runtimeHash >>> 0, true)
      view.setUint8(6, packet.hubType & 0xff)
      view.setUint8(7, packet.devices.length & 0xff)
      for (let i = 0; i < packet.devices.length; i++) {
        view.setUint8(8 + i, (packet.devices[i] ?? 0) & 0xff)
      }
      return new Uint8Array(buf)
    }

    case "ack": {
      const buf = new Uint8Array(4)
      buf[0] = TELEMETRY_PACKET.ACK
      buf[1] = packet.seq & 0xff
      buf[2] = packet.status & 0xff
      buf[3] = packet.errorCode & 0xff
      return buf
    }

    case "watchdog_tripped": {
      return new Uint8Array([TELEMETRY_PACKET.WATCHDOG_TRIPPED])
    }

    case "hub_battery": {
      const buf = new ArrayBuffer(4)
      const view = new DataView(buf)
      view.setUint8(0, TELEMETRY_PACKET.HUB_BATTERY)
      view.setUint16(1, packet.voltageMv & 0xffff, true)
      view.setUint8(3, packet.percentage & 0xff)
      return new Uint8Array(buf)
    }

    case "hub_imu": {
      const buf = new ArrayBuffer(7)
      const view = new DataView(buf)
      view.setUint8(0, TELEMETRY_PACKET.HUB_IMU)
      view.setInt16(1, clampInt16(packet.pitch), true)
      view.setInt16(3, clampInt16(packet.roll), true)
      view.setInt16(5, clampInt16(packet.heading), true)
      return new Uint8Array(buf)
    }

    case "motor_limits": {
      const buf = new ArrayBuffer(8)
      const view = new DataView(buf)
      view.setUint8(0, TELEMETRY_PACKET.MOTOR_LIMITS)
      view.setUint8(1, packet.port & 0xff)
      view.setInt16(2, clampInt16(packet.speed), true)
      view.setInt16(4, clampInt16(packet.acceleration), true)
      view.setInt16(6, clampInt16(packet.torque), true)
      return new Uint8Array(buf)
    }

    case "motor_state": {
      const buf = new ArrayBuffer(11)
      const view = new DataView(buf)
      view.setUint8(0, TELEMETRY_PACKET.MOTOR_STATE)
      view.setUint8(1, packet.port & 0xff)
      view.setInt32(2, clampInt32(packet.angle), true)
      view.setInt16(6, clampInt16(packet.speed), true)
      view.setInt16(8, clampInt16(packet.load), true)
      view.setUint8(10, packet.flags & 0xff)
      return new Uint8Array(buf)
    }
  }
}

export { ACK_STATUS, HOST_OPCODE }
