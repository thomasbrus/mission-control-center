import { describe, expect, it } from "vitest"
import {
  LEGO_DEVICE_TYPE_ID,
  PYBRICKS_COMMAND,
  PYBRICKS_EVENT,
  PYBRICKS_TELEMETRY_LEVEL,
  PYBRICKS_TELEMETRY_MANUFACTURER,
  STDOUT_TELEMETRY_SYNC_0,
  STDOUT_TELEMETRY_SYNC_1,
  StdoutTelemetryDemuxer,
  decodeNativeMotorTelemetry,
  encodeSetTelemetryLevel,
  ensureRuntimeRunning,
  parsePybricksEvent,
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
      { fastStart: true, helloTimeoutMs: 200, postFlashHelloTimeoutMs: 200 }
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
          fastStart: true,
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
        fastStart: true,
        helloTimeoutMs: 50,
        postFlashHelloTimeoutMs: 200,
        runtimeMpy: new Uint8Array([1, 2, 3, 4]),
      }
    )

    expect(result.flashed).toBe(true)
    expect(Array.from(result.helloPayload)).toEqual(Array.from(helloPayload))
  })

  it("uploads without starting slot 0 first by default", async () => {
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

    const commands: number[] = []
    const origWrite = transport.writeControl.bind(transport)
    transport.writeControl = async (data: Uint8Array) => {
      commands.push(data[0]!)
      await origWrite(data)
      if (data[0] === PYBRICKS_COMMAND.START_USER_PROGRAM) {
        const notif = new Uint8Array(1 + helloPayload.length)
        notif[0] = PYBRICKS_EVENT.WRITE_APP_DATA
        notif.set(helloPayload, 1)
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
      {
        postFlashHelloTimeoutMs: 200,
        runtimeMpy: new Uint8Array([1, 2, 3, 4]),
      }
    )

    expect(result.flashed).toBe(true)
    expect(
      commands.filter((c) => c === PYBRICKS_COMMAND.START_USER_PROGRAM)
    ).toHaveLength(1)
    expect(commands.indexOf(PYBRICKS_COMMAND.WRITE_USER_RAM)).toBeLessThan(
      commands.indexOf(PYBRICKS_COMMAND.START_USER_PROGRAM)
    )
  })

  it("does not retry fast-start when slot 0 starts a non-matching program", async () => {
    const transport = new MockTransport({ maxWriteSize: 256 })
    await transport.connect()

    const helloPayload = encodeTelemetryPacket({
      type: "hello",
      protocolVersion: PROTOCOL_VERSION,
      runtimeHash: RUNTIME_HASH,
      hubType: HUB_TYPE.INVENTOR_HUB,
      portCount: 6,
      devices: [
        DEVICE_TYPE.NONE,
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
      await origWrite(data)
      if (data[0] === PYBRICKS_COMMAND.START_USER_PROGRAM) {
        startCount++
        if (startCount === 1) {
          // Simulate an unrelated user program running in slot 0 without emitting HELLO
          const status = new Uint8Array(5)
          const view = new DataView(status.buffer)
          view.setUint8(0, PYBRICKS_EVENT.STATUS_REPORT)
          view.setUint32(1, 1 << 6, true) // USER_PROGRAM_RUNNING
          transport.emitNotification(status)
        } else {
          const notif = new Uint8Array(1 + helloPayload.length)
          notif[0] = PYBRICKS_EVENT.WRITE_APP_DATA
          notif.set(helloPayload, 1)
          transport.emitNotification(notif)
        }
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
      {
        fastStart: true,
        helloTimeoutMs: 25,
        postFlashHelloTimeoutMs: 200,
        runtimeMpy: new Uint8Array([1, 2, 3, 4]),
      }
    )

    expect(result.flashed).toBe(true)
    // Once for fast-start probe, once after uploading — never twice for the non-matching slot 0
    expect(startCount).toBe(2)
  })
})

describe("Pybricks v4.1 native telemetry", () => {
  it("parses bundled WRITE_TELEMETRY messages and decodes motor payloads", () => {
    // Message 1: Port A (location=0), SPIKE Medium Motor (id=48), 7-byte active payload
    const m1Payload = new Uint8Array(7)
    const m1View = new DataView(m1Payload.buffer)
    m1View.setInt32(0, -1450, true) // angle
    m1View.setInt16(4, 320, true) // speed
    m1View.setUint8(6, 0x02) // stalled=true, done=false

    // Message 2: Port B (location=1), SPIKE Large Motor (id=49), 4-byte idle payload
    const m2Payload = new Uint8Array(4)
    new DataView(m2Payload.buffer).setInt32(0, 720, true)

    const buildMsg = (
      id: number,
      location: number,
      mode: number,
      payload: Uint8Array
    ) => {
      const buf = new Uint8Array(2 + 6 + payload.length)
      const v = new DataView(buf.buffer)
      v.setUint16(0, 6 + payload.length, true)
      v.setUint8(2, PYBRICKS_TELEMETRY_MANUFACTURER.LEGO)
      v.setUint16(3, id, true)
      v.setUint16(5, location, true)
      v.setUint8(7, mode)
      buf.set(payload, 8)
      return buf
    }

    const msg1 = buildMsg(LEGO_DEVICE_TYPE_ID.SPIKE_M_MOTOR, 0, 0, m1Payload)
    const msg2 = buildMsg(LEGO_DEVICE_TYPE_ID.SPIKE_L_MOTOR, 1, 0, m2Payload)
    const packet = new Uint8Array(1 + msg1.length + msg2.length)
    packet[0] = PYBRICKS_EVENT.WRITE_TELEMETRY
    packet.set(msg1, 1)
    packet.set(msg2, 1 + msg1.length)

    const event = parsePybricksEvent(packet)
    expect(event?.type).toBe("telemetry")
    if (event?.type !== "telemetry") {
      return
    }

    expect(event.messages).toHaveLength(2)
    expect(event.messages[0]!.deviceId).toBe(LEGO_DEVICE_TYPE_ID.SPIKE_M_MOTOR)
    expect(event.messages[0]!.location).toBe(0)
    expect(decodeNativeMotorTelemetry(event.messages[0]!.payload)).toEqual({
      angle: -1450,
      speed: 320,
      stalled: true,
      done: false,
    })

    expect(event.messages[1]!.deviceId).toBe(LEGO_DEVICE_TYPE_ID.SPIKE_L_MOTOR)
    expect(event.messages[1]!.location).toBe(1)
    expect(decodeNativeMotorTelemetry(event.messages[1]!.payload)).toEqual({
      angle: 720,
      speed: null,
      stalled: null,
      done: null,
    })

    expect(
      Array.from(encodeSetTelemetryLevel(PYBRICKS_TELEMETRY_LEVEL.MINIMAL))
    ).toEqual([PYBRICKS_COMMAND.WRITE_TELEMETRY, 0, 1])
  })
})
