import type { PortName, StopModeName } from "@workspace/client"

import { m } from "../../paraglide/messages"

export type ControlInputSource = "gamepad" | "keyboard" | "on-screen"

export interface GamepadInputSource {
  readonly kind: "axis" | "button"
  readonly index: number
  readonly inverted?: boolean
}

export interface KeyboardKeyBinding {
  readonly code: string
}

export interface MotorTarget {
  readonly id: string
  readonly hubId: string
  readonly hubName: string
  readonly port: PortName
  readonly inverted: boolean
}

export type ControlType =
  "speed" | "servo" | "differential" | "two-position" | "stepper"

export type ResponseCurve = "linear" | "exponential"

interface BaseControl {
  readonly id: string
  readonly profileId: string
  readonly name: string
  readonly inputSource?: ControlInputSource
  readonly enabled: boolean
  readonly order: number
  readonly createdAt: number
}

export interface SpeedControl extends BaseControl {
  readonly type: "speed"
  readonly inputMode: "axis" | "triggers" | "buttons"
  readonly axisInput?: GamepadInputSource
  readonly positiveInput?: GamepadInputSource
  readonly negativeInput?: GamepadInputSource
  readonly keyboardPositive?: KeyboardKeyBinding
  readonly keyboardNegative?: KeyboardKeyBinding
  readonly targets: MotorTarget[]
  readonly controlMode: "speed" | "dc"
  readonly maxSpeed: number
  readonly deadzone: number
  readonly curve: ResponseCurve
  readonly stopMode: StopModeName
}

export interface ServoControl extends BaseControl {
  readonly type: "servo"
  readonly axisInput?: GamepadInputSource
  readonly keyboardPositive?: KeyboardKeyBinding
  readonly keyboardNegative?: KeyboardKeyBinding
  readonly targets: MotorTarget[]
  readonly maxAngle: number
  readonly centerOffset: number
  readonly deadzone: number
}

export interface DifferentialControl extends BaseControl {
  readonly type: "differential"
  readonly driveStyle: "arcade" | "tank"
  readonly throttleInput?: GamepadInputSource
  readonly turnInput?: GamepadInputSource
  readonly leftInput?: GamepadInputSource
  readonly rightInput?: GamepadInputSource
  readonly keyboardForward?: KeyboardKeyBinding
  readonly keyboardBackward?: KeyboardKeyBinding
  readonly keyboardTurnLeft?: KeyboardKeyBinding
  readonly keyboardTurnRight?: KeyboardKeyBinding
  readonly keyboardLeftForward?: KeyboardKeyBinding
  readonly keyboardLeftBackward?: KeyboardKeyBinding
  readonly keyboardRightForward?: KeyboardKeyBinding
  readonly keyboardRightBackward?: KeyboardKeyBinding
  readonly leftTargets: MotorTarget[]
  readonly rightTargets: MotorTarget[]
  readonly maxSpeed: number
  readonly turnRate: number
  readonly deadzone: number
  readonly curve: ResponseCurve
  readonly stopMode: StopModeName
}

export interface TwoPositionControl extends BaseControl {
  readonly type: "two-position"
  readonly inputMode: "single-button" | "two-buttons" | "axis"
  readonly toggleInput?: GamepadInputSource
  readonly extendedInput?: GamepadInputSource
  readonly collapsedInput?: GamepadInputSource
  readonly axisInput?: GamepadInputSource
  readonly keyboardToggle?: KeyboardKeyBinding
  readonly keyboardExtended?: KeyboardKeyBinding
  readonly keyboardCollapsed?: KeyboardKeyBinding
  readonly targets: MotorTarget[]
  readonly mode: "angle" | "stall"
  readonly extendedAngle: number
  readonly collapsedAngle: number
  readonly speed: number
  readonly stopMode: StopModeName
}

export interface StepperControl extends BaseControl {
  readonly type: "stepper"
  readonly inputMode: "single-button" | "two-buttons"
  readonly stepUpInput?: GamepadInputSource
  readonly stepDownInput?: GamepadInputSource
  readonly keyboardStepUp?: KeyboardKeyBinding
  readonly keyboardStepDown?: KeyboardKeyBinding
  readonly targets: MotorTarget[]
  readonly stepAngle: number
  readonly speed: number
  readonly stopMode: StopModeName
}

