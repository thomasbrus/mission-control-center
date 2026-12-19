import { render, screen } from "@testing-library/react"
import { createElement } from "react"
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
  createTwoPositionRuntimeState,
  detectCapturedInput,
  evaluateDifferentialControl,
  evaluateServoControl,
  evaluateSpeedControl,
  evaluateStepperControl,
  evaluateTwoPositionControl,
  resolveMotorSpeedDegPerSec,
  type GamepadSnapshot,
} from "../src/lib/gamepad/engine"
import {
  createDefaultControl,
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

  it("evaluates dual-trigger speed control", () => {
    const control = createDefaultControl("p1", "speed", 0)
    if (control.type !== "speed") throw new Error("expected speed")
    expect(control.maxSpeed).toBe(100)

    const buttons = Array(16).fill(0)
    buttons[7] = 1 // RT full
    expect(
      evaluateSpeedControl(control, makeGamepad([0, 0, 0, 0], buttons)).output
    ).toBe(100)

    buttons[7] = 0
    buttons[6] = 0.55 // LT partial
    expect(
      evaluateSpeedControl(control, makeGamepad([0, 0, 0, 0], buttons)).output
    ).toBe(-50)
  })

  it("resolves percentage speed against per-motor speed limits", () => {
    expect(resolveMotorSpeedDegPerSec(100, 1500)).toBe(1500)
    expect(resolveMotorSpeedDegPerSec(50, 660)).toBe(330)
    expect(resolveMotorSpeedDegPerSec(-100, 1200)).toBe(-1200)
    expect(resolveMotorSpeedDegPerSec(100, null)).toBe(1000)
    expect(resolveMotorSpeedDegPerSec(100, undefined)).toBe(1000)
  })

  it("evaluates servo steering angle", () => {
    const control = createDefaultControl("p1", "servo", 0)
    if (control.type !== "servo") throw new Error("expected servo")

    const gp = makeGamepad([1, 0, 0, 0])
    expect(evaluateServoControl(control, gp).targetAngle).toBe(60)
  })

  it("evaluates arcade and tank differential mixing", () => {
    const control = createDefaultControl("p1", "differential", 0)
    if (control.type !== "differential")
      throw new Error("expected differential")

    // Arcade: push left stick up (Y = -1, inverted -> +1) and right (X = 0.5)
    const arcade = evaluateDifferentialControl(
      control,
      makeGamepad([0.55, -1, 0, 0])
    )
    expect(arcade.leftSpeed).toBe(100)
    expect(arcade.rightSpeed).toBeLessThan(arcade.leftSpeed)

    // Tank: two triggers (LT = 1, RT = 0.55)
    const tankControl = {
      ...control,
      driveStyle: "tank" as const,
      leftInput: { kind: "button" as const, index: 6 },
      rightInput: { kind: "button" as const, index: 7 },
    }
    const buttons = Array(16).fill(0)
    buttons[6] = 1
    buttons[7] = 0.55
    const tank = evaluateDifferentialControl(
      tankControl,
      makeGamepad([0, 0, 0, 0], buttons)
    )
    expect(tank.leftSpeed).toBe(100)
    expect(tank.rightSpeed).toBe(50)
  })

  it("evaluates edge-triggered two-position and stepper controls", () => {
    const twoPosition = createDefaultControl("p1", "two-position", 0)
    if (twoPosition.type !== "two-position")
      throw new Error("expected two-position")
    const twoPositionState = createTwoPositionRuntimeState()

    const pressed = Array(16).fill(0)
    pressed[0] = 1
    expect(
      evaluateTwoPositionControl(
        twoPosition,
        makeGamepad([0, 0, 0, 0], pressed),
        twoPositionState
      )
    ).toEqual({ triggered: true, extended: true })
    // Holding does not re-trigger
    expect(
      evaluateTwoPositionControl(
        twoPosition,
        makeGamepad([0, 0, 0, 0], pressed),
        twoPositionState
      )
    ).toEqual({ triggered: false, extended: true })
    // Release + press toggles back
    evaluateTwoPositionControl(twoPosition, makeGamepad(), twoPositionState)
    expect(
      evaluateTwoPositionControl(
        twoPosition,
        makeGamepad([0, 0, 0, 0], pressed),
        twoPositionState
      )
    ).toEqual({ triggered: true, extended: false })

    const stepper = createDefaultControl("p1", "stepper", 1)
    if (stepper.type !== "stepper") throw new Error("expected stepper")
    const stepperState = createStepperRuntimeState()
    const rb = Array(16).fill(0)
    rb[5] = 1
    expect(
      evaluateStepperControl(
        stepper,
        makeGamepad([0, 0, 0, 0], rb),
        stepperState
      )
    ).toBe(90)
    expect(
      evaluateStepperControl(
        stepper,
        makeGamepad([0, 0, 0, 0], rb),
        stepperState
      )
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
    const controls = [createDefaultControl("p1", "two-position", 0)]
    const json = exportProfileBundle(profile, controls)
    const parsed = parseProfileBundle(json)
    expect(parsed.profile.name).toBe("Cargo Plane")
    expect(parsed.controls).toHaveLength(1)
    expect(parsed.controls[0]!.type).toBe("two-position")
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
    const speedControl = createDefaultControl(
      "p1",
      "speed",
      0,
      createMotorTarget("sim-test", "Demo Hub", "A")
    )

    const rt = Array(16).fill(0)
    rt[7] = 1
    engine.tick(makeGamepad([0, 0, 0, 0], rt), [speedControl], [entry], 1000)

    await new Promise((r) => setTimeout(r, 150))
    expect(hub.motor("A").speed).toBeGreaterThan(200)

    // Failsafe stop
    engine.stopProfileMotors([speedControl], [entry], "brake")
    await new Promise((r) => setTimeout(r, 120))
    expect(hub.motor("A").speed).toBe(0)

    await hub.disconnect()
  })
})

describe("GamepadVisualizer", () => {
  it("shows wake-up prompt when disconnected and reflects live sticks, triggers, and buttons when connected", () => {
    const empty = render(createElement(GamepadVisualizer, { gamepad: null }))
    expect(
      screen.getByText(/Press any button on your controller/i)
    ).toBeInTheDocument()
    empty.unmount()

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

    const { container } = render(
      createElement(GamepadVisualizer, { gamepad: gp })
    )
    expect(
      screen.queryByText(/Press any button on your controller/i)
    ).not.toBeInTheDocument()
    expect(screen.getByText("RT 75%")).toBeInTheDocument()
    expect(
      container.querySelector('[transform="translate(12, -7.5)"]')
    ).not.toBeNull()
    expect(container.querySelector('[fill="var(--primary)"]')).not.toBeNull()
  })
})
