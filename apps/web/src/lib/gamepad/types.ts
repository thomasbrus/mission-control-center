import type { PortName, StopModeName } from "@workspace/client"

import { m } from "../../paraglide/messages"

export interface GamepadInputSource {
  readonly kind: "axis" | "button"
  readonly index: number
  readonly inverted?: boolean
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

export function getControlTargets(control: GamepadControl): MotorTarget[] {
  if (control.type === "differential") {
    return [...control.leftTargets, ...control.rightTargets]
  }
  return control.targets
}

export function getControlInputs(
  control: GamepadControl
): GamepadInputSource[] {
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