export type GamepadControl =
  | SpeedControl
  | ServoControl
  | DifferentialControl
  | TwoPositionControl
  | StepperControl

export interface GamepadProfile {
  readonly id: string
  readonly name: string
  readonly createdAt: number
  readonly updatedAt: number
}

export const CONTROL_TYPE_META: Record<
  ControlType,
  { label: string; example: string; description: string }
> = {
  speed: {
    get label() {
      return m.gamepad_control_type_speed_label()
    },
    get example() {
      return m.gamepad_control_type_speed_example()
    },
    get description() {
      return m.gamepad_control_type_speed_description()
    },
  },
  servo: {
    get label() {
      return m.gamepad_control_type_servo_label()
    },
    get example() {
      return m.gamepad_control_type_servo_example()
    },
    get description() {
      return m.gamepad_control_type_servo_description()
    },
  },
  differential: {
    get label() {
      return m.gamepad_control_type_differential_label()
    },
    get example() {
      return m.gamepad_control_type_differential_example()
    },
    get description() {
      return m.gamepad_control_type_differential_description()
    },
  },
  "two-position": {
    get label() {
      return m.gamepad_control_type_two_position_label()
    },
    get example() {
      return m.gamepad_control_type_two_position_example()
    },
    get description() {
      return m.gamepad_control_type_two_position_description()
    },
  },
  stepper: {
    get label() {
      return m.gamepad_control_type_stepper_label()
    },
    get example() {
      return m.gamepad_control_type_stepper_example()
    },
    get description() {
      return m.gamepad_control_type_stepper_description()
    },
  },
}

const STANDARD_AXIS_LABELS: Partial<Record<number, () => string>> = {
  0: m.gamepad_axis_left_x,
  1: m.gamepad_axis_left_y,
  2: m.gamepad_axis_right_x,
  3: m.gamepad_axis_right_y,
}

const STANDARD_BUTTON_LABELS: Partial<Record<number, () => string>> = {
  0: m.gamepad_button_a,
  1: m.gamepad_button_b,
  2: m.gamepad_button_x,
  3: m.gamepad_button_y,
  4: m.gamepad_button_lb,
  5: m.gamepad_button_rb,
  6: m.gamepad_button_lt,
  7: m.gamepad_button_rt,
  8: m.gamepad_button_view,
  9: m.gamepad_button_menu,
  10: m.gamepad_button_l3,
  11: m.gamepad_button_r3,
  12: m.gamepad_button_dpad_up,
  13: m.gamepad_button_dpad_down,
  14: m.gamepad_button_dpad_left,
  15: m.gamepad_button_dpad_right,
  16: m.gamepad_button_home,
}

export function getStandardAxes(): ReadonlyArray<{
  index: number
  label: string
}> {
  return Object.entries(STANDARD_AXIS_LABELS).flatMap(([index, label]) =>
    label ? [{ index: Number(index), label: label() }] : []
  )
}

export function getStandardButtons(): ReadonlyArray<{
  index: number
  label: string
}> {
  return Object.entries(STANDARD_BUTTON_LABELS).flatMap(([index, label]) =>
    label ? [{ index: Number(index), label: label() }] : []
  )
}

export function formatInputSource(input?: GamepadInputSource): string {
  if (!input) {
    return m.gamepad_input_unassigned()
  }
  if (input.kind === "axis") {
    const base =
      STANDARD_AXIS_LABELS[input.index]?.() ??
      m.gamepad_input_axis_fallback({ index: input.index })
    return input.inverted ? m.gamepad_input_inverted({ label: base }) : base
  }
  return (
    STANDARD_BUTTON_LABELS[input.index]?.() ??
    m.gamepad_input_button_fallback({ index: input.index })
  )
}

export function getControlInputSource(
  control: Pick<GamepadControl, "inputSource">
): ControlInputSource {
  return control.inputSource ?? "gamepad"
}

const SPECIAL_KEY_LABELS: Readonly<Record<string, string>> = {
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  Space: "Space",
  Enter: "Enter",
  Tab: "Tab",
  Backspace: "Backspace",
  BracketLeft: "[",
  BracketRight: "]",
  Minus: "-",
  Equal: "=",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Semicolon: ";",
  Quote: "'",
  Backquote: "`",
  Backslash: "\\",
  ShiftLeft: "L Shift",
  ShiftRight: "R Shift",
}

