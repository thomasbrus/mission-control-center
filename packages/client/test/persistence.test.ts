import { describe, expect, it } from "vitest"
import {
  DEVICE_TYPE,
  LEGO_DEVICE_TYPE_ID,
  angleDiff,
  attachAnglePersistence,
  connectHub,
  createLocalStorageAngleStore,
  createMemoryAngleStore,
  createSimulatedTransport,
  evaluateAngleRestore,
  isAbsoluteEncoderMotorDeviceId,
  wrap180,
  type StoredHubAngles,
} from "../src"

describe("angle wrapping helpers", () => {
  it("wraps angles into Pybricks [-180, 179] range", () => {
    expect(wrap180(0)).toBe(0)
    expect(wrap180(179)).toBe(179)
    expect(wrap180(180)).toBe(-180)
    expect(wrap180(-180)).toBe(-180)
    expect(wrap180(-181)).toBe(179)
    expect(wrap180(360)).toBe(0)
    expect(wrap180(-360)).toBe(0)
    expect(wrap180(573)).toBe(-147)
    expect(Object.is(wrap180(-0.1), 0)).toBe(true)
  })

  it("computes shortest signed angle difference across the ±180° seam", () => {
    expect(angleDiff(179, -179)).toBe(-2)
    expect(angleDiff(-179, 179)).toBe(2)
    expect(angleDiff(10, 12)).toBe(-2)
    expect(angleDiff(15, 10)).toBe(5)
  })

  it("identifies absolute-encoder motors vs relative-only motors", () => {
    expect(
      isAbsoluteEncoderMotorDeviceId(LEGO_DEVICE_TYPE_ID.TECHNIC_L_MOTOR)
    ).toBe(true)
    expect(
      isAbsoluteEncoderMotorDeviceId(LEGO_DEVICE_TYPE_ID.SPIKE_M_MOTOR)
    ).toBe(true)
    expect(
      isAbsoluteEncoderMotorDeviceId(LEGO_DEVICE_TYPE_ID.INTERACTIVE_MOTOR)
    ).toBe(false)
    expect(
      isAbsoluteEncoderMotorDeviceId(LEGO_DEVICE_TYPE_ID.MOVE_HUB_MOTOR)
    ).toBe(false)
  })
})

describe("AngleStore implementations", () => {
  it("persists, validates, and clears records in localStorage adapter", () => {
    const backing = new Map<string, string>()
    const fakeStorage = {
      getItem: (k: string) => backing.get(k) ?? null,
      setItem: (k: string, v: string) => {
        backing.set(k, v)
      },
      removeItem: (k: string) => {
        backing.delete(k)
      },
    }

    const store = createLocalStorageAngleStore({
      keyPrefix: "test-angles:",
      storage: fakeStorage,
    })

    const record: StoredHubAngles = {
      version: 1,
      updatedAt: 1000,
      motors: {
        A: {
          angle: 1440,
          expectedRawAngle: 73,
          deviceId: LEGO_DEVICE_TYPE_ID.TECHNIC_L_MOTOR,
        },
      },
    }

    store.save("hub-1", record)
    expect(backing.has("test-angles:hub-1")).toBe(true)
    expect(store.load("hub-1")).toEqual(record)

    // Corrupt JSON returns null gracefully
    backing.set("test-angles:hub-bad", "{not-json")
    expect(store.load("hub-bad")).toBeNull()

    // Invalid schema returns null gracefully
    backing.set(
      "test-angles:hub-v2",
      JSON.stringify({ version: 2, motors: {} })
    )
    expect(store.load("hub-v2")).toBeNull()

    store.clear("hub-1")
    expect(store.load("hub-1")).toBeNull()
  })
})

