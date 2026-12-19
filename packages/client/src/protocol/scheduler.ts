import { PYBRICKS_COMMAND } from "../ble/constants"
import type { BleTransport } from "../transport/types"
import { encodeFrame, encodePingPayload, type AckPacket } from "./codec"
import { ACK_STATUS, HOST_OPCODE, type HostOpcode } from "./constants"

export type DeliveryMode = "coalesce" | "queued"

export interface DeliveryOptions {
  delivery?: DeliveryMode
}

export interface QueuedCommandOptions {
  /** Wait for DONE (status=1) rather than resolving on initial ACK (status=0). */
  expectDone?: boolean
  /** Optional RPC timeout in milliseconds. */
  timeoutMs?: number
}

export class HubCommandError extends Error {
  readonly seq: number
  readonly errorCode: number

  constructor(seq: number, errorCode: number, message?: string) {
    super(
      message ?? `Hub command seq=${seq} failed with error code ${errorCode}`
    )
    this.name = "HubCommandError"
    this.seq = seq
    this.errorCode = errorCode
  }
}

export class HubCommandCancelledError extends Error {
  readonly seq: number

  constructor(seq: number, message?: string) {
    super(message ?? `Hub command seq=${seq} was cancelled/superseded`)
    this.name = "HubCommandCancelledError"
    this.seq = seq
  }
}

interface PendingCoalesceSlot {
  opcode: HostOpcode
  payload: Uint8Array
}

interface QueuedCommandItem {
  seq: number
  opcode: HostOpcode
  payload: Uint8Array
  expectDone: boolean
  timeoutMs?: number
  resolve: (ack: AckPacket) => void
  reject: (reason: unknown) => void
}

interface InFlightRpc {
  expectDone: boolean
  resolve: (ack: AckPacket) => void
  reject: (reason: unknown) => void
  timer?: ReturnType<typeof setTimeout>
}

export interface CommandSchedulerOptions {
  maxWriteSize?: number
  heartbeatIntervalMs?: number
  now?: () => number
  onTransportDisconnected?: () => void
}

export class CommandScheduler {
  private readonly transport: BleTransport
  private maxWriteSize: number
  private readonly heartbeatIntervalMs: number
  private readonly now: () => number
  private readonly onTransportDisconnected?: () => void

  private readonly coalesceSlots = new Map<string, PendingCoalesceSlot>()
  private readonly queuedCommands: QueuedCommandItem[] = []
  private readonly pendingRpcs = new Map<number, InFlightRpc>()

  private nextSeq = 1
  private flushing = false
  private lastSentAt = 0
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null
  private disposed = false

  constructor(transport: BleTransport, options: CommandSchedulerOptions = {}) {
    this.transport = transport
    this.maxWriteSize = Math.max(20, options.maxWriteSize ?? 20)
    this.heartbeatIntervalMs = options.heartbeatIntervalMs ?? 150
    this.now = options.now ?? (() => Date.now())
    this.onTransportDisconnected = options.onTransportDisconnected
  }

  setMaxWriteSize(maxWriteSize: number): void {
    this.maxWriteSize = Math.max(20, maxWriteSize)
  }

  getLastSentAt(): number {
    return this.lastSentAt
  }

  getPendingCoalesceCount(): number {
    return this.coalesceSlots.size
  }

  getPendingRpcCount(): number {
    return this.pendingRpcs.size + this.queuedCommands.length
  }

  /**
   * Coalescing (latest-wins) command keyed by resource.
   * Overwrites any unsent coalesced command for the same resource while a BLE write is in flight.
   */
  coalesce(
    resourceKey: string,
    opcode: HostOpcode,
    payload: Uint8Array = new Uint8Array(0)
  ): void {
    if (this.disposed) {
      return
    }
    this.coalesceSlots.set(resourceKey, { opcode, payload })
    this.scheduleFlush()
  }

  /**
   * Strict FIFO + RPC command.
   * Immediately clears any unsent coalesced slot for the same resourceKey so stale setpoints
   * can never execute after a stop or discrete move.
   */
  enqueue(
    resourceKey: string | null,
    opcode: HostOpcode,
    payload: Uint8Array = new Uint8Array(0),
    options: QueuedCommandOptions = {}
  ): Promise<AckPacket> {
    if (this.disposed) {
      return Promise.reject(new Error("CommandScheduler is disposed"))
    }
    if (resourceKey !== null) {
      this.coalesceSlots.delete(resourceKey)
    }

    const seq = this.allocateSeq()
    return new Promise<AckPacket>((resolve, reject) => {
      this.queuedCommands.push({
        seq,
        opcode,
        payload,
        expectDone: options.expectDone ?? false,
        timeoutMs: options.timeoutMs,
        resolve,
        reject,
      })
      this.scheduleFlush()
    })
  }

  /**
   * Handles incoming ACK/DONE/ERR/CANCELLED telemetry packets from the hub.
   */
  handleAck(packet: AckPacket): void {
    const rpc = this.pendingRpcs.get(packet.seq)
    if (!rpc) {
      return
    }

    if (packet.status === ACK_STATUS.ERR) {
      this.clearRpc(packet.seq)
      rpc.reject(new HubCommandError(packet.seq, packet.errorCode))
      return
    }

    if (packet.status === ACK_STATUS.CANCELLED) {
      this.clearRpc(packet.seq)
      rpc.reject(new HubCommandCancelledError(packet.seq))
      return
    }

    if (packet.status === ACK_STATUS.DONE) {
      this.clearRpc(packet.seq)
      rpc.resolve(packet)
      return
    }

    if (packet.status === ACK_STATUS.ACK && !rpc.expectDone) {
      this.clearRpc(packet.seq)
      rpc.resolve(packet)
    }
  }

