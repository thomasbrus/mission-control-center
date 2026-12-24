import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createElement } from "react"
import { afterEach, describe, expect, it } from "vitest"
import {
  connectHub,
  createSimulatedTransport,
  DEVICE_TYPE,
} from "@workspace/client"

import {
  GamepadDriveEngine,
  applyDeadzoneAndCurve,
  captureBaseline,
  createEmptyInputFrame,
  createStepperRuntimeState,
  createTwoPositionRuntimeState,
  detectCapturedInput,
  evaluateDifferentialControl,
  evaluateServoControl,
  evaluateSpeedControl,
  evaluateStepperControl,
  evaluateTwoPositionControl,
  resolveMotorSpeedDegPerSec,
  stepDigitalRamp,
  type ControlInputFrame,
  type GamepadSnapshot,
  type OnScreenControlState,
} from "../src/lib/gamepad/engine"
import {
  createDefaultControl,
  createMotorTarget,
  exportProfileBundle,
  parseProfileBundle,
  resolveDefaultInputSource,
} from "../src/lib/gamepad/db"
import {
  detectGamepadLayout,
  formatInputSource,
  getGamepadButtonShortLabel,
  getStandardButtons,
} from "../src/lib/gamepad/labels"
import {
  findMotorTargetConflicts,
  formatKeyboardKey,
  getControlInputSource,
  profileNeedsGamepad,
  type GamepadControl,
} from "../src/lib/gamepad/types"
import { collectHubDevices } from "../src/components/device-grids"
import { GamepadDriveProvider } from "../src/components/gamepad-drive-provider"
import { GamepadPanel } from "../src/components/gamepad-panel"
import { OnScreenControlWidget } from "../src/components/on-screen-controls"
import {
  GamepadVisualizer,
  formatGamepadName,
} from "../src/components/gamepad-visualizer"
import {
  connectSimulatedHub,
  disconnectAllHubs,
  getHubRegistrySnapshot,
  resetHubRegistryForTests,
  type HubEntry,
} from "../src/lib/hub-registry"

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

describe("gamepad layout detection and labels", () => {
  it("defaults to Xbox when gamepad.id is absent or unrecognized", () => {
    expect(detectGamepadLayout(undefined)).toBe("xbox")
    expect(detectGamepadLayout(null)).toBe("xbox")
    expect(detectGamepadLayout("")).toBe("xbox")
    expect(detectGamepadLayout("Generic USB Gamepad")).toBe("xbox")
  })

  it("detects Xbox, PlayStation, and Nintendo controllers from vendor IDs and names", () => {
    expect(
      detectGamepadLayout(
        "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)"
      )
    ).toBe("xbox")
    expect(detectGamepadLayout("045e-02ea-Xbox One S Controller")).toBe("xbox")
    expect(
      detectGamepadLayout(
        "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)"
      )
    ).toBe("playstation")
    expect(detectGamepadLayout("054c-09cc-Wireless Controller")).toBe(
      "playstation"
    )
    expect(detectGamepadLayout("Wireless Controller (STANDARD GAMEPAD)")).toBe(
      "playstation"
    )
    expect(
      detectGamepadLayout(
        "Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)"
      )
    ).toBe("nintendo")
    expect(detectGamepadLayout("Nintendo Switch Joy-Con (L+R)")).toBe(
      "nintendo"
    )
  })

  it("formats button labels and short visualizer labels per layout", () => {
    expect(formatInputSource({ kind: "button", index: 7 })).toBe("RT")
    expect(formatInputSource({ kind: "button", index: 6 })).toBe("LT")
    expect(formatInputSource({ kind: "button", index: 0 })).toBe("A")

    expect(formatInputSource({ kind: "button", index: 7 }, "playstation")).toBe(
      "R2"
    )
    expect(formatInputSource({ kind: "button", index: 6 }, "playstation")).toBe(
      "L2"
    )
    expect(formatInputSource({ kind: "button", index: 0 }, "playstation")).toBe(
      "Cross"
    )
    expect(getGamepadButtonShortLabel(0, "playstation")).toBe("×")

    expect(formatInputSource({ kind: "button", index: 7 }, "nintendo")).toBe(
      "ZR"
    )
    expect(formatInputSource({ kind: "button", index: 0 }, "nintendo")).toBe(
      "B"
    )
    expect(
      getStandardButtons("playstation").find((b) => b.index === 7)?.label
    ).toBe("R2")
  })
})

