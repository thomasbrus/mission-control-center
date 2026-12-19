import type { PortName, StopModeName } from "@workspace/client"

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

export type BindingType =
  | "speed"
  | "servo"
  | "differential"
  | "toggle"
  | "stepper"

export type ResponseCurve = "linear" | "exponential"

interface BaseBinding {
  readonly id: string
  readonly profileId: string
  readonly name: string
  readonly enabled: boolean
  readonly order: number
  readonly createdAt: number
}

export interface SpeedBinding extends BaseBinding {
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

export interface ServoBinding extends BaseBinding {
  readonly type: "servo"
  readonly axisInput?: GamepadInputSource
  readonly targets: MotorTarget[]
  readonly maxAngle: number
  readonly centerOffset: number
  readonly deadzone: number
}

export interface DifferentialBinding extends BaseBinding {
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

export interface ToggleBinding extends BaseBinding {
  readonly type: "toggle"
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

export interface StepperBinding extends BaseBinding {
  readonly type: "stepper"
  readonly inputMode: "single-button" | "two-buttons"
  readonly stepUpInput?: GamepadInputSource
  readonly stepDownInput?: GamepadInputSource
  readonly targets: MotorTarget[]
  readonly stepAngle: number
  readonly speed: number
  readonly stopMode: StopModeName
}

export type GamepadBinding =
  | SpeedBinding
  | ServoBinding
  | DifferentialBinding
  | ToggleBinding
  | StepperBinding

export interface GamepadProfile {
  readonly id: string
  readonly name: string
  readonly createdAt: number
  readonly updatedAt: number
}

export const BINDING_TYPE_META: Record<
  BindingType,
  { label: string; example: string; description: string }
> = {
  speed: {
    label: "Speed",
    example: "drive, winch",
    description: "Control motor speed with triggers, a stick, or buttons.",
  },
  servo: {
    label: "Servo",
    example: "steering",
    description: "Turn proportionally to an angle and return to center.",
  },
  differential: {
    label: "Differential",
    example: "tank drive",
    description: "Drive two tracks or wheels with one stick or two inputs.",
  },
  toggle: {
    label: "Two-position",
    example: "ramp, landing gear",
    description: "Switch between two fixed positions.",
  },
  stepper: {
    label: "Stepper",
    example: "gearbox",
    description: "Turn by a fixed step on each button press.",
  },
}

const STANDARD_AXIS_LABELS: Record<number, string> = {
  0: "Left stick X",
  1: "Left stick Y",
  2: "Right stick X",
  3: "Right stick Y",
}

const STANDARD_BUTTON_LABELS: Record<number, string> = {
  0: "A / Cross",
  1: "B / Circle",
  2: "X / Square",
  3: "Y / Triangle",
  4: "LB / L1",
  5: "RB / R1",
  6: "LT / L2",
  7: "RT / R2",
  8: "View / Share",
  9: "Menu / Options",
  10: "Left stick press",
  11: "Right stick press",
  12: "D-pad Up",
  13: "D-pad Down",
  14: "D-pad Left",
  15: "D-pad Right",
  16: "Home / Guide",
}

export const STANDARD_AXES: ReadonlyArray<{ index: number; label: string }> =
  Object.entries(STANDARD_AXIS_LABELS).map(([index, label]) => ({
    index: Number(index),
    label,
  }))

export const STANDARD_BUTTONS: ReadonlyArray<{ index: number; label: string }> =
  Object.entries(STANDARD_BUTTON_LABELS).map(([index, label]) => ({
    index: Number(index),
    label,
  }))

export function formatInputSource(input?: GamepadInputSource): string {
  if (!input) {
    return "Unassigned"
  }
  if (input.kind === "axis") {
    const base = STANDARD_AXIS_LABELS[input.index] ?? `Axis ${input.index}`
    return input.inverted ? `${base} (inverted)` : base
  }
  return STANDARD_BUTTON_LABELS[input.index] ?? `Button ${input.index}`
}

export function getBindingTargets(binding: GamepadBinding): MotorTarget[] {
  if (binding.type === "differential") {
    return [...binding.leftTargets, ...binding.rightTargets]
  }
  return binding.targets
}

export function getBindingInputs(binding: GamepadBinding): GamepadInputSource[] {
  const inputs: Array<GamepadInputSource | undefined> = []
  switch (binding.type) {
    case "speed":
      if (binding.inputMode === "axis") {
        inputs.push(binding.axisInput)
      } else {
        inputs.push(binding.positiveInput, binding.negativeInput)
      }
      break
    case "servo":
      inputs.push(binding.axisInput)
      break
    case "differential":
      if (binding.driveStyle === "arcade") {
        inputs.push(binding.throttleInput, binding.turnInput)
      } else {
        inputs.push(binding.leftInput, binding.rightInput)
      }
      break
    case "toggle":
      if (binding.inputMode === "single-button") {
        inputs.push(binding.toggleInput)
      } else if (binding.inputMode === "two-buttons") {
        inputs.push(binding.extendedInput, binding.collapsedInput)
      } else {
        inputs.push(binding.axisInput)
      }
      break
    case "stepper":
      inputs.push(binding.stepUpInput)
      if (binding.inputMode === "two-buttons") {
        inputs.push(binding.stepDownInput)
      }
      break
  }
  return inputs.filter((item): item is GamepadInputSource => item !== undefined)
}
