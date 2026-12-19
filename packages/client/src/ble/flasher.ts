import {
  PROTOCOL_VERSION,
  RUNTIME_HASH,
  RUNTIME_MPY,
} from "../generated/runtime"
import type { BleTransport } from "../transport/types"
import { PYBRICKS_COMMAND } from "./constants"
import { parsePybricksEvent, type HubCapabilities } from "./notifications"

export type FlashPhase =
  | "checking"
  | "stopping"
  | "uploading"
  | "starting"
  | "ready"

export interface FlashProgress {
  phase: FlashPhase
  bytesSent: number
  totalBytes: number
  percent: number
}

export interface AutoFlashOptions {
  helloTimeoutMs?: number
  postFlashHelloTimeoutMs?: number
  onFlashProgress?: (progress: FlashProgress) => void
  runtimeMpy?: Uint8Array
  expectedHash?: number
  expectedProtocolVersion?: number
}

export interface AutoFlashResult {
  helloPayload: Uint8Array
  flashed: boolean
}

const HELLO_PACKET_ID = 0x01

interface HelloHeader {
  protocolVersion: number
  runtimeHash: number
}

function parseHelloHeader(payload: Uint8Array): HelloHeader | null {
  if (payload.length < 8 || payload[0] !== HELLO_PACKET_ID) {
    return null
  }
  const view = new DataView(
    payload.buffer,
    payload.byteOffset,
    payload.byteLength
  )
  return {
    protocolVersion: view.getUint8(1),
    runtimeHash: view.getUint32(2, true),
  }
}

function encodeStartUserProgram(slot = 0): Uint8Array {
  return new Uint8Array([PYBRICKS_COMMAND.START_USER_PROGRAM, slot & 0xff])
}

function encodeStopUserProgram(): Uint8Array {
  return new Uint8Array([PYBRICKS_COMMAND.STOP_USER_PROGRAM])
}

function encodeWriteUserProgramMeta(size: number): Uint8Array {
  const buf = new ArrayBuffer(5)
  const view = new DataView(buf)
  view.setUint8(0, PYBRICKS_COMMAND.WRITE_USER_PROGRAM_META)
  view.setUint32(1, size >>> 0, true)
  return new Uint8Array(buf)
}

function encodeWriteUserRam(offset: number, chunk: Uint8Array): Uint8Array {
  const out = new Uint8Array(5 + chunk.length)
  const view = new DataView(out.buffer)
  view.setUint8(0, PYBRICKS_COMMAND.WRITE_USER_RAM)
  view.setUint32(1, offset >>> 0, true)
  out.set(chunk, 5)
  return out
}

function waitForHello(
  transport: BleTransport,
  timeoutMs: number
): Promise<Uint8Array | null> {
  return new Promise((resolve) => {
    let settled = false
    const done = (payload: Uint8Array | null) => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      unsubNotif()
      unsubDisc()
      resolve(payload)
    }

    const timer = setTimeout(() => done(null), timeoutMs)
    const unsubNotif = transport.onNotification((data) => {
      const event = parsePybricksEvent(data)
      if (event?.type === "app_data" && parseHelloHeader(event.payload)) {
        done(event.payload)
      }
    })
    const unsubDisc = transport.onDisconnect(() => done(null))
  })
}

export async function ensureRuntimeRunning(
  transport: BleTransport,
  capabilities: HubCapabilities,
  options: AutoFlashOptions = {}
): Promise<AutoFlashResult> {
  const helloTimeoutMs = options.helloTimeoutMs ?? 400
  const postFlashHelloTimeoutMs = options.postFlashHelloTimeoutMs ?? 2000
  const runtimeMpy = options.runtimeMpy ?? RUNTIME_MPY
  const expectedHash = options.expectedHash ?? RUNTIME_HASH
  const expectedProtocolVersion =
    options.expectedProtocolVersion ?? PROTOCOL_VERSION
  const totalBytes = runtimeMpy.length

  const emitProgress = (phase: FlashPhase, bytesSent: number) => {
    options.onFlashProgress?.({
      phase,
      bytesSent,
      totalBytes,
      percent:
        totalBytes === 0
          ? 100
          : Math.min(100, Math.round((bytesSent / totalBytes) * 100)),
    })
  }

  // Fast path: start slot 0 and await matching HELLO
  emitProgress("checking", 0)
  const fastHelloPromise = waitForHello(transport, helloTimeoutMs)
  await transport.writeControl(encodeStartUserProgram(0))
  const fastHello = await fastHelloPromise

  if (fastHello) {
    const header = parseHelloHeader(fastHello)
    if (
      header &&
      header.protocolVersion === expectedProtocolVersion &&
      header.runtimeHash === expectedHash
    ) {
      emitProgress("ready", totalBytes)
      return { helloPayload: fastHello, flashed: false }
    }
  }

  // Auto-flash fallback
  if (runtimeMpy.length > capabilities.maxUserProgramSize) {
    throw new Error(
      `Bundled runtime (${runtimeMpy.length} bytes) exceeds hub maxUserProgramSize (${capabilities.maxUserProgramSize} bytes).`
    )
  }

  emitProgress("stopping", 0)
  await transport.writeControl(encodeStopUserProgram())
  // Invalidate metadata before writing RAM chunks
  await transport.writeControl(encodeWriteUserProgramMeta(0))

  const chunkSize = Math.max(1, capabilities.maxWriteSize - 5)
  let offset = 0
  while (offset < totalBytes) {
    const end = Math.min(offset + chunkSize, totalBytes)
    const chunk = runtimeMpy.subarray(offset, end)
    await transport.writeControl(encodeWriteUserRam(offset, chunk))
    offset = end
    emitProgress("uploading", offset)
  }

  await transport.writeControl(encodeWriteUserProgramMeta(totalBytes))

  emitProgress("starting", totalBytes)
  const postHelloPromise = waitForHello(transport, postFlashHelloTimeoutMs)
  await transport.writeControl(encodeStartUserProgram(0))
  const postHello = await postHelloPromise

  if (!postHello) {
    throw new Error(
      `Hub did not emit HELLO within ${postFlashHelloTimeoutMs}ms after flashing runtime.`
    )
  }

  const postHeader = parseHelloHeader(postHello)
  if (
    !postHeader ||
    postHeader.protocolVersion !== expectedProtocolVersion ||
    postHeader.runtimeHash !== expectedHash
  ) {
    throw new Error(
      `Runtime hash/version mismatch after flash (got v${postHeader?.protocolVersion ?? "?"} hash=0x${(postHeader?.runtimeHash ?? 0).toString(16)}, expected v${expectedProtocolVersion} hash=0x${expectedHash.toString(16)}).`
    )
  }

  emitProgress("ready", totalBytes)
  return { helloPayload: postHello, flashed: true }
}