describe("GamepadVisualizer", () => {
  it("shows wake-up prompt with Xbox defaults when disconnected and adapts labels to connected controller", () => {
    const empty = render(createElement(GamepadVisualizer, { gamepad: null }))
    expect(
      screen.getByText(/Press any button on your controller/i)
    ).toBeInTheDocument()
    expect(screen.getByText("RT")).toBeInTheDocument()
    expect(screen.getByText("LT")).toBeInTheDocument()
    empty.unmount()

    const buttons = Array(17).fill(0)
    buttons[0] = 1 // Cross pressed
    buttons[7] = 0.75 // R2 75%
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
    expect(screen.getByText("R2 75%")).toBeInTheDocument()
    expect(screen.getByText("L2")).toBeInTheDocument()
    expect(screen.getByRole("img", { name: "Cross" })).toBeInTheDocument()
    expect(screen.getByRole("img", { name: "Circle" })).toBeInTheDocument()
    expect(screen.getByRole("img", { name: "Square" })).toBeInTheDocument()
    expect(screen.getByRole("img", { name: "Triangle" })).toBeInTheDocument()
    expect(
      container.querySelector('[transform="translate(12, -7.5)"]')
    ).not.toBeNull()
    expect(container.querySelector('[fill="var(--primary)"]')).not.toBeNull()
  })
})

function makeInputFrame({
  gamepad = null,
  keys = [],
  onScreen = new Map<string, OnScreenControlState>(),
}: {
  gamepad?: GamepadSnapshot | null
  keys?: readonly string[]
  onScreen?: Map<string, OnScreenControlState>
} = {}): ControlInputFrame {
  return {
    gamepad,
    pressedKeys: new Set(keys),
    onScreen,
  }
}

