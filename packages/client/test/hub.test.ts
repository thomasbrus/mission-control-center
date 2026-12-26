import { readdirSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import {
  ACK_STATUS,
  DEVICE_TYPE,
  HubCommandCancelledError,
  PYBRICKS_COMMAND,
  PYBRICKS_EVENT,
  PYBRICKS_STATUS_FLAG,
  connectHub,
  createSimulatedTransport,
  encodeTelemetryPacket,
  type FlashProgress,
  type HubSnapshot,
} from "../src"

describe("connectHub end-to-end", () => {
  it("connects via fast path when hub runtime hash matches", async () => {
    const progressEvents: FlashProgress[] = []
    const transport = createSimulatedTransport({
      requireFlash: false,
      writeLatencyMs: 0,
    })

    const hub = await connectHub({
      transport,
      fastStart: true,
      onFlashProgress: (p) => progressEvents.push(p),
    })

    expect(hub.snapshot.connectionState).toBe("connected")
    expect(hub.snapshot.flashedOnConnect).toBe(false)
    expect(progressEvents.map((p) => p.phase)).toEqual(["checking", "ready"])
    expect(
      transport.writes.some(
        (w) =>
          w[0] === PYBRICKS_COMMAND.WRITE_TELEMETRY && w[1] === 0 && w[2] === 1
      )
    ).toBe(true)

    const motorA = hub.motor("A")
    expect(motorA.port).toBe("A")
    expect(() => hub.motor("B")).toThrow(/No Motor detected on port B/)

    // Flexible delivery on light & motor
    hub.light.on({ h: 200, s: 100, v: 100 })
    await hub.light.on({ h: 120, s: 100, v: 100 }, { delivery: "queued" })
    expect(hub.snapshot.light).toEqual({ on: true, h: 120, s: 100, v: 100 })

    // Strict queued RPC runAngle resolves on DONE
    const ack = await motorA.runAngle(900, 90)
    expect(ack.status).toBe(1) // DONE

    // Reset angle
    await motorA.resetAngle(0)
    await new Promise((r) => setTimeout(r, 80))
    expect(motorA.angle).toBe(0)

    await hub.disconnect()
    expect(hub.snapshot.connectionState).toBe("disconnected")
  })

  it("auto-flashes runtime when hash mismatches and emits upload progress", async () => {
    const progressEvents: FlashProgress[] = []
    const transport = createSimulatedTransport({
      requireFlash: true,
      writeLatencyMs: 0,
      maxWriteSize: 256,
    })

    const hub = await connectHub({
      transport,
      helloTimeoutMs: 200,
      onFlashProgress: (p) => progressEvents.push(p),
    })

    expect(hub.snapshot.flashedOnConnect).toBe(true)
    expect(progressEvents.some((p) => p.phase === "stopping")).toBe(true)
    expect(progressEvents.some((p) => p.phase === "uploading")).toBe(true)
    expect(progressEvents.at(-1)?.phase).toBe("ready")
    expect(progressEvents.at(-1)?.percent).toBe(100)

    await hub.disconnect()
  })

  it("preempts an in-progress runAngle when stop() is issued on the same port", async () => {
    const transport = createSimulatedTransport({
      requireFlash: false,
      writeLatencyMs: 0,
    })
    const hub = await connectHub({ transport })
    const motorA = hub.motor("A")

    const movePromise = motorA.runAngle(200, 3600)
    await new Promise((r) => setTimeout(r, 30))
    await motorA.stop("brake")

    await expect(movePromise).rejects.toBeInstanceOf(HubCommandCancelledError)
    await hub.disconnect()
  })

  it("updates motor state and hot-plugged ports from native Pybricks v4.1 WRITE_TELEMETRY", async () => {
    const transport = createSimulatedTransport({
      requireFlash: false,
      writeLatencyMs: 0,
      devices: [
        DEVICE_TYPE.MOTOR,
        DEVICE_TYPE.COLOR_DISTANCE_SENSOR,
        DEVICE_TYPE.NONE,
        DEVICE_TYPE.COLOR_SENSOR,
        DEVICE_TYPE.ULTRASONIC_SENSOR,
        DEVICE_TYPE.FORCE_SENSOR,
      ],
    })
    const hub = await connectHub({ transport })

    // Emit native telemetry for Port C (location=2, previously empty): SPIKE Medium Motor (id=48)
    const msg = new Uint8Array(1 + 2 + 6 + 7)
    const view = new DataView(msg.buffer)
    view.setUint8(0, 0x03) // PYBRICKS_EVENT.WRITE_TELEMETRY
    view.setUint16(1, 6 + 7, true)
    view.setUint8(3, 1) // LEGO
    view.setUint16(4, 48, true) // SPIKE Medium Motor
    view.setUint16(6, 2, true) // Port C
    view.setUint8(8, 0) // mode 0
    view.setInt32(9, 4321, true) // angle
    view.setInt16(13, -250, true) // speed
    view.setUint8(15, 0x01) // done=true, stalled=false

    transport.emitNotification(msg)

    expect(hub.snapshot.nativeTelemetryActive).toBe(true)
    expect(hub.snapshot.nativePorts.C?.deviceName).toBe("SPIKE Medium Motor")
    expect(hub.snapshot.motors.C?.angle).toBe(4321)
    expect(hub.snapshot.motors.C?.speed).toBe(-250)
    expect(hub.snapshot.motors.C?.busy).toBe(false)
    expect(hub.motor("C").port).toBe("C")

    // Unplugging Port C via native telemetry clears motor state and handle
    const unplugMsg = new Uint8Array(1 + 2 + 6)
    const unplugView = new DataView(unplugMsg.buffer)
    unplugView.setUint8(0, 0x03) // PYBRICKS_EVENT.WRITE_TELEMETRY
    unplugView.setUint16(1, 6, true)
    unplugView.setUint8(3, 1) // LEGO
    unplugView.setUint16(4, 0, true) // NONE
    unplugView.setUint16(6, 2, true) // Port C
    unplugView.setUint8(8, 0)
    transport.emitNotification(unplugMsg)

    expect(hub.snapshot.ports.C).toBe(DEVICE_TYPE.NONE)
    expect(hub.snapshot.motors.C).toBeUndefined()
    expect(() => hub.motor("C")).toThrow(/No Motor detected on port C/)

    await hub.disconnect()
  })

  it("handles runtime PORT_STATE hot-plug, swap, and unplug on an initially empty hub", async () => {
    const transport = createSimulatedTransport({
      requireFlash: false,
      writeLatencyMs: 0,
      devices: [
        DEVICE_TYPE.NONE,
        DEVICE_TYPE.NONE,
        DEVICE_TYPE.NONE,
        DEVICE_TYPE.NONE,
      ],
    })
    const hub = await connectHub({ transport })

    expect(hub.snapshot.motors.A).toBeUndefined()
    expect(() => hub.motor("A")).toThrow(/No Motor detected on port A/)

    const emitAppPacket = (payload: Uint8Array) => {
      const frame = new Uint8Array(1 + payload.length)
      frame[0] = PYBRICKS_EVENT.WRITE_APP_DATA
      frame.set(payload, 1)
      transport.emitNotification(frame)
    }

    // Plug in a motor on Port A
    emitAppPacket(
      encodeTelemetryPacket({
        type: "port_state",
        port: 0,
        deviceType: DEVICE_TYPE.MOTOR,
      })
    )
    expect(hub.snapshot.ports.A).toBe(DEVICE_TYPE.MOTOR)
    expect(hub.snapshot.motors.A).toBeDefined()
    expect(hub.motor("A").port).toBe("A")

    // Swap Port A to a Color Sensor
    emitAppPacket(
      encodeTelemetryPacket({
        type: "port_state",
        port: 0,
        deviceType: DEVICE_TYPE.COLOR_SENSOR,
      })
    )
    expect(hub.snapshot.ports.A).toBe(DEVICE_TYPE.COLOR_SENSOR)
    expect(hub.snapshot.motors.A).toBeUndefined()
    expect(hub.snapshot.colorSensors.A).toBeDefined()
    expect(() => hub.motor("A")).toThrow(/No Motor detected on port A/)

    // Unplug Port A
    emitAppPacket(
      encodeTelemetryPacket({
        type: "port_state",
        port: 0,
        deviceType: DEVICE_TYPE.NONE,
      })
    )
    expect(hub.snapshot.ports.A).toBe(DEVICE_TYPE.NONE)
    expect(hub.snapshot.colorSensors.A).toBeUndefined()

    await hub.disconnect()
  })

  it("transitions to disconnected and rejects pending RPCs when the hub disconnects unexpectedly", async () => {
    const transport = createSimulatedTransport({
      requireFlash: false,
      writeLatencyMs: 0,
    })
    const hub = await connectHub({ transport })
    const motorA = hub.motor("A")

    const states: HubSnapshot["connectionState"][] = []
    const unsub = hub.subscribe((s) => states.push(s.connectionState))

    const movePromise = motorA.runAngle(200, 3600)
    await new Promise((r) => setTimeout(r, 20))

    transport.simulateDisconnect()

    await expect(movePromise).rejects.toThrow(/disconnected/i)
    expect(hub.snapshot.connectionState).toBe("disconnected")
    expect(states.at(-1)).toBe("disconnected")

    unsub()
  })

  it("transitions to disconnected when the hub reports PYBRICKS_STATUS_FLAG.SHUTDOWN", async () => {
    const transport = createSimulatedTransport({
      requireFlash: false,
      writeLatencyMs: 0,
    })
    const hub = await connectHub({ transport })

    const statusPacket = new Uint8Array(5)
    const view = new DataView(statusPacket.buffer)
    view.setUint8(0, PYBRICKS_EVENT.STATUS_REPORT)
    view.setUint32(1, PYBRICKS_STATUS_FLAG.SHUTDOWN, true)

    transport.emitNotification(statusPacket)

    expect(hub.snapshot.connectionState).toBe("disconnected")
    expect(transport.connected).toBe(false)
  })

  it("stops the user program on disconnect so the hub returns to idle and can reconnect", async () => {
    const transport = createSimulatedTransport({
      requireFlash: false,
      writeLatencyMs: 0,
    })
    const hub = await connectHub({ transport })
    expect(hub.snapshot.programRunning).toBe(true)

    await hub.disconnect()
    expect(hub.snapshot.connectionState).toBe("disconnected")
    expect(hub.snapshot.programRunning).toBe(false)
    expect(
      transport.writes.some((w) => w[0] === PYBRICKS_COMMAND.STOP_USER_PROGRAM)
    ).toBe(true)

    // Reconnecting on the same hub works cleanly without needing to re-flash when fastStart is enabled
    const hub2 = await connectHub({ transport, fastStart: true })
    expect(hub2.snapshot.connectionState).toBe("connected")
    expect(hub2.snapshot.programRunning).toBe(true)
    expect(hub2.snapshot.flashedOnConnect).toBe(false)
    await hub2.disconnect()
  })

  it("supports stopProgram and startProgram over an existing BLE connection", async () => {
    const transport = createSimulatedTransport({
      requireFlash: false,
      writeLatencyMs: 0,
    })
    const hub = await connectHub({ transport })
    expect(hub.snapshot.programRunning).toBe(true)

    await hub.stopProgram()
    expect(hub.snapshot.connectionState).toBe("connected")
    expect(hub.snapshot.programRunning).toBe(false)
    expect(transport.connected).toBe(true)

    await hub.startProgram()
    expect(hub.snapshot.connectionState).toBe("connected")
    expect(hub.snapshot.programRunning).toBe(true)

    const ack = await hub.motor("A").runAngle(900, 90)
    expect(ack.status).toBe(1) // DONE

    await hub.disconnect()
  })

  it("detects when the user program is stopped physically on the hub", async () => {
    const transport = createSimulatedTransport({
      requireFlash: false,
      writeLatencyMs: 0,
    })
    const hub = await connectHub({ transport })
    const movePromise = hub.motor("A").runAngle(200, 3600)
    await new Promise((r) => setTimeout(r, 20))

    // Simulate hub button press stopping the program while BLE stays connected
    const statusPacket = new Uint8Array(5)
    const view = new DataView(statusPacket.buffer)
    view.setUint8(0, PYBRICKS_EVENT.STATUS_REPORT)
    view.setUint32(1, 0, true)
    transport.emitNotification(statusPacket)

    await expect(movePromise).rejects.toThrow(/stopped/i)
    expect(hub.snapshot.connectionState).toBe("connected")
    expect(hub.snapshot.programRunning).toBe(false)

    await hub.disconnect()
  })

  it("applies configured lifecycleTiming delays across connect, flash, and boot phases", async () => {
    const transport = createSimulatedTransport({
      requireFlash: true,
      writeLatencyMs: 0,
      lifecycleTiming: {
        connectMs: 40,
        checkMs: 30,
        stopMs: 25,
        metaWriteMs: 20,
        uploadChunkMs: 2,
        startMs: 50,
      },
    })

    const phaseTimestamps = new Map<string, number>()
    const startedAt = Date.now()

    const hub = await connectHub({
      transport,
      fastStart: true,
      watchdogTimeoutMs: 1000,
      onFlashProgress: (progress) => {
        if (!phaseTimestamps.has(progress.phase)) {
          phaseTimestamps.set(progress.phase, Date.now() - startedAt)
        }
      },
    })

    expect(hub.snapshot.flashedOnConnect).toBe(true)
    expect([...phaseTimestamps.keys()]).toEqual([
      "checking",
      "stopping",
      "uploading",
      "starting",
      "ready",
    ])
    expect(phaseTimestamps.get("checking")!).toBeGreaterThanOrEqual(30)
    expect(
      phaseTimestamps.get("ready")! - phaseTimestamps.get("starting")!
    ).toBeGreaterThanOrEqual(40)

    // Subsequent stop + start should use the fast path without re-flashing
    await hub.stopProgram()
    const restartPhases: string[] = []
    await hub.startProgram({
      onFlashProgress: (progress) => restartPhases.push(progress.phase),
    })
    expect(restartPhases).toEqual(["checking", "ready"])

    await hub.disconnect()
  })

  it("supports motor trackTarget, runTarget, and runUntilStalled on simulated hub", async () => {
    const transport = createSimulatedTransport({
      requireFlash: false,
      writeLatencyMs: 1,
    })
    const hub = await connectHub({ transport, watchdogTimeoutMs: 1000 })
    const motor = hub.motor("A")

    const targetAck = await motor.runTarget(900, 60, "hold")
    expect(targetAck.status).toBe(ACK_STATUS.DONE)
    expect(Math.abs(motor.angle - 60)).toBeLessThanOrEqual(5)

    const trackAck = await motor.trackTarget(-30, { delivery: "queued" })
    expect(trackAck.status).toBe(ACK_STATUS.ACK)
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(Math.abs(motor.angle - -30)).toBeLessThanOrEqual(5)

    const stallAck = await motor.runUntilStalled(600, "coast", 25)
    expect(stallAck.status).toBe(ACK_STATUS.DONE)
    expect(motor.angle).toBeGreaterThanOrEqual(80)
    // Duty limit of 25% caps simulated stall load below 350 mNm max torque (~88 mNm)
    expect(motor.load).toBeLessThanOrEqual(95)

    await hub.disconnect()
  })
})

describe("packages/client architecture boundaries", () => {
  const srcRoot = resolve(__dirname, "../src")

  function readLayerFiles(layer: string): string[] {
    const dir = resolve(srcRoot, layer)
    return readdirSync(dir)
      .filter((f) => f.endsWith(".ts"))
      .map((f) => readFileSync(resolve(dir, f), "utf8"))
  }

  it("enforces one-way layer imports: transport -> ble -> protocol -> devices -> persistence", () => {
    for (const content of readLayerFiles("transport")) {
      expect(content).not.toMatch(
        /from\s+["']\.\.\/(ble|protocol|devices|persistence)/
      )
      expect(content).not.toMatch(/from\s+["']react/)
    }
    for (const content of readLayerFiles("ble")) {
      expect(content).not.toMatch(
        /from\s+["']\.\.\/(protocol|devices|persistence)/
      )
      expect(content).not.toMatch(/from\s+["']react/)
    }
    for (const content of readLayerFiles("protocol")) {
      expect(content).not.toMatch(/from\s+["']\.\.\/(devices|persistence)/)
      expect(content).not.toMatch(/from\s+["']react/)
    }
    for (const content of readLayerFiles("devices")) {
      expect(content).not.toMatch(/from\s+["']\.\.\/persistence/)
      expect(content).not.toMatch(/from\s+["']react/)
    }
    for (const content of readLayerFiles("persistence")) {
      expect(content).not.toMatch(/from\s+["']react/)
    }
  })

  it("streams simulated Force Sensor telemetry on Port F and tracks peak force", async () => {
    let appliedForce = 6.4
    const transport = createSimulatedTransport({
      requireFlash: false,
      writeLatencyMs: 1,
      forceSource: () => appliedForce,
    })

    const hub = await connectHub({ transport, watchdogTimeoutMs: 1000 })

    await new Promise((r) => setTimeout(r, 220))

    const sensor = hub.snapshot.forceSensors.F
    expect(sensor).toBeDefined()
    expect(sensor?.deviceName).toBe("Force Sensor")
    expect(sensor?.pressed).toBe(true)
    expect(sensor?.forceN).toBeGreaterThan(3)
    expect(sensor?.peakForceN).toBeGreaterThanOrEqual(sensor?.forceN ?? 0)

    appliedForce = 0
    await new Promise((r) => setTimeout(r, 300))
    const afterRelease = hub.snapshot.forceSensors.F
    expect(afterRelease?.forceN).toBeLessThan(1)
    expect(afterRelease?.peakForceN).toBeGreaterThan(3)

    hub.resetForcePeak("F")
    expect(hub.snapshot.forceSensors.F?.peakForceN).toBe(
      hub.snapshot.forceSensors.F?.forceN
    )

    await hub.disconnect()
  })

  it("streams Color, Ultrasonic, and Color and Distance Sensor telemetry over the runtime protocol", async () => {
    const transport = createSimulatedTransport({
      requireFlash: false,
      writeLatencyMs: 1,
      ultrasonicSource: () => 285,
    })

    const hub = await connectHub({ transport, watchdogTimeoutMs: 1000 })

    await new Promise((r) => setTimeout(r, 220))

    expect(hub.snapshot.colorSensors.D?.deviceName).toBe("Color Sensor")
    expect(hub.snapshot.colorSensors.D?.colorName).not.toBe("None")

    expect(hub.snapshot.ultrasonicSensors.E?.deviceName).toBe(
      "Ultrasonic Sensor"
    )
    expect(hub.snapshot.ultrasonicSensors.E?.distanceMm).toBe(285)
    expect(hub.snapshot.ultrasonicSensors.E?.minDistanceMm).toBe(285)

    expect(hub.snapshot.colorDistanceSensors.B?.deviceName).toBe(
      "Color and Distance Sensor"
    )
    expect(
      hub.snapshot.colorDistanceSensors.B?.distancePct
    ).toBeGreaterThanOrEqual(0)

    await hub.disconnect()
  })
})
