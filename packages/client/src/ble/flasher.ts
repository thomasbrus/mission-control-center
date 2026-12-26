import {
  PROTOCOL_VERSION,
  RUNTIME_HASH,
  RUNTIME_MPY,
} from "../generated/runtime"
import type { BleTransport } from "../transport/types"
import { PYBRICKS_COMMAND } from "./constants"
import {
  StdoutTelemetryDemuxer,
  parsePybricksEvent,
  type HubCapabilities,
} from "./notifications"

export type FlashPhase =
  "checking" | "stopping" | "uploading" | "starting" | "ready"

export interface FlashProgress {
  phase: FlashPhase
  bytesSent: number
  totalBytes: number
  percent: number
}

export interface AutoFlashOptions {
  /** Try starting slot 0 before uploading to reuse a matching runtime (default: false). */
  fastStart?: boolean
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

interface WaitForHelloResult {
  payload: Uint8Array | null
  stdout: string
}

interface WaitForHelloHandle {
  promise: Promise<WaitForHelloResult>
  cancel: () => void
}

function waitForHello(
  transport: BleTransport,
  timeoutMs: number
): WaitForHelloHandle {
  let cancel!: () => void
  const promise = new Promise<WaitForHelloResult>((resolve) => {
    let settled = false
    let stdoutLog = ""
    const demuxer = new StdoutTelemetryDemuxer()

    const done = (payload: Uint8Array | null) => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      unsubNotif()
      unsubDisc()
      resolve({ payload, stdout: stdoutLog.trim() })
    }

    cancel = () => done(null)

    const timer = setTimeout(() => done(null), timeoutMs)
    const unsubNotif = transport.onNotification((data) => {
      const event = parsePybricksEvent(data)
      if (!event) {
        return
      }
      if (event.type === "app_data") {
        if (parseHelloHeader(event.payload)) {
          done(event.payload)
        }
        return
      }
      if (event.type === "stdout") {
        const { packets, text } = demuxer.push(event.bytes)
        if (text.length > 0) {
          stdoutLog += text
        }
        for (const payload of packets) {
          if (parseHelloHeader(payload)) {
            done(payload)
            return
          }
        }
      }
    })
    const unsubDisc = transport.onDisconnect(() => done(null))
  })
  return { promise, cancel }
}

function waitForProgramStopped(
  transport: BleTransport,
  timeoutMs = 300
): Promise<void> {
  return new Promise((resolve) => {
    let settled = false
    const done = () => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      unsubNotif()
      unsubDisc()
      resolve()
    }

    const timer = setTimeout(done, timeoutMs)
    const unsubNotif = transport.onNotification((data) => {
      const event = parsePybricksEvent(data)
      if (event?.type === "status_report" && !event.isUserProgramRunning) {
        done()
      }
    })
    const unsubDisc = transport.onDisconnect(done)
  })
}

/**
 * Sends `STOP_USER_PROGRAM` and waits briefly for the hub to report that the
 * user program has stopped (so it returns to idle and can resume BLE advertising).
 */
export async function stopUserProgram(
  transport: BleTransport,
  timeoutMs = 300
): Promise<void> {
  if (!transport.connected) {
    return
  }
  const stopPromise = waitForProgramStopped(transport, timeoutMs)
  await transport.writeControl(encodeStopUserProgram())
  await stopPromise
}

export async function ensureRuntimeRunning(
  transport: BleTransport,
  capabilities: HubCapabilities,
  options: AutoFlashOptions = {}
): Promise<AutoFlashResult> {
  const fastStart = options.fastStart ?? false
  const helloTimeoutMs = options.helloTimeoutMs ?? 400
  const postFlashHelloTimeoutMs = options.postFlashHelloTimeoutMs ?? 4000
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

  if (fastStart) {
    // Fast path: start slot 0 and await matching HELLO.
    // On freshly flashed firmware (empty slot 0), START_USER_PROGRAM returns an ATT error
    // (surfaced by Web Bluetooth as "GATT operation failed for unknown reason") — fall through to auto-flash.
    emitProgress("checking", 0)
    let observedProgramRunning = false
    const unsubRunningCheck = transport.onNotification((data) => {
      const event = parsePybricksEvent(data)
      if (event?.type === "status_report") {
        observedProgramRunning = event.isUserProgramRunning
      }
    })

    const tryFastStart = async (): Promise<{
      payload: Uint8Array | null
      writeFailed: boolean
    }> => {
      const fastHelloWait = waitForHello(transport, helloTimeoutMs)
      try {
        await transport.writeControl(encodeStartUserProgram(0))
      } catch {
        fastHelloWait.cancel()
        return { payload: null, writeFailed: true }
      }
      const res = await fastHelloWait.promise
      return { payload: res.payload, writeFailed: false }
    }

    let { payload: fastHello, writeFailed } = await tryFastStart()
    // Only stop and retry if START_USER_PROGRAM was rejected while another program was already running,
    // not if slot 0 started and timed out without emitting HELLO.
    if (!fastHello && writeFailed && observedProgramRunning) {
      try {
        await stopUserProgram(transport, 300)
        ;({ payload: fastHello } = await tryFastStart())
      } catch {
        fastHello = null
      }
    }
    unsubRunningCheck()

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
  }

  // Auto-flash fallback
  if (runtimeMpy.length > capabilities.maxUserProgramSize) {
    throw new Error(
      `Bundled runtime (${runtimeMpy.length} bytes) exceeds hub maxUserProgramSize (${capabilities.maxUserProgramSize} bytes).`
    )
  }

  const writeStep = async (step: string, data: Uint8Array): Promise<void> => {
    try {
      await transport.writeControl(data)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      throw new Error(`BLE write failed during ${step}: ${msg}`)
    }
  }

  emitProgress("stopping", 0)
  const stopPromise = waitForProgramStopped(transport, 300)
  await writeStep("stopping", encodeStopUserProgram())
  await stopPromise
  // Invalidate metadata before writing RAM chunks
  await writeStep(
    "invalidating program metadata",
    encodeWriteUserProgramMeta(0)
  )

  const chunkSize = Math.max(1, capabilities.maxWriteSize - 5)
  let offset = 0
  while (offset < totalBytes) {
    const end = Math.min(offset + chunkSize, totalBytes)
    const chunk = runtimeMpy.subarray(offset, end)
    await writeStep(
      `uploading (${offset}/${totalBytes} bytes)`,
      encodeWriteUserRam(offset, chunk)
    )
    offset = end
    emitProgress("uploading", offset)
  }

  await writeStep(
    "writing program metadata",
    encodeWriteUserProgramMeta(totalBytes)
  )

  emitProgress("starting", totalBytes)
  const postHelloWait = waitForHello(transport, postFlashHelloTimeoutMs)
  try {
    await writeStep("starting runtime", encodeStartUserProgram(0))
  } catch (err) {
    postHelloWait.cancel()
    throw err
  }
  const { payload: postHello, stdout: postStdout } = await postHelloWait.promise

  if (!postHello) {
    const detail = postStdout ? ` Hub stdout:\n${postStdout}` : ""
    throw new Error(
      `Hub did not emit HELLO within ${postFlashHelloTimeoutMs}ms after flashing runtime.${detail}`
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