describe("keyboard, on-screen, and legacy profile compatibility", () => {
  it("treats legacy controls without inputSource as gamepad controls", () => {
    const legacy = createDefaultControl("p1", "speed", 0)
    const { inputSource: _omitted, ...withoutSourceRest } = legacy
    const withoutSource: GamepadControl = withoutSourceRest
    expect(getControlInputSource(withoutSource)).toBe("gamepad")
    expect(profileNeedsGamepad([withoutSource])).toBe(true)

    const bundleJson = JSON.stringify({
      version: 1,
      profile: { name: "Legacy" },
      controls: [withoutSource],
    })
    const parsed = parseProfileBundle(bundleJson)
    expect(parsed.controls).toHaveLength(1)
    expect(getControlInputSource(parsed.controls[0]!)).toBe("gamepad")
  })

  it("formats keyboard key bindings into readable labels", () => {
    expect(formatKeyboardKey({ code: "KeyW" })).toBe("W")
    expect(formatKeyboardKey({ code: "Digit5" })).toBe("5")
    expect(formatKeyboardKey({ code: "ArrowUp" })).toBe("↑")
    expect(formatKeyboardKey({ code: "Space" })).toBe("Space")
    expect(formatKeyboardKey(undefined)).toBe("Unassigned")
  })

  it("evaluates keyboard controls including simultaneous keys for differential driving", () => {
    const speed = createDefaultControl(
      "p1",
      "speed",
      0,
      undefined,
      undefined,
      "keyboard"
    )
    if (speed.type !== "speed") throw new Error("expected speed")

    expect(
      evaluateSpeedControl(speed, makeInputFrame({ keys: ["KeyW"] })).output
    ).toBe(100)
    expect(
      evaluateSpeedControl(speed, makeInputFrame({ keys: ["KeyS"] })).output
    ).toBe(-100)
    // Opposite keys cancel cleanly to neutral
    expect(
      evaluateSpeedControl(speed, makeInputFrame({ keys: ["KeyW", "KeyS"] }))
        .output
    ).toBe(0)

    const diff = createDefaultControl(
      "p1",
      "differential",
      1,
      undefined,
      undefined,
      "keyboard"
    )
    if (diff.type !== "differential") throw new Error("expected differential")

    // Simultaneous forward + right turn
    const arcade = evaluateDifferentialControl(
      diff,
      makeInputFrame({ keys: ["KeyW", "KeyD"] })
    )
    expect(arcade.leftSpeed).toBe(100)
    expect(arcade.rightSpeed).toBe(20)

    // Tank mode simultaneous left forward + right reverse
    const tank = evaluateDifferentialControl(
      { ...diff, driveStyle: "tank" },
      makeInputFrame({ keys: ["KeyW", "ArrowDown"] })
    )
    expect(tank.leftSpeed).toBe(100)
    expect(tank.rightSpeed).toBe(-100)

    // Edge-triggered keyboard stepper does not repeat while held
    const stepper = createDefaultControl(
      "p1",
      "stepper",
      2,
      undefined,
      undefined,
      "keyboard"
    )
    if (stepper.type !== "stepper") throw new Error("expected stepper")
    const state = createStepperRuntimeState()
    expect(
      evaluateStepperControl(stepper, makeInputFrame({ keys: ["KeyE"] }), state)
    ).toBe(90)
    expect(
      evaluateStepperControl(stepper, makeInputFrame({ keys: ["KeyE"] }), state)
    ).toBeNull()
  })

  it("evaluates on-screen analog and pulse-triggered controls", () => {
    const servo = createDefaultControl(
      "p1",
      "servo",
      0,
      undefined,
      undefined,
      "on-screen"
    )
    if (servo.type !== "servo") throw new Error("expected servo")

    const onScreen = new Map<string, OnScreenControlState>([
      [
        servo.id,
        { primary: -0.5, secondary: 0, triggerPrimary: 0, triggerSecondary: 0 },
      ],
    ])
    expect(evaluateServoControl(servo, makeInputFrame({ onScreen }))).toEqual({
      normalized: -0.5,
      targetAngle: -30,
    })

    const twoPos = createDefaultControl(
      "p1",
      "two-position",
      1,
      undefined,
      undefined,
      "on-screen"
    )
    if (twoPos.type !== "two-position") throw new Error("expected two-position")
    const twoPosState = createTwoPositionRuntimeState()

    onScreen.set(twoPos.id, {
      primary: 0,
      secondary: 0,
      triggerPrimary: 1,
      triggerSecondary: 0,
    })
    expect(
      evaluateTwoPositionControl(
        twoPos,
        makeInputFrame({ onScreen }),
        twoPosState
      )
    ).toEqual({ triggered: true, extended: true })
    // Same pulse count does not re-trigger
    expect(
      evaluateTwoPositionControl(
        twoPos,
        makeInputFrame({ onScreen }),
        twoPosState
      )
    ).toEqual({ triggered: false, extended: true })
  })

  it("allows active control to drive a shared motor without neutral controls clobbering it", async () => {
    const transport = createSimulatedTransport({
      requireFlash: false,
      writeLatencyMs: 1,
      devices: [DEVICE_TYPE.MOTOR],
    })
    const hub = await connectHub({ transport, watchdogTimeoutMs: 1000 })
    const entry: HubEntry = {
      id: "sim-shared",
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

    const kbSpeed = createDefaultControl(
      "p1",
      "speed",
      0,
      createMotorTarget("sim-shared", "Demo Hub", "A"),
      undefined,
      "keyboard"
    )
    const osSpeed = createDefaultControl(
      "p1",
      "speed",
      1,
      createMotorTarget("sim-shared", "Demo Hub", "A"),
      undefined,
      "on-screen"
    )

    const engine = new GamepadDriveEngine(0)
    // Keyboard is pressed while on-screen is neutral (0)
    engine.tick(
      makeInputFrame({ keys: ["KeyW"] }),
      [kbSpeed, osSpeed],
      [entry],
      1000
    )
    engine.tick(
      makeInputFrame({ keys: ["KeyW"] }),
      [kbSpeed, osSpeed],
      [entry],
      1350
    )
    await new Promise((r) => setTimeout(r, 140))
    expect(hub.motor("A").speed).toBeGreaterThan(200)

    // Release keyboard -> both neutral -> motor stops
    engine.tick(createEmptyInputFrame(), [kbSpeed, osSpeed], [entry], 1500)
    await new Promise((r) => setTimeout(r, 120))
    expect(hub.motor("A").speed).toBe(0)

    await hub.disconnect()
  })

  it("defaults speed and differential to coast and ramps digital smooth inputs over time", () => {
    const kbSpeed = createDefaultControl(
      "p1",
      "speed",
      0,
      undefined,
      undefined,
      "keyboard"
    )
    const kbDiff = createDefaultControl(
      "p1",
      "differential",
      1,
      undefined,
      undefined,
      "keyboard"
    )
    if (kbSpeed.type !== "speed" || kbDiff.type !== "differential") {
      throw new Error("expected speed and differential")
    }
    expect(kbSpeed.stopMode).toBe("coast")
    expect(kbSpeed.curve).toBe("exponential")
    expect(kbDiff.stopMode).toBe("coast")
    expect(kbDiff.curve).toBe("exponential")

    // stepDigitalRamp starts at a gentle non-zero floor, ramps smoothly to 1, and drops immediately on release
    const t0 = stepDigitalRamp(1, undefined, 1000, 300)
    expect(t0.value).toBeCloseTo(0.15, 2)
    const t1 = stepDigitalRamp(1, t0.nextState, 1150, 300)
    expect(t1.value).toBeCloseTo(0.65, 2)
    const t2 = stepDigitalRamp(1, t1.nextState, 1300, 300)
    expect(t2.value).toBe(1)

    // Reversing direction restarts the ramp cleanly from 0
    const reversed = stepDigitalRamp(-1, t2.nextState, 1330, 300)
    expect(reversed.value).toBeCloseTo(-0.15, 2)

    // Releasing snaps immediately to 0
    const released = stepDigitalRamp(0, reversed.nextState, 1350, 300)
    expect(released.value).toBe(0)

    // Engine applies smooth ramp to keyboard speed when curve is exponential, and instant output when linear
    const engine = new GamepadDriveEngine(0)
    const smoothStart = engine
      .tick(makeInputFrame({ keys: ["KeyW"] }), [kbSpeed], [], 1000)
      .get(kbSpeed.id)
    expect(smoothStart?.label).toBe("15%")

    const smoothFull = engine
      .tick(makeInputFrame({ keys: ["KeyW"] }), [kbSpeed], [], 1350)
      .get(kbSpeed.id)
    expect(smoothFull?.label).toBe("100%")

    const linearSpeed = { ...kbSpeed, curve: "linear" as const }
    const linearStart = engine
      .tick(makeInputFrame({ keys: ["KeyW"] }), [linearSpeed], [], 2000)
      .get(linearSpeed.id)
    expect(linearStart?.label).toBe("100%")
  })
})

describe("OnScreenControlWidget pointer and touch lifecycle", () => {
  it("returns held throttle slider to neutral on pointerup and pointercancel", () => {
    const speed = createDefaultControl(
      "p1",
      "speed",
      0,
      undefined,
      undefined,
      "on-screen"
    )
    const values: number[] = []
    let clearCount = 0

    const view = render(
      createElement(OnScreenControlWidget, {
        control: speed,
        onValuesChange: (primary) => values.push(primary),
        onTrigger: () => {},
        onClear: () => {
          clearCount += 1
        },
      })
    )

    const slider = screen.getByRole("slider", { name: /throttle/i })
    const track = view.container.querySelector(
      '[data-slot="slider-track"]'
    ) as HTMLElement
    const control = view.container.querySelector(
      '[data-slot="slider-control"]'
    ) as HTMLElement
    const rect = () => ({
      left: 0,
      top: 0,
      width: 200,
      height: 44,
      right: 200,
      bottom: 44,
      x: 0,
      y: 0,
      toJSON: () => {},
    })
    track.getBoundingClientRect = rect
    control.getBoundingClientRect = rect

    fireEvent.pointerDown(control, { button: 0, pointerId: 1, clientX: 200 })
    expect(values.at(-1)).toBeCloseTo(1, 3)

    // Re-rendering with fresh callback identities (e.g. 30 Hz feedback updates) must not reset to neutral
    view.rerender(
      createElement(OnScreenControlWidget, {
        control: speed,
        onValuesChange: (primary) => values.push(primary),
        onTrigger: () => {},
        onClear: () => {
          clearCount += 1
        },
      })
    )
    expect(clearCount).toBe(0)

    fireEvent.pointerUp(control, { button: 0, pointerId: 1, clientX: 200 })
    expect(clearCount).toBeGreaterThanOrEqual(1)
    expect((slider as HTMLInputElement).value).toBe("0")

    // Pointer cancel also clears to neutral
    const clearsBeforeCancel = clearCount
    fireEvent.pointerDown(control, { button: 0, pointerId: 2, clientX: 0 })
    expect(values.at(-1)).toBeCloseTo(-1, 3)
    fireEvent.pointerCancel(control, { pointerId: 2 })
    expect(clearCount).toBeGreaterThan(clearsBeforeCancel)
    expect((slider as HTMLInputElement).value).toBe("0")

    view.unmount()
  })
})

describe("Controls UI with keyboard and on-screen sources", () => {
  afterEach(async () => {
    await disconnectAllHubs()
    resetHubRegistryForTests()
  })

  it("allows switching to Keyboard, driving without a gamepad, ignoring input fields/shortcuts, and stopping on blur", async () => {
    const user = userEvent.setup()
    await connectSimulatedHub(false)
    const { hubs } = getHubRegistrySnapshot()
    const hub = hubs[0]!.hub

    render(
      createElement(GamepadDriveProvider, {
        hubs,
        keyboardActive: true,
        children: createElement(GamepadPanel, {
          hubs,
          devices: collectHubDevices(hubs),
        }),
      })
    )

    // Without a gamepad connected, the starter control defaults to Keyboard so Drive is ready
    const driveBtn = await screen.findByRole("button", { name: "Drive" })
    expect(driveBtn).toBeEnabled()

    // Open the default Speed Control in the drawer and switch to Keyboard
    await user.click(screen.getByRole("button", { name: "Speed Control" }))
    await user.click(screen.getByRole("radio", { name: "Keyboard" }))
    await user.click(screen.getByRole("button", { name: "Save" }))

    // Drive is now enabled without any gamepad connected
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Drive" })).toBeEnabled()
    )
    await user.click(screen.getByRole("button", { name: "Drive" }))
    expect(screen.getByRole("button", { name: "Drive" })).toBeDisabled()

    // Holding a modifier shortcut (Ctrl+W) does not drive the motor
    fireEvent.keyDown(window, { code: "KeyW", key: "w", ctrlKey: true })
    await new Promise((r) => setTimeout(r, 120))
    expect(hub.motor("A").speed).toBe(0)

    // Pressing bound key W drives motor A
    fireEvent.keyDown(window, { code: "KeyW", key: "w" })
    await waitFor(() => expect(hub.motor("A").speed).toBeGreaterThan(200), {
      timeout: 1500,
    })

    // Window blur disarms driving, clears keys, and stops motor
    fireEvent(window, new Event("blur"))
    await waitFor(() => expect(hub.motor("A").speed).toBe(0), { timeout: 1500 })
    expect(await screen.findByText(/window lost focus/i)).toBeInTheDocument()
  })

  it("allows switching to On-screen and triggering stepper widget without a gamepad", async () => {
    const user = userEvent.setup()
    await connectSimulatedHub(false)
    const { hubs } = getHubRegistrySnapshot()

    render(
      createElement(GamepadDriveProvider, {
        hubs,
        keyboardActive: true,
        children: createElement(GamepadPanel, {
          hubs,
          devices: collectHubDevices(hubs),
        }),
      })
    )

    // Open existing control and switch it to On-screen
    await user.click(
      await screen.findByRole("button", { name: "Speed Control" })
    )
    await user.click(screen.getByRole("radio", { name: "On-screen" }))
    await user.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Drive" })).toBeEnabled()
    )
    await user.click(screen.getByRole("button", { name: "Drive" }))

    // On-screen throttle slider appears in Drive mode
    expect(
      await screen.findByRole("slider", { name: /Speed Control throttle/i })
    ).toBeInTheDocument()
  })

  it("shows per-control device availability and allows driving mixed profiles without a gamepad", async () => {
    const user = userEvent.setup()
    await connectSimulatedHub(false)
    const { hubs } = getHubRegistrySnapshot()
    const hub = hubs[0]!.hub

    render(
      createElement(GamepadDriveProvider, {
        hubs,
        keyboardActive: true,
        children: createElement(GamepadPanel, {
          hubs,
          devices: collectHubDevices(hubs),
        }),
      })
    )

    // Start from a fresh profile and add a Gamepad-only Speed control on port A
    await user.click(await screen.findByRole("button", { name: "New profile" }))
    await user.click(screen.getByRole("button", { name: "Save" }))
    await user.click(screen.getByRole("button", { name: /^Speed/i }))
    await user.click(await screen.findByRole("radio", { name: "Gamepad" }))
    await user.click(screen.getByRole("button", { name: "Save" }))

    // Gamepad-only profile shows "No controller" and keeps Drive disabled
    expect(await screen.findByText("No controller")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Drive" })).toBeDisabled()

    // Add a second Speed control and switch it to Keyboard
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Save" })
      ).not.toBeInTheDocument()
    )
    const addBtn = screen.getByRole("button", { name: "Add control" })
    await user.click(addBtn)
    await user.click(await screen.findByText("Speed"))
    await user.click(await screen.findByRole("radio", { name: "Keyboard" }))
    await user.click(screen.getByRole("button", { name: "Save" }))

    // Only the Gamepad control shows "No controller" (with a tooltip); Drive is now enabled
    expect(screen.getAllByText("No controller")).toHaveLength(1)
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Drive" })).toBeEnabled()
    )

    // Driving works via Keyboard while the Gamepad control stays marked "No controller"
    await user.click(screen.getByRole("button", { name: "Drive" }))
    expect(screen.getByText("No controller")).toBeInTheDocument()

    fireEvent.keyDown(window, { code: "KeyW", key: "w" })
    await waitFor(() => expect(hub.motor("C").speed).toBeGreaterThan(200), {
      timeout: 1500,
    })
  })

  it("detects duplicate motor target conflicts across enabled controls and differential sides", () => {
    const targetA = createMotorTarget("hub-1", "Hub 1", "A")
    const targetB = createMotorTarget("hub-1", "Hub 1", "B")
    const targetAHub2 = createMotorTarget("hub-2", "Hub 2", "A")

    const c1 = createDefaultControl("p1", "speed", 0, targetA)
    const c2 = createDefaultControl("p1", "servo", 1, targetA)
    expect(findMotorTargetConflicts([c1, c2])).toEqual([
      expect.objectContaining({
        key: "hub-1:A",
        port: "A",
        controlIds: [c1.id, c2.id],
        sameControlOverlap: false,
      }),
    ])

    // Pausing one of the conflicting controls resolves the conflict
    expect(
      findMotorTargetConflicts([c1, { ...c2, enabled: false }])
    ).toHaveLength(0)

    // Different ports or different hubs do not conflict
    const c3 = createDefaultControl("p1", "servo", 1, targetB)
    const c4 = createDefaultControl("p1", "servo", 2, targetAHub2)
    expect(findMotorTargetConflicts([c1, c3, c4])).toHaveLength(0)

    // Same motor assigned to both left and right of a differential control conflicts
    const diff = createDefaultControl("p1", "differential", 0, targetA, targetA)
    expect(findMotorTargetConflicts([diff])).toEqual([
      expect.objectContaining({
        key: "hub-1:A",
        controlIds: [diff.id],
        sameControlOverlap: true,
      }),
    ])
  })

  it("resolves default input source based on existing controls and connected gamepads", () => {
    expect(resolveDefaultInputSource(false)).toBe("keyboard")
    expect(resolveDefaultInputSource(true)).toBe("gamepad")

    const kbControl = createDefaultControl(
      "p1",
      "speed",
      0,
      undefined,
      undefined,
      "keyboard"
    )
    const osControl = createDefaultControl(
      "p1",
      "servo",
      1,
      undefined,
      undefined,
      "on-screen"
    )
    expect(resolveDefaultInputSource(true, [kbControl])).toBe("keyboard")
    expect(resolveDefaultInputSource(true, [kbControl, osControl])).toBe(
      "on-screen"
    )
  })

  it("warns and blocks driving when two enabled controls target the same motor", async () => {
    const user = userEvent.setup()
    await connectSimulatedHub(false)
    const { hubs } = getHubRegistrySnapshot()

    render(
      createElement(GamepadDriveProvider, {
        hubs,
        keyboardActive: true,
        children: createElement(GamepadPanel, {
          hubs,
          devices: collectHubDevices(hubs),
        }),
      })
    )

    // Start from a fresh profile so controls from earlier tests do not interfere
    await user.click(await screen.findByRole("button", { name: "New profile" }))
    await user.click(screen.getByRole("button", { name: "Save" }))

    // Add first Speed control (gets port A) from empty state and switch to Keyboard
    await user.click(screen.getByRole("button", { name: /^Speed/i }))
    await user.click(await screen.findByRole("radio", { name: "Keyboard" }))
    await user.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Drive" })).toBeEnabled()
    )

    // Add a second Speed control; it defaults to the next unused motor (port B), so no conflict yet
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Save" })
      ).not.toBeInTheDocument()
    )
    await user.click(screen.getByRole("button", { name: "Add control" }))
    await user.click(await screen.findByText("Speed"))
    await user.click(await screen.findByRole("radio", { name: "Keyboard" }))
    // Also select port A to create a conflict with the first control
    await user.click(screen.getByRole("button", { name: "A" }))
    expect(
      screen.getByText(/Port A is also assigned to Speed Control/i)
    ).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Save" }))

    // Conflict alert appears, both cards flag Conflict, and Drive is blocked
    expect(
      await screen.findByText("Duplicate motor assignments")
    ).toBeInTheDocument()
    expect(screen.getAllByText("Conflict")).toHaveLength(2)
    expect(screen.getByRole("button", { name: "Drive" })).toBeDisabled()

    // Deactivate the second control -> conflict clears and Drive is re-enabled
    const menuButtons = screen.getAllByRole("button", {
      name: /More actions for Speed Control/i,
    })
    await user.click(menuButtons[1]!)
    await user.click(await screen.findByText("Deactivate"))

    await waitFor(() => {
      expect(
        screen.queryByText("Duplicate motor assignments")
      ).not.toBeInTheDocument()
      expect(screen.getByRole("button", { name: "Drive" })).toBeEnabled()
    })
  })
})
