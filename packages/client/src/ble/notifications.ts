import {
  PYBRICKS_COMMAND,
  PYBRICKS_EVENT,
  PYBRICKS_STATUS_FLAG,
  PYBRICKS_TELEMETRY_COMMAND,
  type PybricksTelemetryLevel,
} from "./constants"

export interface HubCapabilities {
  maxWriteSize: number
  flags: number
  maxUserProgramSize: number
  numOfSlots: number
}

export interface HubPnpId {
  vendorIdSource: number
  vendorId: number
  productId: number
  productVersion: number
}

export interface StatusReportEvent {
  type: "status_report"
  flags: number
  runningProgId: number | null
  selectedSlot: number | null
  isUserProgramRunning: boolean
  isTelemetryActive: boolean
}

export interface StdoutEvent {
  type: "stdout"
  text: string
  bytes: Uint8Array
}

export interface AppDataEvent {
  type: "app_data"
  payload: Uint8Array
}

/**
 * Single telemetry message inside a Pybricks v4.1+ `WRITE_TELEMETRY` (`0x03`) event.
 * Matches `pbsys_telemetry_packet_t` in `lib/pbio/include/pbsys/telemetry.h`.
 */
export interface NativeTelemetryMessage {
  manufacturer: number
  deviceId: number
  location: number
  mode: number
  payload: Uint8Array
}

export interface TelemetryEvent {
  type: "telemetry"
  messages: NativeTelemetryMessage[]
}

export type PybricksEvent =
  | StatusReportEvent
  | StdoutEvent
  | AppDataEvent
  | TelemetryEvent

export interface DecodedNativeMotorTelemetry {
  angle: number
  speed: number | null
  stalled: boolean | null
  done: boolean | null
}

export interface DecodedNativeForceSensorTelemetry {
  forceN: number
  distanceMm: number
  pressed: boolean
  touched: boolean
}

/**
 * Encodes `PBIO_PYBRICKS_COMMAND_WRITE_TELEMETRY` (`0x08`) with
 * `PBSYS_TELEMETRY_COMMAND_SET_LEVEL` (`0x00`).
 */
export function encodeSetTelemetryLevel(
  level: PybricksTelemetryLevel
): Uint8Array {
  return new Uint8Array([
    PYBRICKS_COMMAND.WRITE_TELEMETRY,
    PYBRICKS_TELEMETRY_COMMAND.SET_LEVEL,
    level & 0xff,
  ])
}

/**
 * Parses one or more size-prefixed telemetry messages from the payload of
 * `PBIO_PYBRICKS_EVENT_WRITE_TELEMETRY` (`0x03`).
 */
export function parseNativeTelemetryMessages(
  data: Uint8Array
): NativeTelemetryMessage[] {
  const messages: NativeTelemetryMessage[] = []
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  let offset = 0

  while (offset + 2 <= data.length) {
    const msgSize = view.getUint16(offset, true)
    offset += 2
    if (msgSize < 6 || offset + msgSize > data.length) {
      break
    }
    const manufacturer = view.getUint8(offset)
    const deviceId = view.getUint16(offset + 1, true)
    const location = view.getUint16(offset + 3, true)
    const mode = view.getUint8(offset + 5)
    const payload = data.slice(offset + 6, offset + msgSize)
    messages.push({ manufacturer, deviceId, location, mode, payload })
    offset += msgSize
  }

  return messages
}

/**
 * Decodes the payload of a native telemetry message for a LEGO motor with a
 * rotation sensor (`pbio_port_get_telemetry` in `lib/pbio/src/port.c`).
 * - 4 bytes (idle/unconfigured): `[int32_le angle]`
 * - 7 bytes (active servo): `[int32_le angle, int16_le speed, uint8 status]`
 *   where `status & 0x01` is `done` and `status & 0x02` is `stalled`.
 */
export function decodeNativeMotorTelemetry(
  payload: Uint8Array
): DecodedNativeMotorTelemetry | null {
  if (payload.length < 4) {
    return null
  }
  const view = new DataView(
    payload.buffer,
    payload.byteOffset,
    payload.byteLength
  )
  const angle = view.getInt32(0, true)
  if (payload.length >= 7) {
    const speed = view.getInt16(4, true)
    const status = view.getUint8(6)
    return {
      angle,
      speed,
      done: (status & 0x01) !== 0,
      stalled: (status & 0x02) !== 0,
    }
  }
  return {
    angle,
    speed: null,
    stalled: null,
    done: null,
  }
}

export function decodeNativeForceSensorTelemetry(
  payload: Uint8Array
): DecodedNativeForceSensorTelemetry | null {
  if (payload.length < 1) {
    return null
  }
  const rawForce = payload[0]!
  const forceN = Math.min(10, Math.max(0, rawForce / 10))
  const distanceMm =
    payload.length >= 2
      ? Math.min(8, Math.max(0, payload[1]! / 10))
      : Number((forceN * 0.8).toFixed(2))
  const touched =
    payload.length >= 3 ? (payload[2]! & 0x01) !== 0 : forceN >= 0.1
  const pressed =
    payload.length >= 3 ? (payload[2]! & 0x02) !== 0 : forceN >= 0.5
  return {
    forceN: Number(forceN.toFixed(1)),
    distanceMm: Number(distanceMm.toFixed(1)),
    pressed,
    touched,
  }
}