export function formatKeyboardKey(binding?: KeyboardKeyBinding): string {
  if (!binding?.code) {
    return m.gamepad_input_unassigned()
  }
  const { code } = binding
  const special = SPECIAL_KEY_LABELS[code]
  if (special) {
    return special
  }
  if (code.startsWith("Key") && code.length === 4) {
    return code.slice(3)
  }
  if (code.startsWith("Digit") && code.length === 6) {
    return code.slice(5)
  }
  if (code.startsWith("Numpad") && code.length > 6) {
    return `Num ${code.slice(6)}`
  }
  return code
}

export function formatOnScreenWidgetLabel(control: GamepadControl): string {
  switch (control.type) {
    case "speed":
      return m.controls_on_screen_widget_label_speed()
    case "servo":
      return m.controls_on_screen_widget_label_servo()
    case "differential":
      return control.driveStyle === "arcade"
        ? m.controls_on_screen_widget_label_arcade()
        : m.controls_on_screen_widget_label_tank()
    case "two-position":
      return control.inputMode === "single-button"
        ? m.controls_on_screen_widget_label_two_position_toggle()
        : m.controls_on_screen_widget_label_two_position_dual()
    case "stepper":
      return control.inputMode === "single-button"
        ? m.controls_on_screen_widget_label_stepper_single()
        : m.controls_on_screen_widget_label_stepper_dual()
  }
}

export function getMotorTargetKey(
  target: Pick<MotorTarget, "hubId" | "port">
): string {
  return `${target.hubId}:${target.port}`
}

export interface MotorTargetConflict {
  readonly key: string
  readonly hubId: string
  readonly hubName: string
  readonly port: PortName
  readonly controlIds: readonly string[]
  readonly controlNames: readonly string[]
  readonly sameControlOverlap: boolean
}

export function findMotorTargetConflicts(
  controls: readonly GamepadControl[]
): MotorTargetConflict[] {
  const entries = new Map<
    string,
    {
      hubId: string
      hubName: string
      port: PortName
      controlIds: string[]
      controlNames: string[]
      sameControlOverlap: boolean
    }
  >()

  const addRef = (
    target: MotorTarget,
    control: GamepadControl,
    seenInControl: Set<string>
  ) => {
    const key = getMotorTargetKey(target)
    const entry = entries.get(key) ?? {
      hubId: target.hubId,
      hubName: target.hubName,
      port: target.port,
      controlIds: [],
      controlNames: [],
      sameControlOverlap: false,
    }
    if (seenInControl.has(key)) {
      entry.sameControlOverlap = true
    } else {
      seenInControl.add(key)
      entry.controlIds.push(control.id)
      entry.controlNames.push(
        control.name || CONTROL_TYPE_META[control.type].label
      )
    }
    entries.set(key, entry)
  }

  for (const control of controls) {
    if (!control.enabled) continue
    const seenInControl = new Set<string>()
    if (control.type === "differential") {
      const leftSeen = new Set<string>()
      for (const target of control.leftTargets) {
        const key = getMotorTargetKey(target)
        if (leftSeen.has(key)) continue
        leftSeen.add(key)
        addRef(target, control, seenInControl)
      }
      const rightSeen = new Set<string>()
      for (const target of control.rightTargets) {
        const key = getMotorTargetKey(target)
        if (rightSeen.has(key)) continue
        rightSeen.add(key)
        addRef(target, control, seenInControl)
      }
    } else {
      const seen = new Set<string>()
      for (const target of control.targets) {
        const key = getMotorTargetKey(target)
        if (seen.has(key)) continue
        seen.add(key)
        addRef(target, control, seenInControl)
      }
    }
  }

  const conflicts: MotorTargetConflict[] = []
  for (const [key, entry] of entries) {
    if (entry.controlIds.length > 1 || entry.sameControlOverlap) {
      conflicts.push({
        key,
        hubId: entry.hubId,
        hubName: entry.hubName,
        port: entry.port,
        controlIds: entry.controlIds,
        controlNames: entry.controlNames,
        sameControlOverlap: entry.sameControlOverlap,
      })
    }
  }
  return conflicts
}

export function getControlTargets(control: GamepadControl): MotorTarget[] {
  if (control.type === "differential") {
    return [...control.leftTargets, ...control.rightTargets]
  }
  return control.targets
}