describe("evaluateAngleRestore", () => {
  it("restores all 6 motors when every motor matches within ±5° and absorbs drift", () => {
    const saved: StoredHubAngles = {
      version: 1,
      updatedAt: 1,
      motors: {
        A: { angle: 1440, expectedRawAngle: 73 },
        B: { angle: -820, expectedRawAngle: 179 },
        C: { angle: 500, expectedRawAngle: -179 },
        D: { angle: 2100, expectedRawAngle: 0 },
        E: { angle: -360, expectedRawAngle: -90 },
        F: { angle: 90, expectedRawAngle: 45 },
      },
    }

    const result = evaluateAngleRestore(
      saved,
      {
        A: { bootRawAngle: 70 }, // -3° drift
        B: { bootRawAngle: -179 }, // +2° across ±180 seam
        C: { bootRawAngle: 179 }, // -2° across ±180 seam
        D: { bootRawAngle: 5 }, // +5° boundary
        E: { bootRawAngle: -95 }, // -5° boundary
        F: { bootRawAngle: 45 }, // 0° drift
      },
      { toleranceDeg: 5, policy: "all-motors" }
    )

    expect(result.status).toBe("restored")
    expect(result.restoredPorts).toEqual(["A", "B", "C", "D", "E", "F"])
    expect(result.details.find((d) => d.port === "A")?.restoredAngle).toBe(1437)
    expect(result.details.find((d) => d.port === "B")?.restoredAngle).toBe(-818)
    expect(result.details.find((d) => d.port === "C")?.restoredAngle).toBe(498)
    expect(result.details.find((d) => d.port === "D")?.restoredAngle).toBe(2105)
    expect(result.details.find((d) => d.port === "E")?.restoredAngle).toBe(-365)
    expect(result.details.find((d) => d.port === "F")?.restoredAngle).toBe(90)
  })

  it("rejects all motors under all-motors policy when any single motor exceeds tolerance", () => {
    const saved: StoredHubAngles = {
      version: 1,
      updatedAt: 1,
      motors: {
        A: { angle: 500, expectedRawAngle: 10 },
        B: { angle: 900, expectedRawAngle: 20 },
      },
    }

    const result = evaluateAngleRestore(
      saved,
      {
        A: { bootRawAngle: 11 }, // within ±5°
        B: { bootRawAngle: 26 }, // +6° mismatch
      },
      { toleranceDeg: 5, policy: "all-motors" }
    )

    expect(result.status).toBe("mismatch")
    expect(result.restoredPorts).toEqual([])
    expect(result.details.find((d) => d.port === "A")?.status).toBe(
      "skipped-by-policy"
    )
    expect(result.details.find((d) => d.port === "B")?.status).toBe("mismatch")
    expect(result.details.find((d) => d.port === "B")?.driftDeg).toBe(6)
  })

  it("restores matching ports under per-motor policy even if another port mismatches", () => {
    const saved: StoredHubAngles = {
      version: 1,
      updatedAt: 1,
      motors: {
        A: { angle: 500, expectedRawAngle: 10 },
        B: { angle: 900, expectedRawAngle: 20 },
      },
    }

    const result = evaluateAngleRestore(
      saved,
      {
        A: { bootRawAngle: 12 },
        B: { bootRawAngle: 45 },
      },
      { toleranceDeg: 5, policy: "per-motor" }
    )

    expect(result.status).toBe("partial")
    expect(result.restoredPorts).toEqual(["A"])
    expect(result.details.find((d) => d.port === "A")?.restoredAngle).toBe(502)
    expect(result.details.find((d) => d.port === "B")?.status).toBe("mismatch")
  })

  it("rejects under all-motors when a previously saved motor is missing", () => {
    const saved: StoredHubAngles = {
      version: 1,
      updatedAt: 1,
      motors: {
        A: { angle: 500, expectedRawAngle: 10 },
        B: { angle: 900, expectedRawAngle: 20 },
      },
    }

    const result = evaluateAngleRestore(
      saved,
      { A: { bootRawAngle: 10 } },
      { toleranceDeg: 5, policy: "all-motors" }
    )

    expect(result.status).toBe("port-mismatch")
    expect(result.restoredPorts).toEqual([])
    expect(result.details.find((d) => d.port === "B")?.status).toBe(
      "missing-motor"
    )
  })

  it("excludes relative-only motors without absolute encoders and flags device mismatches", () => {
    const saved: StoredHubAngles = {
      version: 1,
      updatedAt: 1,
      motors: {
        A: {
          angle: 720,
          expectedRawAngle: 30,
          deviceId: LEGO_DEVICE_TYPE_ID.TECHNIC_L_MOTOR,
        },
      },
    }

    const withBoost = evaluateAngleRestore(saved, {
      A: {
        bootRawAngle: 30,
        deviceId: LEGO_DEVICE_TYPE_ID.TECHNIC_L_MOTOR,
      },
      B: {
        bootRawAngle: 0,
        deviceId: LEGO_DEVICE_TYPE_ID.INTERACTIVE_MOTOR,
      },
    })

    expect(withBoost.status).toBe("restored")
    expect(withBoost.restoredPorts).toEqual(["A"])
    expect(withBoost.details.find((d) => d.port === "B")?.status).toBe(
      "no-absolute-encoder"
    )

    const swappedModel = evaluateAngleRestore(saved, {
      A: {
        bootRawAngle: 30,
        deviceId: LEGO_DEVICE_TYPE_ID.SPIKE_M_MOTOR,
      },
    })

    expect(swappedModel.status).toBe("port-mismatch")
    expect(swappedModel.details.find((d) => d.port === "A")?.status).toBe(
      "device-mismatch"
    )
  })
})

