import { describe, expect, it, vi } from "vitest"
import { PYBRICKS_COMMAND } from "../src/ble/constants"
import {
  ACK_STATUS,
  CommandScheduler,
  FrameParser,
  HOST_OPCODE,
  HubCommandCancelledError,
  HubCommandError,
  encodeMotorRunPayload,
  encodeMotorStopPayload,
} from "../src/protocol"
import { MockTransport } from "../src/transport"

function extractFrames(writes: Uint8Array[]) {
  const parser = new FrameParser()
  const frames = []
  for (const w of writes) {
    expect(w[0]).toBe(PYBRICKS_COMMAND.WRITE_STDIN)
    frames.push(...parser.push(w.subarray(1)))
  }
  return frames
}

describe("CommandScheduler", () => {
  it("coalesces rapid updates for the same resource while a BLE write is in flight", async () => {
    const transport = new MockTransport({
      writeLatencyMs: 15,
      maxWriteSize: 64,
    })
    await transport.connect()
    const scheduler = new CommandScheduler(transport, { maxWriteSize: 64 })

    // First write starts immediately
    scheduler.coalesce(
      "motor:A",
      HOST_OPCODE.MOTOR_RUN,
      encodeMotorRunPayload(0, 100)
    )
    // Rapid updates while first write is in flight — intermediates should be dropped
    scheduler.coalesce(
      "motor:A",
      HOST_OPCODE.MOTOR_RUN,
      encodeMotorRunPayload(0, 200)
    )
    scheduler.coalesce(
      "motor:A",
      HOST_OPCODE.MOTOR_RUN,
      encodeMotorRunPayload(0, 300)
    )
    scheduler.coalesce(
      "motor:A",
      HOST_OPCODE.MOTOR_RUN,
      encodeMotorRunPayload(0, 500)
    )

    await new Promise((r) => setTimeout(r, 60))

    const frames = extractFrames(transport.writes)
    expect(frames).toHaveLength(2)
    const speed0 = new DataView(frames[0]!.payload.buffer).getInt16(1, true)
    const speed1 = new DataView(frames[1]!.payload.buffer).getInt16(1, true)
    expect(speed0).toBe(100)
    expect(speed1).toBe(500)
    scheduler.dispose()
  })

  it("clears unsent coalesced slot for the same resource when a queued command is enqueued", async () => {
    const transport = new MockTransport({
      writeLatencyMs: 20,
      maxWriteSize: 64,
      onWrite: (data) => {
        const parser = new FrameParser()
        for (const frame of parser.push(data.subarray(1))) {
          if (frame.seq !== 0) {
            scheduler.handleAck({
              type: "ack",
              seq: frame.seq,
              status: ACK_STATUS.ACK,
              errorCode: 0,
            })
          }
        }
      },
    })
    await transport.connect()
    const scheduler = new CommandScheduler(transport, { maxWriteSize: 64 })

    // Occupy the link with motor:B
    scheduler.coalesce(
      "motor:B",
      HOST_OPCODE.MOTOR_RUN,
      encodeMotorRunPayload(1, 200)
    )
    // Queue a coalesced setpoint on motor:A while link is busy
    scheduler.coalesce(
      "motor:A",
      HOST_OPCODE.MOTOR_RUN,
      encodeMotorRunPayload(0, 999)
    )
    // Now enqueue a strict STOP on motor:A — must drop the unsent 999 setpoint!
    await scheduler.enqueue(
      "motor:A",
      HOST_OPCODE.MOTOR_STOP,
      encodeMotorStopPayload(0, "brake")
    )

    await new Promise((r) => setTimeout(r, 40))

    const frames = extractFrames(transport.writes)
    const motorAFrames = frames.filter((f) => f.payload[0] === 0)
    expect(motorAFrames).toHaveLength(1)
    expect(motorAFrames[0]!.opcode).toBe(HOST_OPCODE.MOTOR_STOP)
    scheduler.dispose()
  })

  it("resolves queued RPCs on ACK/DONE and rejects on ERR, CANCELLED, or disconnect", async () => {
    const transport = new MockTransport({ maxWriteSize: 64 })
    await transport.connect()
    const scheduler = new CommandScheduler(transport, { maxWriteSize: 64 })

    const pDone = scheduler.enqueue(
      "motor:A",
      HOST_OPCODE.MOTOR_RUN_ANGLE,
      new Uint8Array(8),
      { expectDone: true }
    )
    const pErr = scheduler.enqueue(
      "motor:B",
      HOST_OPCODE.MOTOR_STOP,
      encodeMotorStopPayload(1, "brake")
    )
    const pCancel = scheduler.enqueue(
      "motor:C",
      HOST_OPCODE.MOTOR_RUN_ANGLE,
      new Uint8Array(8),
      { expectDone: true }
    )

    await new Promise((r) => setTimeout(r, 10))
    const frames = extractFrames(transport.writes)
    expect(frames).toHaveLength(3)

    // Initial ACK on expectDone should not resolve yet
    scheduler.handleAck({
      type: "ack",
      seq: frames[0]!.seq,
      status: ACK_STATUS.ACK,
      errorCode: 0,
    })
    scheduler.handleAck({
      type: "ack",
      seq: frames[0]!.seq,
      status: ACK_STATUS.DONE,
      errorCode: 0,
    })
    await expect(pDone).resolves.toMatchObject({ status: ACK_STATUS.DONE })

    scheduler.handleAck({
      type: "ack",
      seq: frames[1]!.seq,
      status: ACK_STATUS.ERR,
      errorCode: 7,
    })
    await expect(pErr).rejects.toBeInstanceOf(HubCommandError)

    scheduler.handleAck({
      type: "ack",
      seq: frames[2]!.seq,
      status: ACK_STATUS.CANCELLED,
      errorCode: 0,
    })
    await expect(pCancel).rejects.toBeInstanceOf(HubCommandCancelledError)

    const pLost = scheduler.enqueue("hub:light", HOST_OPCODE.LIGHT_OFF)
    scheduler.failAllPending(new Error("link dropped"))
    await expect(pLost).rejects.toThrow("link dropped")
    scheduler.dispose()
  })

  it("emits PING heartbeat frames when idle past heartbeatIntervalMs", async () => {
    vi.useFakeTimers()
    try {
      let now = 1000
      const transport = new MockTransport({ maxWriteSize: 64 })
      await transport.connect()
      const scheduler = new CommandScheduler(transport, {
        maxWriteSize: 64,
        heartbeatIntervalMs: 150,
        now: () => now,
      })

      scheduler.startHeartbeat()
      now += 200
      await vi.advanceTimersByTimeAsync(100)

      const frames = extractFrames(transport.writes)
      expect(frames.some((f) => f.opcode === HOST_OPCODE.PING)).toBe(true)
      scheduler.dispose()
    } finally {
      vi.useRealTimers()
    }
  })

  it("invokes onTransportDisconnected if transport becomes disconnected during heartbeat", async () => {
    vi.useFakeTimers()
    try {
      const transport = new MockTransport({ maxWriteSize: 64 })
      await transport.connect()
      const onTransportDisconnected = vi.fn()
      const scheduler = new CommandScheduler(transport, {
        maxWriteSize: 64,
        heartbeatIntervalMs: 150,
        onTransportDisconnected,
      })

      scheduler.startHeartbeat()
      await transport.disconnect()
      await vi.advanceTimersByTimeAsync(100)

      expect(onTransportDisconnected).toHaveBeenCalled()
      scheduler.dispose()
    } finally {
      vi.useRealTimers()
    }
  })
})
