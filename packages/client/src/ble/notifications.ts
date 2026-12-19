import { PYBRICKS_EVENT, PYBRICKS_STATUS_FLAG } from "./constants"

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

export type PybricksEvent = StatusReportEvent | StdoutEvent | AppDataEvent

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

    default:
      return null
  }
}