const textDecoder = new TextDecoder()

export function parseCapabilities(bytes: Uint8Array | null): HubCapabilities {
  if (!bytes || bytes.length < 10) {
    return {
      maxWriteSize: 20,
      flags: 0,
      maxUserProgramSize: 32768,
      numOfSlots: 1,
    }
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return {
    maxWriteSize: Math.max(20, view.getUint16(0, true)),
    flags: view.getUint32(2, true),
    maxUserProgramSize: view.getUint32(6, true),
    numOfSlots: bytes.length >= 11 ? view.getUint8(10) : 1,
  }
}

export function parsePnpId(bytes: Uint8Array | null): HubPnpId | null {
  if (!bytes || bytes.length < 7) {
    return null
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return {
    vendorIdSource: view.getUint8(0),
    vendorId: view.getUint16(1, true),
    productId: view.getUint16(3, true),
    productVersion: view.getUint16(5, true),
  }
}

export function parsePybricksEvent(data: Uint8Array): PybricksEvent | null {
  if (data.length === 0) {
    return null
  }
  const eventId = data[0]

  switch (eventId) {
    case PYBRICKS_EVENT.STATUS_REPORT: {
      if (data.length < 5) {
        return null
      }
      const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
      const flags = view.getUint32(1, true)
      return {
        type: "status_report",
        flags,
        runningProgId: data.length >= 6 ? view.getUint8(5) : null,
        selectedSlot: data.length >= 7 ? view.getUint8(6) : null,
        isUserProgramRunning:
          (flags & PYBRICKS_STATUS_FLAG.USER_PROGRAM_RUNNING) !== 0,
        isTelemetryActive:
          (flags & PYBRICKS_STATUS_FLAG.TELEMETRY_ACTIVE) !== 0,
      }
    }

    case PYBRICKS_EVENT.WRITE_STDOUT: {
      const bytes = data.slice(1)
      return {
        type: "stdout",
        bytes,
        text: textDecoder.decode(bytes),
      }
    }

    case PYBRICKS_EVENT.WRITE_APP_DATA: {
      return {
        type: "app_data",
        payload: data.slice(1),
      }
    }

    case PYBRICKS_EVENT.WRITE_TELEMETRY: {
      return {
        type: "telemetry",
        messages: parseNativeTelemetryMessages(data.subarray(1)),
      }
    }

    default:
      return null
  }
}

export const STDOUT_TELEMETRY_SYNC_0 = 0xfe
export const STDOUT_TELEMETRY_SYNC_1 = 0xaa

export interface StdoutDemuxResult {
  packets: Uint8Array[]
  text: string
}

/**
 * Demultiplexes framed binary telemetry packets (`0xFE 0xAA <len> <payload>`)
 * from plain text on Pybricks `WRITE_STDOUT` notifications.
 *
 * Used when the hub firmware does not expose `AppData.write_bytes()` (e.g. Pybricks v3.x).
 * Bytes `0xFE` and `0xAA` cannot form a valid UTF-8 sequence, so framed packets
 * never collide with normal `print()` output or MicroPython tracebacks.
 */
export class StdoutTelemetryDemuxer {
  private pending: Uint8Array = new Uint8Array(0)
  private readonly decoder = new TextDecoder()

  push(chunk: Uint8Array): StdoutDemuxResult {
    let buf: Uint8Array
    if (this.pending.length > 0) {
      buf = new Uint8Array(this.pending.length + chunk.length)
      buf.set(this.pending, 0)
      buf.set(chunk, this.pending.length)
      this.pending = new Uint8Array(0)
    } else {
      buf = chunk
    }

    const packets: Uint8Array[] = []
    const textSegments: Uint8Array[] = []
    let i = 0

    while (i < buf.length) {
      if (buf[i] === STDOUT_TELEMETRY_SYNC_0) {
        if (i + 1 >= buf.length) {
          this.pending = buf.slice(i)
          break
        }
        if (buf[i + 1] !== STDOUT_TELEMETRY_SYNC_1) {
          textSegments.push(buf.subarray(i, i + 1))
          i += 1
          continue
        }
        if (i + 2 >= buf.length) {
          this.pending = buf.slice(i)
          break
        }
        const payloadLen = buf[i + 2]!
        const frameEnd = i + 3 + payloadLen
        if (frameEnd > buf.length) {
          this.pending = buf.slice(i)
          break
        }
        packets.push(buf.slice(i + 3, frameEnd))
        i = frameEnd
      } else {
        const nextSync = buf.indexOf(STDOUT_TELEMETRY_SYNC_0, i + 1)
        const end = nextSync === -1 ? buf.length : nextSync
        textSegments.push(buf.subarray(i, end))
        i = end
      }
    }

    let text = ""
    if (textSegments.length === 1) {
      text = this.decoder.decode(textSegments[0]!, { stream: true })
    } else if (textSegments.length > 1) {
      let totalLen = 0
      for (const seg of textSegments) {
        totalLen += seg.length
      }
      const merged = new Uint8Array(totalLen)
      let offset = 0
      for (const seg of textSegments) {
        merged.set(seg, offset)
        offset += seg.length
      }
      text = this.decoder.decode(merged, { stream: true })
    }

    return { packets, text }
  }
}