  startHeartbeat(): void {
    if (this.heartbeatTimer || this.disposed) {
      return
    }
    this.lastSentAt = this.now()
    const checkPeriod = Math.max(20, Math.floor(this.heartbeatIntervalMs / 3))
    this.heartbeatTimer = setInterval(() => {
      if (this.disposed) {
        return
      }
      if (!this.transport.connected) {
        this.onTransportDisconnected?.()
        return
      }
      if (this.now() - this.lastSentAt >= this.heartbeatIntervalMs) {
        this.coalesce("__heartbeat__", HOST_OPCODE.PING, encodePingPayload())
      }
    }, checkPeriod)
  }

  stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer)
      this.heartbeatTimer = null
    }
  }

  failAllPending(reason: Error = new Error("Connection lost")): void {
    this.coalesceSlots.clear()

    while (this.queuedCommands.length > 0) {
      const item = this.queuedCommands.shift()
      item?.reject(reason)
    }

    for (const [seq, rpc] of this.pendingRpcs.entries()) {
      if (rpc.timer) {
        clearTimeout(rpc.timer)
      }
      this.pendingRpcs.delete(seq)
      rpc.reject(reason)
    }
  }

  dispose(reason: Error = new Error("CommandScheduler disposed")): void {
    this.disposed = true
    this.stopHeartbeat()
    this.failAllPending(reason)
  }

  private allocateSeq(): number {
    for (let attempts = 0; attempts < 255; attempts++) {
      const candidate = this.nextSeq
      this.nextSeq = this.nextSeq >= 255 ? 1 : this.nextSeq + 1
      if (!this.pendingRpcs.has(candidate)) {
        return candidate
      }
    }
    throw new Error("No free command sequence IDs available (255 in flight)")
  }

  private clearRpc(seq: number): void {
    const rpc = this.pendingRpcs.get(seq)
    if (rpc?.timer) {
      clearTimeout(rpc.timer)
    }
    this.pendingRpcs.delete(seq)
  }

  private scheduleFlush(): void {
    if (this.flushing || this.disposed) {
      return
    }
    void this.flushLoop()
  }

  private async flushLoop(): Promise<void> {
    if (this.flushing) {
      return
    }
    this.flushing = true

    try {
      while (
        !this.disposed &&
        (this.queuedCommands.length > 0 || this.coalesceSlots.size > 0)
      ) {
        const maxStdinBytes = Math.max(1, this.maxWriteSize - 1)
        const batchFrames: Uint8Array[] = []
        const batchedQueued: QueuedCommandItem[] = []
        let batchByteLen = 0

        // 1. Pull FIFO queued commands first
        while (this.queuedCommands.length > 0) {
          const next = this.queuedCommands[0]!
          const frame = encodeFrame(next.seq, next.opcode, next.payload)
          if (
            batchFrames.length > 0 &&
            batchByteLen + frame.length > maxStdinBytes
          ) {
            break
          }
          this.queuedCommands.shift()
          batchFrames.push(frame)
          batchedQueued.push(next)
          batchByteLen += frame.length
          if (batchByteLen >= maxStdinBytes) {
            break
          }
        }

        // 2. Pack dirty coalesce slots if space remains
        if (this.coalesceSlots.size > 0 && batchByteLen < maxStdinBytes) {
          for (const [key, slot] of Array.from(this.coalesceSlots.entries())) {
            const frame = encodeFrame(0, slot.opcode, slot.payload)
            if (
              batchFrames.length > 0 &&
              batchByteLen + frame.length > maxStdinBytes
            ) {
              break
            }
            this.coalesceSlots.delete(key)
            batchFrames.push(frame)
            batchByteLen += frame.length
            if (batchByteLen >= maxStdinBytes) {
              break
            }
          }
        }

        if (batchFrames.length === 0) {
          break
        }

        // Register pending RPCs before writing so synchronous mock ACKs resolve cleanly
        for (const item of batchedQueued) {
          const rpc: InFlightRpc = {
            expectDone: item.expectDone,
            resolve: item.resolve,
            reject: item.reject,
          }
          if (item.timeoutMs !== undefined && item.timeoutMs > 0) {
            rpc.timer = setTimeout(() => {
              this.clearRpc(item.seq)
              item.reject(
                new Error(
                  `Hub command seq=${item.seq} timed out after ${item.timeoutMs}ms`
                )
              )
            }, item.timeoutMs)
          }
          this.pendingRpcs.set(item.seq, rpc)
        }

        // Assemble WriteStdin payload: [0x06, ...frames]
        const packet = new Uint8Array(1 + batchByteLen)
        packet[0] = PYBRICKS_COMMAND.WRITE_STDIN
        let offset = 1
        for (const frame of batchFrames) {
          packet.set(frame, offset)
          offset += frame.length
        }

        try {
          await this.transport.writeControl(packet)
          this.lastSentAt = this.now()
        } catch (error) {
          for (const item of batchedQueued) {
            this.clearRpc(item.seq)
            item.reject(error)
          }
          break
        }
      }
    } finally {
      this.flushing = false
    }
  }
}