export function getControlInputs(
  control: GamepadControl
): GamepadInputSource[] {
  if (getControlInputSource(control) !== "gamepad") {
    return []
  }
  const inputs: Array<GamepadInputSource | undefined> = []
  switch (control.type) {
    case "speed":
      if (control.inputMode === "axis") {
        inputs.push(control.axisInput)
      } else {
        inputs.push(control.positiveInput, control.negativeInput)
      }
      break
    case "servo":
      inputs.push(control.axisInput)
      break
    case "differential":
      if (control.driveStyle === "arcade") {
        inputs.push(control.throttleInput, control.turnInput)
      } else {
        inputs.push(control.leftInput, control.rightInput)
      }
      break
    case "two-position":
      if (control.inputMode === "single-button") {
        inputs.push(control.toggleInput)
      } else if (control.inputMode === "two-buttons") {
        inputs.push(control.extendedInput, control.collapsedInput)
      } else {
        inputs.push(control.axisInput)
      }
      break
    case "stepper":
      inputs.push(control.stepUpInput)
      if (control.inputMode === "two-buttons") {
        inputs.push(control.stepDownInput)
      }
      break
  }
  return inputs.filter((item): item is GamepadInputSource => item !== undefined)
}

export function getControlKeyboardBindings(
  control: GamepadControl
): KeyboardKeyBinding[] {
  if (getControlInputSource(control) !== "keyboard") {
    return []
  }
  const bindings: Array<KeyboardKeyBinding | undefined> = []
  switch (control.type) {
    case "speed":
      bindings.push(control.keyboardPositive, control.keyboardNegative)
      break
    case "servo":
      bindings.push(control.keyboardNegative, control.keyboardPositive)
      break
    case "differential":
      if (control.driveStyle === "arcade") {
        bindings.push(
          control.keyboardForward,
          control.keyboardBackward,
          control.keyboardTurnLeft,
          control.keyboardTurnRight
        )
      } else {
        bindings.push(
          control.keyboardLeftForward,
          control.keyboardLeftBackward,
          control.keyboardRightForward,
          control.keyboardRightBackward
        )
      }
      break
    case "two-position":
      if (control.inputMode === "two-buttons") {
        bindings.push(control.keyboardExtended, control.keyboardCollapsed)
      } else {
        bindings.push(control.keyboardToggle)
      }
      break
    case "stepper":
      bindings.push(control.keyboardStepUp)
      if (control.inputMode === "two-buttons") {
        bindings.push(control.keyboardStepDown)
      }
      break
  }
  return bindings.filter(
    (item): item is KeyboardKeyBinding => item !== undefined && item.code !== ""
  )
}

export function getBoundKeyboardCodes(
  controls: readonly GamepadControl[]
): Set<string> {
  const codes = new Set<string>()
  for (const control of controls) {
    if (!control.enabled) continue
    for (const binding of getControlKeyboardBindings(control)) {
      codes.add(binding.code)
    }
  }
  return codes
}

export function isControlDeviceAvailable(
  control: Pick<GamepadControl, "inputSource">,
  hasGamepad: boolean
): boolean {
  return getControlInputSource(control) !== "gamepad" || hasGamepad
}

export function isControlReadyToDrive(
  control: Pick<GamepadControl, "enabled" | "inputSource">,
  hasGamepad: boolean
): boolean {
  return control.enabled && isControlDeviceAvailable(control, hasGamepad)
}

export function profileNeedsGamepad(
  controls: readonly GamepadControl[]
): boolean {
  return controls.some(
    (control) => control.enabled && getControlInputSource(control) === "gamepad"
  )
}

export function profileHasEnabledControls(
  controls: readonly GamepadControl[]
): boolean {
  return controls.some((control) => control.enabled)
}

export function profileHasReadyControls(
  controls: readonly GamepadControl[],
  hasGamepad: boolean
): boolean {
  return controls.some((control) => isControlReadyToDrive(control, hasGamepad))
}

export function profileUsesKeyboard(
  controls: readonly GamepadControl[]
): boolean {
  return controls.some(
    (control) =>
      control.enabled && getControlInputSource(control) === "keyboard"
  )
}

export function profileUsesOnScreen(
  controls: readonly GamepadControl[]
): boolean {
  return controls.some(
    (control) =>
      control.enabled && getControlInputSource(control) === "on-screen"
  )
}
