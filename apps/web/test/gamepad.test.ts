import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import {
  connectHub,
  createSimulatedTransport,
  DEVICE_TYPE,
} from "@workspace/client"

import {
  GamepadDriveEngine,
  applyDeadzoneAndCurve,
  captureBaseline,
  createStepperRuntimeState,
  createToggleRuntimeState,
  detectCapturedInput,
  evaluateDifferentialBinding,
  evaluateServoBinding,
  evaluateSpeedBinding,
  evaluateStepperBinding,
  evaluateToggleBinding,
  resolveMotorSpeedDegPerSec,
  type GamepadSnapshot,
} from "../src/lib/gamepad/engine"
import {
  createDefaultBinding,
  createMotorTarget,
  exportProfileBundle,
  parseProfileBundle,
} from "../src/lib/gamepad/db"
import {
  GamepadVisualizer,
  formatGamepadName,
} from "../src/components/gamepad-visualizer"
import type { HubEntry } from "../src/lib/hub-registry"

function makeGamepad(
  axes: number[] = [0, 0, 0, 0],
  buttonValues: number[] = Array(16).fill(0)
): GamepadSnapshot {
  return {
    index: 0,
    id: "Test Controller",
    mapping: "standard",
    axes,
    buttons: buttonValues.map((value) => ({
      pressed: value > 0.5,
      value,
    })),
  }
}

describe("gamepad math and evaluators", () => {
  it("applies deadzone and linear/exponential curves", () => {
    expect(applyDeadzoneAndCurve(0.05, 0.1, "linear")).toBe(0)
    expect(applyDeadzoneAndCurve(0.55, 0.1, "linear")).toBeCloseTo(0.5, 4)
    expect(applyDeadzoneAndCurve(0.55, 0.1, "exponential")).toBeCloseTo(0.25, 4)
    expect(applyDeadzoneAndCurve(-1, 0.1, "exponential")).toBe(-1)
  })

  it("evaluates dual-trigger speed binding", () => {
    const binding = createDefaultBinding("p1", "speed", 0)
    if (binding.type !== "speed") throw new Error("expected speed")
    expect(binding.maxSpeed).toBe(100)

    const buttons = Array(16).fill(0)
    buttons[7] = 1 // RT full
    expect(evaluateSpeedBinding(binding, makeGamepad([0, 0, 0, 0], buttons)).output).toBe(100)

    buttons[7] = 0
    buttons[6] = 0.55 // LT partial
    expect(evaluateSpeedBinding(binding, makeGamepad([0, 0, 0, 0], buttons)).output).toBe(-50)
  })

  it("resolves percentage speed against per-motor speed limits", () => {
    expect(resolveMotorSpeedDegPerSec(100, 1500)).toBe(1500)
    expect(resolveMotorSpeedDegPerSec(50, 660)).toBe(330)
    expect(resolveMotorSpeedDegPerSec(-100, 1200)).toBe(-1200)
    expect(resolveMotorSpeedDegPerSec(100, null)).toBe(1000)
    expect(resolveMotorSpeedDegPerSec(100, undefined)).toBe(1000)
  })

  it("evaluates servo steering angle", () => {
    const binding = createDefaultBinding("p1", "servo", 0)
    if (binding.type !== "servo") throw new Error("expected servo")

    const gp = makeGamepad([1, 0, 0, 0])
    expect(evaluateServoBinding(binding, gp).targetAngle).toBe(60)
  })

  it("evaluates arcade and tank differential mixing", () => {
    const binding = createDefaultBinding("p1", "differential", 0)
    if (binding.type !== "differential") throw new Error("expected differential")

    // Arcade: push left stick up (Y = -1, inverted -> +1) and right (X = 0.5)
    const arcade = evaluateDifferentialBinding(
      binding,
      makeGamepad([0.55, -1, 0, 0])
    )
    expect(arcade.leftSpeed).toBe(100)
    expect(arcade.rightSpeed).toBeLessThan(arcade.leftSpeed)

    // Tank: two triggers (LT = 1, RT = 0.55)
    const tankBinding = {
      ...binding,
      driveStyle: "tank" as const,
      leftInput: { kind: "button" as const, index: 6 },
      rightInput: { kind: "button" as const, index: 7 },
    }
    const buttons = Array(16).fill(0)
    buttons[6] = 1
    buttons[7] = 0.55
    const tank = evaluateDifferentialBinding(
      tankBinding,
      makeGamepad([0, 0, 0, 0], buttons)
    )
    expect(tank.leftSpeed).toBe(100)
    expect(tank.rightSpeed).toBe(50)
  })

  it("evaluates edge-triggered toggle and stepper bindings", () => {
    const toggle = createDefaultBinding("p1", "toggle", 0)
    if (toggle.type !== "toggle") throw new Error("expected toggle")
    const toggleState = createToggleRuntimeState()

    const pressed = Array(16).fill(0)
    pressed[0] = 1
    expect(
      evaluateToggleBinding(toggle, makeGamepad([0, 0, 0, 0], pressed), toggleState)
    ).toEqual({ triggered: true, extended: true })
    // Holding does not re-trigger
    expect(
      evaluateToggleBinding(toggle, makeGamepad([0, 0, 0, 0], pressed), toggleState)
    ).toEqual({ triggered: false, extended: true })
    // Release + press toggles back
    evaluateToggleBinding(toggle, makeGamepad(), toggleState)
    expect(
      evaluateToggleBinding(toggle, makeGamepad([0, 0, 0, 0], pressed), toggleState)
    ).toEqual({ triggered: true, extended: false })

    const stepper = createDefaultBinding("p1", "stepper", 1)
    if (stepper.type !== "stepper") throw new Error("expected stepper")
    const stepperState = createStepperRuntimeState()
    const rb = Array(16).fill(0)
    rb[5] = 1
    expect(
      evaluateStepperBinding(stepper, makeGamepad([0, 0, 0, 0], rb), stepperState)
    ).toBe(90)
    expect(
      evaluateStepperBinding(stepper, makeGamepad([0, 0, 0, 0], rb), stepperState)
    ).toBeNull()
  })

  it("detects captured button or axis relative to baseline", () => {
    const rest = makeGamepad([0, 0, 0, 0])
    const base = captureBaseline(rest)

    const movedAxis = makeGamepad([0, 0, 0.85, 0])
    expect(detectCapturedInput(movedAxis, base, ["axis", "button"])).toEqual({
      kind: "axis",
      index: 2,
      inverted: false,
    })

    const pressedBtn = Array(16).fill(0)
    pressedBtn[7] = 0.9
    expect(
      detectCapturedInput(makeGamepad([0, 0, 0, 0], pressedBtn), base, [
        "button",
      ])
    ).toEqual({ kind: "button", index: 7 })
  })

  it("round-trips exported profile JSON bundles", () => {
    const profile = {
      id: "p1",
      name: "Cargo Plane",
      createdAt: 1,
      updatedAt: 2,
    }
    const bindings = [createDefaultBinding("p1", "toggle", 0)]
    const json = exportProfileBundle(profile, bindings)
    const parsed = parseProfileBundle(json)
    expect(parsed.profile.name).toBe("Cargo Plane")
    expect(parsed.bindings).toHaveLength(1)
    expect(parsed.bindings[0]!.type).toBe("toggle")
  })
})

