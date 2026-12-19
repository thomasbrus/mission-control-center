import { describe, expect, it } from "vitest"
import {
  PYBRICKS_COMMAND,
  PYBRICKS_EVENT,
  STDOUT_TELEMETRY_SYNC_0,
  STDOUT_TELEMETRY_SYNC_1,
  StdoutTelemetryDemuxer,
  ensureRuntimeRunning,
} from "../src/ble"
import { PROTOCOL_VERSION, RUNTIME_HASH } from "../src/generated/runtime"
import { DEVICE_TYPE, HUB_TYPE, encodeTelemetryPacket } from "../src/protocol"
import { MockTransport } from "../src/transport"

function frameStdoutPacket(payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(3 + payload.length)
  out[0] = STDOUT_TELEMETRY_SYNC_0
  out[1] = STDOUT_TELEMETRY_SYNC_1
  out[2] = payload.length
  out.set(payload, 3)
  return out
}

describe("StdoutTelemetryDemuxer", () => {
  it("extracts chunked and coalesced telemetry frames while preserving plain stdout text", () => {
    const demuxer = new StdoutTelemetryDemuxer()
    const pkt1 = new Uint8Array([0x01, 0x02, 0x03, 0x04])
    const pkt2 = new Uint8Array([0x10, 0xaa, 0xbb])
    const encoder = new TextEncoder()

    const stream = new Uint8Array([
      ...encoder.encode("booting\n"),
      ...frameStdoutPacket(pkt1),
      ...frameStdoutPacket(pkt2),
      ...encoder.encode("ready\n"),
    ])

    const packets: Uint8Array[] = []
    let text = ""
    // Feed 2 bytes at a time to exercise arbitrary BLE notification chunking
    for (let i = 0; i < stream.length; i += 2) {
      const res = demuxer.push(stream.slice(i, i + 2))
      packets.push(...res.packets)
      text += res.text
    }

    expect(packets).toHaveLength(2)
    expect(Array.from(packets[0]!)).toEqual(Array.from(pkt1))
    expect(Array.from(packets[1]!)).toEqual(Array.from(pkt2))
    expect(text).toBe("booting\nready\n")
  })
})

describe("ensureRuntimeRunning", () => {
  it("accepts HELLO framed over WRITE_STDOUT (Pybricks v3.x fallback)", async () => {
    const transport = new MockTransport({ maxWriteSize: 256 })
    await transport.connect()

    const helloPayload = encodeTelemetryPacket({
      type: "hello",
      protocolVersion: PROTOCOL_VERSION,
      runtimeHash: RUNTIME_HASH,
      hubType: HUB_TYPE.INVENTOR_HUB,
      portCount: 6,
      devices: [
        DEVICE_TYPE.MOTOR,
        DEVICE_TYPE.NONE,
        DEVICE_TYPE.NONE,
        DEVICE_TYPE.NONE,
        DEVICE_TYPE.NONE,
        DEVICE_TYPE.NONE,
      ],
    })

    const origWrite = transport.writeControl.bind(transport)
    transport.writeControl = async (data: Uint8Array) => {
      await origWrite(data)
      if (data[0] === PYBRICKS_COMMAND.START_USER_PROGRAM) {
        const framed = frameStdoutPacket(helloPayload)
        const notif = new Uint8Array(1 + framed.length)
        notif[0] = PYBRICKS_EVENT.WRITE_STDOUT
        notif.set(framed, 1)
        transport.emitNotification(notif)
      }
    }

    const result = await ensureRuntimeRunning(
      transport,
      {
        maxWriteSize: 256,
        flags: 0,
        maxUserProgramSize: 32768,
        numOfSlots: 5,
      },
      { helloTimeoutMs: 200, postFlashHelloTimeoutMs: 200 }
    )

    expect(result.flashed).toBe(false)
    expect(Array.from(result.helloPayload)).toEqual(Array.from(helloPayload))
  })

  it("includes hub stdout diagnostics when HELLO times out after flashing", async () => {
    const transport = new MockTransport({ maxWriteSize: 256 })
    await transport.connect()

    let startCount = 0
    const origWrite = transport.writeControl.bind(transport)
    transport.writeControl = async (data: Uint8Array) => {
      await origWrite(data)
      if (data[0] === PYBRICKS_COMMAND.START_USER_PROGRAM) {
        startCount++
        if (startCount === 2) {
          const msg = new TextEncoder().encode(
            "Traceback:\nImportError: no module named 'foo'\n"
          )
          const notif = new Uint8Array(1 + msg.length)
          notif[0] = PYBRICKS_EVENT.WRITE_STDOUT
          notif.set(msg, 1)
          transport.emitNotification(notif)
        }
      }
    }

    await expect(
      ensureRuntimeRunning(
        transport,
        {
          maxWriteSize: 256,
          flags: 0,
          maxUserProgramSize: 32768,
          numOfSlots: 5,
        },
        {
          helloTimeoutMs: 20,
          postFlashHelloTimeoutMs: 50,
          runtimeMpy: new Uint8Array([1, 2, 3, 4]),
        }
      )
    ).rejects.toThrow(/ImportError: no module named 'foo'/)
  })

  it("falls back to auto-flash when fast-path START_USER_PROGRAM rejects on empty slot 0", async () => {
    const transport = new MockTransport({ maxWriteSize: 256 })
    await transport.connect()

    const helloPayload = encodeTelemetryPacket({
      type: "hello",
      protocolVersion: PROTOCOL_VERSION,
      runtimeHash: RUNTIME_HASH,
      hubType: HUB_TYPE.INVENTOR_HUB,
      portCount: 6,
      devices: [
        DEVICE_TYPE.MOTOR,
        DEVICE_TYPE.NONE,
        DEVICE_TYPE.NONE,
        DEVICE_TYPE.NONE,
        DEVICE_TYPE.NONE,
        DEVICE_TYPE.NONE,
      ],
    })

    let startCount = 0
    const origWrite = transport.writeControl.bind(transport)
    transport.writeControl = async (data: Uint8Array) => {
      if (data[0] === PYBRICKS_COMMAND.START_USER_PROGRAM) {
        startCount++
        if (startCount === 1) {
          throw new Error("GATT operation failed for unknown reason.")
        }
        await origWrite(data)
        const notif = new Uint8Array(1 + helloPayload.length)
        notif[0] = PYBRICKS_EVENT.WRITE_APP_DATA
        notif.set(helloPayload, 1)
        transport.emitNotification(notif)
        return
      }
      await origWrite(data)
    }

    const result = await ensureRuntimeRunning(
      transport,
      {
        maxWriteSize: 256,
        flags: 0,
        maxUserProgramSize: 32768,
        numOfSlots: 5,
      },
      {
        helloTimeoutMs: 50,
        postFlashHelloTimeoutMs: 200,
        runtimeMpy: new Uint8Array([1, 2, 3, 4]),
      }
    )

    expect(result.flashed).toBe(true)
    expect(Array.from(result.helloPayload)).toEqual(Array.from(helloPayload))
  })
})