describe("attachAnglePersistence end-to-end", () => {
  it("persists multi-turn angles across disconnect/reboot with drift absorption and no cumulative drift", async () => {
    const store = createMemoryAngleStore()
    const sixMotors = [
      DEVICE_TYPE.MOTOR,
      DEVICE_TYPE.MOTOR,
      DEVICE_TYPE.MOTOR,
      DEVICE_TYPE.MOTOR,
      DEVICE_TYPE.MOTOR,
      DEVICE_TYPE.MOTOR,
    ]
    const initialPhysical = [73, -120, 179, -178, 15, -40]

    // Session 1: boot at arbitrary physical angles, zero motor A, drive +500°
    const t1 = createSimulatedTransport({
      deviceId: "arm-hub-1",
      requireFlash: false,
      writeLatencyMs: 0,
      devices: sixMotors,
      initialMotorAngles: initialPhysical,
    })
    const hub1 = await connectHub({ transport: t1 })
    expect(hub1.id).toBe("arm-hub-1")

    const p1 = attachAnglePersistence(hub1, {
      store,
      toleranceDeg: 5,
      saveIntervalMs: 10,
    })
    const res1 = await p1.ready
    expect(res1.status).toBe("no-saved-state")
    expect(hub1.motor("A").angle).toBe(73)

    // Calibrate port A to 0° at physical angle 73°, then move +500° (physical 573° -> -147°)
    await hub1.motor("A").resetAngle(0)
    await hub1.motor("A").runTarget(2000, 500, "hold")
    await p1.saveNow()

    const savedAfterSession1 = await store.load("arm-hub-1")
    expect(savedAfterSession1?.motors.A?.angle).toBe(500)
    expect(savedAfterSession1?.motors.A?.expectedRawAngle).toBe(-147)

    p1.dispose()
    await hub1.disconnect()

    // Session 2: simulated reboot where motor A settled by -3° (-147° -> -150°)
    // and motor C settled +2° across the ±180° seam (179° -> -179°)
    const t2 = createSimulatedTransport({
      deviceId: "arm-hub-1",
      requireFlash: false,
      writeLatencyMs: 0,
      devices: sixMotors,
      initialMotorAngles: [-150, -120, -179, -178, 15, -40],
    })
    const hub2 = await connectHub({ transport: t2 })
    const p2 = attachAnglePersistence(hub2, {
      store,
      toleranceDeg: 5,
      saveIntervalMs: 10,
    })
    const res2 = await p2.ready

    expect(res2.status).toBe("restored")
    expect(res2.restoredPorts).toEqual(["A", "B", "C", "D", "E", "F"])
    expect(hub2.motor("A").angle).toBe(497)
    // rawOffset must remain anchored to original physical zero (73°), not accumulate drift
    expect(hub2.snapshot.motors.A?.rawOffset).toBe(73)

    // Returning motor A to 0° brings physical angle back to 73°
    await hub2.motor("A").runTarget(2000, 0, "hold")
    await p2.saveNow()
    const savedAfterReturn = await store.load("arm-hub-1")
    expect(savedAfterReturn?.motors.A?.angle).toBe(0)
    expect(savedAfterReturn?.motors.A?.expectedRawAngle).toBe(73)

    p2.dispose()
    await hub2.disconnect()
  })

  it("refuses to restore when a motor moved beyond tolerance and preserves previous saved state until user moves", async () => {
    const store = createMemoryAngleStore()
    const twoMotors = [DEVICE_TYPE.MOTOR, DEVICE_TYPE.MOTOR]

    const t1 = createSimulatedTransport({
      deviceId: "arm-hub-2",
      requireFlash: false,
      writeLatencyMs: 0,
      devices: twoMotors,
      initialMotorAngles: [20, -50],
    })
    const hub1 = await connectHub({ transport: t1 })
    const p1 = attachAnglePersistence(hub1, { store, toleranceDeg: 5 })
    await p1.ready
    await hub1.motor("A").resetAngle(0)
    await hub1.motor("A").runTarget(2000, 720, "hold")
    await p1.saveNow()
    p1.dispose()
    await hub1.disconnect()

    // Session 2: motor B was manually turned by +15° while hub was off
    const t2 = createSimulatedTransport({
      deviceId: "arm-hub-2",
      requireFlash: false,
      writeLatencyMs: 0,
      devices: twoMotors,
      initialMotorAngles: [20, -35],
    })
    const hub2 = await connectHub({ transport: t2 })
    const p2 = attachAnglePersistence(hub2, {
      store,
      toleranceDeg: 5,
      saveIntervalMs: 10,
    })
    const res2 = await p2.ready

    expect(res2.status).toBe("mismatch")
    expect(res2.restoredPorts).toEqual([])
    // Motor A was NOT restored to 720° because all-motors check failed on B
    expect(hub2.motor("A").angle).toBe(20)

    // Wait a couple of telemetry ticks without moving -> saved snapshot must NOT be clobbered
    await new Promise((r) => setTimeout(r, 120))
    const preserved = await store.load("arm-hub-2")
    expect(preserved?.motors.A?.angle).toBe(720)

    p2.dispose()
    await hub2.disconnect()
  })

  it("re-restores multi-turn angles across stopProgram() -> startProgram()", async () => {
    const store = createMemoryAngleStore()
    const transport = createSimulatedTransport({
      deviceId: "arm-hub-3",
      requireFlash: false,
      writeLatencyMs: 0,
      devices: [DEVICE_TYPE.MOTOR],
      initialMotorAngles: [40],
    })
    const hub = await connectHub({ transport })
    const events: string[] = []
    const persistence = attachAnglePersistence(hub, {
      store,
      toleranceDeg: 5,
      saveIntervalMs: 10,
      onRestore: (r) => events.push(r.status),
    })

    await persistence.ready
    await hub.motor("A").resetAngle(0)
    await hub.motor("A").runTarget(2000, 600, "hold")
    await persistence.saveNow()

    await hub.stopProgram()
    await hub.startProgram()

    const restartResult = await persistence.ready
    expect(restartResult.status).toBe("restored")
    expect(hub.motor("A").angle).toBe(600)
    expect(events).toEqual(["no-saved-state", "restored"])

    persistence.dispose()
    await hub.disconnect()
  })

  it("ignores relative-only BOOST motors while restoring Technic motors on the same hub", async () => {
    const store = createMemoryAngleStore()
    const devices = [DEVICE_TYPE.MOTOR, DEVICE_TYPE.MOTOR]
    const motorDeviceIds = [
      LEGO_DEVICE_TYPE_ID.TECHNIC_L_MOTOR,
      LEGO_DEVICE_TYPE_ID.INTERACTIVE_MOTOR,
    ]

    const t1 = createSimulatedTransport({
      deviceId: "mixed-hub",
      requireFlash: false,
      writeLatencyMs: 0,
      devices,
      motorDeviceIds,
      initialMotorAngles: [30, 0],
    })
    const hub1 = await connectHub({ transport: t1 })
    const p1 = attachAnglePersistence(hub1, { store, toleranceDeg: 5 })
    await p1.ready
    await hub1.motor("A").resetAngle(0)
    await hub1.motor("A").runTarget(2000, 450, "hold")
    await p1.saveNow()
    p1.dispose()
    await hub1.disconnect()

    const t2 = createSimulatedTransport({
      deviceId: "mixed-hub",
      requireFlash: false,
      writeLatencyMs: 0,
      devices,
      motorDeviceIds,
      initialMotorAngles: [120, 0], // 30 + 450 = 480 -> wrap180(480) = 120
    })
    const hub2 = await connectHub({ transport: t2 })
    const p2 = attachAnglePersistence(hub2, { store, toleranceDeg: 5 })
    const res2 = await p2.ready

    expect(res2.status).toBe("restored")
    expect(res2.restoredPorts).toEqual(["A"])
    expect(res2.details.find((d) => d.port === "B")?.status).toBe(
      "no-absolute-encoder"
    )
    expect(hub2.motor("A").angle).toBe(450)

    p2.dispose()
    await hub2.disconnect()
  })

  it("throws when neither options.hubId nor hub.id is available", async () => {
    const transport = createSimulatedTransport({
      requireFlash: false,
      writeLatencyMs: 0,
    })
    const hub = await connectHub({ transport })

    expect(() => attachAnglePersistence(hub)).toThrow(/hubId/)

    await hub.disconnect()
  })
})