describe("GamepadDriveEngine with simulated hub", () => {
  it("drives motors and stops them on failsafe", async () => {
    const transport = createSimulatedTransport({
      requireFlash: false,
      writeLatencyMs: 1,
      devices: [DEVICE_TYPE.MOTOR, DEVICE_TYPE.MOTOR],
    })
    const hub = await connectHub({ transport, watchdogTimeoutMs: 1000 })
    const entry: HubEntry = {
      id: "sim-test",
      hub,
      snapshot: hub.snapshot,
      alias: null,
      displayName: "Demo Hub",
      color: "#3b82f6",
      isSimulated: true,
      programBusy: false,
      flashProgress: null,
      error: null,
    }

    const engine = new GamepadDriveEngine(0)
    const speedBinding = createDefaultBinding(
      "p1",
      "speed",
      0,
      createMotorTarget("sim-test", "Demo Hub", "A")
    )

    const rt = Array(16).fill(0)
    rt[7] = 1
    engine.tick(makeGamepad([0, 0, 0, 0], rt), [speedBinding], [entry], 1000)

    await new Promise((r) => setTimeout(r, 150))
    expect(hub.motor("A").speed).toBeGreaterThan(200)

    // Failsafe stop
    engine.stopProfileMotors([speedBinding], [entry], "brake")
    await new Promise((r) => setTimeout(r, 120))
    expect(hub.motor("A").speed).toBe(0)

    await hub.disconnect()
  })
})

describe("GamepadVisualizer", () => {
  it("shows wake-up prompt when disconnected and reflects live sticks, triggers, and buttons when connected", () => {
    const emptyMarkup = renderToStaticMarkup(
      createElement(GamepadVisualizer, { gamepad: null })
    )
    expect(emptyMarkup).toContain("Press any button on your controller")

    const buttons = Array(17).fill(0)
    buttons[0] = 1 // A pressed
    buttons[7] = 0.75 // RT 75%
    const gp: GamepadSnapshot = {
      index: 0,
      id: "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)",
      mapping: "standard",
      axes: [0.8, -0.5, 0, 0],
      buttons: buttons.map((v) => ({ pressed: v > 0.5, value: v })),
    }
    expect(formatGamepadName(gp.id)).toBe("DualSense Wireless Controller")

    const liveMarkup = renderToStaticMarkup(
      createElement(GamepadVisualizer, { gamepad: gp })
    )
    expect(liveMarkup).not.toContain("Press any button on your controller")
    expect(liveMarkup).toContain("RT 75%")
    expect(liveMarkup).toContain("translate(12, -7.5)")
    expect(liveMarkup).toContain('fill="var(--primary)"')
  })
})
