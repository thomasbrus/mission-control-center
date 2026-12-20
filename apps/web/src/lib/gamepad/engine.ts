import type { Motor, StopModeName } from "@workspace/client"

import { m } from "../../paraglide/messages"
import type { HubEntry } from "../hub-registry"
import {
  getControlInputSource,
  isControlReadyToDrive,
  getControlTargets,
  type DifferentialControl,
  type GamepadControl,
  type GamepadInputSource,
  type KeyboardKeyBinding,
  type MotorTarget,
  type ResponseCurve,
  type ServoControl,
  type SpeedControl,
  type StepperControl,
  type TwoPositionControl,
} from "./types"

export interface GamepadButtonSnapshot {
  readonly pressed: boolean
  readonly value: number
}

export interface GamepadSnapshot {
  readonly index: number
  readonly id: string
  readonly mapping: string
  readonly axes: readonly number[]
  readonly buttons: readonly GamepadButtonSnapshot[]
}

export interface OnScreenControlState {
  readonly primary: number
  readonly secondary: number
  readonly triggerPrimary: number
  readonly triggerSecondary: number
}

export interface ControlInputFrame {
  readonly gamepad: GamepadSnapshot | null
  readonly pressedKeys: ReadonlySet<string>
  readonly onScreen: ReadonlyMap<string, OnScreenControlState>
}

export function createEmptyInputFrame(
  gamepad: GamepadSnapshot | null = null
): ControlInputFrame {
  return {
    gamepad,
    pressedKeys: new Set(),
    onScreen: new Map(),
  }
}

function isControlInputFrame(
  input: ControlInputFrame | GamepadSnapshot | null
): input is ControlInputFrame {
  return input !== null && "pressedKeys" in input && "onScreen" in input
}

export function toInputFrame(
  input: ControlInputFrame | GamepadSnapshot | null
): ControlInputFrame {
  if (isControlInputFrame(input)) {
    return input
  }
  return createEmptyInputFrame(input)
}

export interface ControlLiveFeedback {
  readonly controlId: string
  readonly label: string
  readonly value: number
  readonly secondaryValue?: number
  readonly active: boolean
}

export interface CaptureBaseline {
  readonly axes: readonly number[]
  readonly buttons: readonly number[]
}

export const DEFAULT_MOTOR_MAX_SPEED = 1000
export const DIGITAL_RAMP_MS = 300
const DIGITAL_RAMP_INITIAL_FLOOR = 0.15

export interface DigitalRampState {
  readonly value: number
  readonly lastAt: number
}

export function isDigitalContinuousInput(
  control: SpeedControl | DifferentialControl
): boolean {
  const source = getControlInputSource(control)
  if (source === "keyboard") {
    return true
  }
  return (
    control.type === "speed" &&
    source === "gamepad" &&
    control.inputMode === "buttons"
  )
}

export function stepDigitalRamp(
  target: number,
  state: DigitalRampState | undefined,
  now: number,
  rampMs = DIGITAL_RAMP_MS
): { value: number; nextState: DigitalRampState } {
  const clampedTarget = clamp(target, -1, 1)
  if (clampedTarget === 0) {
    return { value: 0, nextState: { value: 0, lastAt: now } }
  }
  const prevValue = state ? state.value : 0
  const sameDirection = Math.sign(prevValue) === Math.sign(clampedTarget)
  const startValue = sameDirection ? prevValue : 0
  const dt = state ? Math.max(0, now - state.lastAt) : 0
  const delta = rampMs > 0 ? dt / rampMs : 1
  const nextMagnitude = Math.min(
    Math.abs(clampedTarget),
    Math.max(Math.abs(startValue) + delta, DIGITAL_RAMP_INITIAL_FLOOR)
  )
  const value = Math.sign(clampedTarget) * nextMagnitude
  return { value, nextState: { value, lastAt: now } }
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function resolveMotorSpeedDegPerSec(
  percent: number,
  motorMaxSpeed: number | null | undefined
): number {
  const maxSpeed =
    motorMaxSpeed && motorMaxSpeed > 0 ? motorMaxSpeed : DEFAULT_MOTOR_MAX_SPEED
  return Math.round((clamp(percent, -100, 100) / 100) * maxSpeed)
}

export function applyDeadzoneAndCurve(
  raw: number,
  deadzone: number,
  curve: ResponseCurve
): number {
  const dz = clamp(deadzone, 0, 0.9)
  const abs = Math.abs(raw)
  if (abs <= dz) {
    return 0
  }
  const normalized = clamp((abs - dz) / (1 - dz), 0, 1)
  const shaped = curve === "exponential" ? normalized * normalized : normalized
  return Math.sign(raw) * shaped
}

export function readInputValue(
  gamepad: GamepadSnapshot | null,
  input?: GamepadInputSource
): number {
  if (!gamepad || !input) {
    return 0
  }
  if (input.kind === "axis") {
    const raw = gamepad.axes[input.index] ?? 0
    return input.inverted ? -raw : raw
  }
  const btn = gamepad.buttons[input.index]
  if (!btn) {
    return 0
  }
  return btn.value > 0 ? btn.value : btn.pressed ? 1 : 0
}

export function readKeyboardKeyValue(
  pressedKeys: ReadonlySet<string>,
  binding?: KeyboardKeyBinding
): number {
  if (!binding?.code) {
    return 0
  }
  return pressedKeys.has(binding.code) ? 1 : 0
}

export function resolveSpeedRawInput(
  control: SpeedControl,
  frame: ControlInputFrame
): number {
  const source = getControlInputSource(control)
  if (source === "keyboard") {
    const pos = readKeyboardKeyValue(
      frame.pressedKeys,
      control.keyboardPositive
    )
    const neg = readKeyboardKeyValue(
      frame.pressedKeys,
      control.keyboardNegative
    )
    return pos - neg
  }
  if (source === "on-screen") {
    return clamp(frame.onScreen.get(control.id)?.primary ?? 0, -1, 1)
  }
  if (control.inputMode === "axis") {
    return readInputValue(frame.gamepad, control.axisInput)
  }
  const pos = readInputValue(frame.gamepad, control.positiveInput)
  const neg = readInputValue(frame.gamepad, control.negativeInput)
  return pos - neg
}

export function evaluateSpeedValue(
  control: SpeedControl,
  raw: number
): { normalized: number; output: number } {
  const source = getControlInputSource(control)
  const deadzone = source === "gamepad" ? control.deadzone : 0
  const curve = isDigitalContinuousInput(control) ? "linear" : control.curve
  const normalized = applyDeadzoneAndCurve(raw, deadzone, curve)
  const limit = clamp(control.maxSpeed, 0, 100)
  return {
    normalized,
    output: Math.round(normalized * limit),
  }
}

export function evaluateSpeedControl(
  control: SpeedControl,
  input: ControlInputFrame | GamepadSnapshot | null
): { normalized: number; output: number } {
  const frame = toInputFrame(input)
  return evaluateSpeedValue(control, resolveSpeedRawInput(control, frame))
}

export function resolveServoRawInput(
  control: ServoControl,
  frame: ControlInputFrame
): number {
  const source = getControlInputSource(control)
  if (source === "keyboard") {
    const pos = readKeyboardKeyValue(
      frame.pressedKeys,
      control.keyboardPositive
    )
    const neg = readKeyboardKeyValue(
      frame.pressedKeys,
      control.keyboardNegative
    )
    return pos - neg
  }
  if (source === "on-screen") {
    return clamp(frame.onScreen.get(control.id)?.primary ?? 0, -1, 1)
  }
  return readInputValue(frame.gamepad, control.axisInput)
}

export function evaluateServoValue(
  control: ServoControl,
  raw: number
): { normalized: number; targetAngle: number } {
  const source = getControlInputSource(control)
  const deadzone = source === "gamepad" ? control.deadzone : 0
  const normalized = applyDeadzoneAndCurve(raw, deadzone, "linear")
  const targetAngle = Math.round(
    control.centerOffset + normalized * control.maxAngle
  )
  return { normalized, targetAngle }
}

export function evaluateServoControl(
  control: ServoControl,
  input: ControlInputFrame | GamepadSnapshot | null
): { normalized: number; targetAngle: number } {
  const frame = toInputFrame(input)
  return evaluateServoValue(control, resolveServoRawInput(control, frame))
}

export function resolveDifferentialRawInputs(
  control: DifferentialControl,
  frame: ControlInputFrame
): { primary: number; secondary: number } {
  const source = getControlInputSource(control)
  if (source === "keyboard") {
    if (control.driveStyle === "arcade") {
      const throttle =
        readKeyboardKeyValue(frame.pressedKeys, control.keyboardForward) -
        readKeyboardKeyValue(frame.pressedKeys, control.keyboardBackward)
      const turn =
        readKeyboardKeyValue(frame.pressedKeys, control.keyboardTurnRight) -
        readKeyboardKeyValue(frame.pressedKeys, control.keyboardTurnLeft)
      return { primary: throttle, secondary: turn }
    }
    const left =
      readKeyboardKeyValue(frame.pressedKeys, control.keyboardLeftForward) -
      readKeyboardKeyValue(frame.pressedKeys, control.keyboardLeftBackward)
    const right =
      readKeyboardKeyValue(frame.pressedKeys, control.keyboardRightForward) -
      readKeyboardKeyValue(frame.pressedKeys, control.keyboardRightBackward)
    return { primary: left, secondary: right }
  }
  if (source === "on-screen") {
    const state = frame.onScreen.get(control.id)
    return {
      primary: clamp(state?.primary ?? 0, -1, 1),
      secondary: clamp(state?.secondary ?? 0, -1, 1),
    }
  }
  if (control.driveStyle === "arcade") {
    return {
      primary: readInputValue(frame.gamepad, control.throttleInput),
      secondary: readInputValue(frame.gamepad, control.turnInput),
    }
  }
  return {
    primary: readInputValue(frame.gamepad, control.leftInput),
    secondary: readInputValue(frame.gamepad, control.rightInput),
  }
}

export function evaluateDifferentialValues(
  control: DifferentialControl,
  primary: number,
  secondary: number
): {
  leftNormalized: number
  rightNormalized: number
  leftSpeed: number
  rightSpeed: number
} {
  const source = getControlInputSource(control)
  const deadzone = source === "gamepad" ? control.deadzone : 0
  const curve = isDigitalContinuousInput(control) ? "linear" : control.curve
  let leftRaw = 0
  let rightRaw = 0

  if (control.driveStyle === "arcade") {
    const throttle = applyDeadzoneAndCurve(primary, deadzone, curve)
    const turn =
      applyDeadzoneAndCurve(secondary, deadzone, curve) * control.turnRate
    leftRaw = clamp(throttle + turn, -1, 1)
    rightRaw = clamp(throttle - turn, -1, 1)
  } else {
    leftRaw = applyDeadzoneAndCurve(primary, deadzone, curve)
    rightRaw = applyDeadzoneAndCurve(secondary, deadzone, curve)
  }

  const limit = clamp(control.maxSpeed, 0, 100)
  return {
    leftNormalized: leftRaw,
    rightNormalized: rightRaw,
    leftSpeed: Math.round(leftRaw * limit),
    rightSpeed: Math.round(rightRaw * limit),
  }
}

export function evaluateDifferentialControl(
  control: DifferentialControl,
  input: ControlInputFrame | GamepadSnapshot | null
): {
  leftNormalized: number
  rightNormalized: number
  leftSpeed: number
  rightSpeed: number
} {
  const frame = toInputFrame(input)
  const { primary, secondary } = resolveDifferentialRawInputs(control, frame)
  return evaluateDifferentialValues(control, primary, secondary)
}

export interface TwoPositionRuntimeState {
  extended: boolean
  prevTogglePressed: boolean
  prevExtendedPressed: boolean
  prevCollapsedPressed: boolean
  prevAxisZone: -1 | 0 | 1
  prevTriggerPrimary: number
  prevTriggerSecondary: number
}

export function createTwoPositionRuntimeState(): TwoPositionRuntimeState {
  return {
    extended: false,
    prevTogglePressed: false,
    prevExtendedPressed: false,
    prevCollapsedPressed: false,
    prevAxisZone: 0,
    prevTriggerPrimary: 0,
    prevTriggerSecondary: 0,
  }
}

export function evaluateTwoPositionControl(
  control: TwoPositionControl,
  input: ControlInputFrame | GamepadSnapshot | null,
  state: TwoPositionRuntimeState
): { triggered: boolean; extended: boolean } {
  const frame = toInputFrame(input)
  const source = getControlInputSource(control)
  let triggered = false
  let nextExtended = state.extended

  if (source === "on-screen") {
    const onScreen = frame.onScreen.get(control.id)
    const primaryCount = onScreen?.triggerPrimary ?? 0
    const secondaryCount = onScreen?.triggerSecondary ?? 0
    if (control.inputMode === "single-button") {
      if (primaryCount > state.prevTriggerPrimary) {
        nextExtended = !state.extended
        triggered = true
      }
    } else {
      if (primaryCount > state.prevTriggerPrimary) {
        nextExtended = true
        triggered = true
      } else if (secondaryCount > state.prevTriggerSecondary) {
        nextExtended = false
        triggered = true
      }
    }
    state.prevTriggerPrimary = primaryCount
    state.prevTriggerSecondary = secondaryCount
    state.extended = nextExtended
    return { triggered, extended: nextExtended }
  }

  if (source === "keyboard") {
    if (control.inputMode === "two-buttons") {
      const extPressed =
        readKeyboardKeyValue(frame.pressedKeys, control.keyboardExtended) > 0.5
      const colPressed =
        readKeyboardKeyValue(frame.pressedKeys, control.keyboardCollapsed) > 0.5
      if (extPressed && !state.prevExtendedPressed) {
        nextExtended = true
        triggered = true
      } else if (colPressed && !state.prevCollapsedPressed) {
        nextExtended = false
        triggered = true
      }
      state.prevExtendedPressed = extPressed
      state.prevCollapsedPressed = colPressed
    } else {
      const pressed =
        readKeyboardKeyValue(frame.pressedKeys, control.keyboardToggle) > 0.5
      if (pressed && !state.prevTogglePressed) {
        nextExtended = !state.extended
        triggered = true
      }
      state.prevTogglePressed = pressed
    }
    state.extended = nextExtended
    return { triggered, extended: nextExtended }
  }

  if (control.inputMode === "single-button") {
    const pressed = readInputValue(frame.gamepad, control.toggleInput) > 0.5
    if (pressed && !state.prevTogglePressed) {
      nextExtended = !state.extended
      triggered = true
    }
    state.prevTogglePressed = pressed
  } else if (control.inputMode === "two-buttons") {
    const extPressed =
      readInputValue(frame.gamepad, control.extendedInput) > 0.5
    const colPressed =
      readInputValue(frame.gamepad, control.collapsedInput) > 0.5
    if (extPressed && !state.prevExtendedPressed) {
      nextExtended = true
      triggered = true
    } else if (colPressed && !state.prevCollapsedPressed) {
      nextExtended = false
      triggered = true
    }
    state.prevExtendedPressed = extPressed
    state.prevCollapsedPressed = colPressed
  } else {
    const val = readInputValue(frame.gamepad, control.axisInput)
    const zone: -1 | 0 | 1 = val > 0.65 ? 1 : val < -0.65 ? -1 : 0
    if (zone === 1 && state.prevAxisZone !== 1) {
      nextExtended = true
      triggered = true
    } else if (zone === -1 && state.prevAxisZone !== -1) {
      nextExtended = false
      triggered = true
    }
    state.prevAxisZone = zone
  }

  state.extended = nextExtended
  return { triggered, extended: nextExtended }
}

export interface StepperRuntimeState {
  prevUpPressed: boolean
  prevDownPressed: boolean
  prevTriggerPrimary: number
  prevTriggerSecondary: number
}

export function createStepperRuntimeState(): StepperRuntimeState {
  return {
    prevUpPressed: false,
    prevDownPressed: false,
    prevTriggerPrimary: 0,
    prevTriggerSecondary: 0,
  }
}

export function evaluateStepperControl(
  control: StepperControl,
  input: ControlInputFrame | GamepadSnapshot | null,
  state: StepperRuntimeState
): number | null {
  const frame = toInputFrame(input)
  const source = getControlInputSource(control)

  if (source === "on-screen") {
    const onScreen = frame.onScreen.get(control.id)
    const primaryCount = onScreen?.triggerPrimary ?? 0
    const secondaryCount = onScreen?.triggerSecondary ?? 0
    let delta: number | null = null
    if (primaryCount > state.prevTriggerPrimary) {
      delta = control.stepAngle
    } else if (
      control.inputMode === "two-buttons" &&
      secondaryCount > state.prevTriggerSecondary
    ) {
      delta = -control.stepAngle
    }
    state.prevTriggerPrimary = primaryCount
    state.prevTriggerSecondary = secondaryCount
    return delta
  }

  const upPressed =
    source === "keyboard"
      ? readKeyboardKeyValue(frame.pressedKeys, control.keyboardStepUp) > 0.5
      : readInputValue(frame.gamepad, control.stepUpInput) > 0.5
  const downPressed =
    control.inputMode === "two-buttons"
      ? source === "keyboard"
        ? readKeyboardKeyValue(frame.pressedKeys, control.keyboardStepDown) >
          0.5
        : readInputValue(frame.gamepad, control.stepDownInput) > 0.5
      : false

  let delta: number | null = null
  if (upPressed && !state.prevUpPressed) {
    delta = control.stepAngle
  } else if (downPressed && !state.prevDownPressed) {
    delta = -control.stepAngle
  }

  state.prevUpPressed = upPressed
  state.prevDownPressed = downPressed
  return delta
}

export function snapshotGamepads(): GamepadSnapshot[] {
  if (
    typeof navigator === "undefined" ||
    typeof navigator.getGamepads !== "function"
  ) {
    return []
  }
  const raw = navigator.getGamepads()
  const out: GamepadSnapshot[] = []
  for (const gp of raw) {
    if (!gp || !gp.connected) {
      continue
    }
    out.push({
      index: gp.index,
      id: gp.id || `Gamepad ${gp.index + 1}`,
      mapping: gp.mapping || "unknown",
      axes: Array.from(gp.axes),
      buttons: Array.from(gp.buttons, (b) => ({
        pressed: b.pressed,
        value: b.value,
      })),
    })
  }
  return out
}

export function captureBaseline(gamepad: GamepadSnapshot): CaptureBaseline {
  return {
    axes: [...gamepad.axes],
    buttons: gamepad.buttons.map((b) => b.value),
  }
}

export function detectCapturedInput(
  gamepad: GamepadSnapshot,
  baseline: CaptureBaseline,
  allowedKinds: readonly ("axis" | "button")[]
): GamepadInputSource | null {
  if (allowedKinds.includes("button")) {
    for (let i = 0; i < gamepad.buttons.length; i++) {
      const current = gamepad.buttons[i]?.value ?? 0
      const base = baseline.buttons[i] ?? 0
      if (current > 0.55 && base < 0.3) {
        return { kind: "button", index: i }
      }
    }
  }

  if (allowedKinds.includes("axis")) {
    let bestIndex = -1
    let bestDelta = 0.55
    for (let i = 0; i < gamepad.axes.length; i++) {
      const current = gamepad.axes[i] ?? 0
      const base = baseline.axes[i] ?? 0
      const delta = Math.abs(current - base)
      if (delta > bestDelta) {
        bestDelta = delta
        bestIndex = i
      }
    }
    if (bestIndex !== -1) {
      return { kind: "axis", index: bestIndex, inverted: false }
    }
  }

  return null
}

function resolveMotor(
  hubsById: ReadonlyMap<string, HubEntry>,
  target: MotorTarget
): Motor | null {
  const entry = hubsById.get(target.hubId)
  if (!entry || entry.snapshot.connectionState !== "connected") {
    return null
  }
  if (!entry.snapshot.motors[target.port]) {
    return null
  }
  return entry.hub.motor(target.port)
}

interface LastMotorCommand {
  kind: "run" | "dc" | "track" | "stop"
  value: number
  sentAt: number
}

type MotorTickIntent =
  | {
      readonly kind: "continuous"
      readonly target: MotorTarget
      readonly mode: "run" | "dc"
      readonly value: number
      readonly stopMode: StopModeName
      readonly active: boolean
    }
  | {
      readonly kind: "track"
      readonly target: MotorTarget
      readonly targetAngle: number
      readonly active: boolean
    }
  | {
      readonly kind: "oneshot"
      readonly target: MotorTarget
      readonly execute: (motor: Motor) => void
    }

interface MotorIntentSlot {
  active?: MotorTickIntent
  neutral?: MotorTickIntent
}

/**
 * Stateful execution engine for an active control profile across all input sources.
 * Keeps BLE traffic coalesced (~25 Hz), resolves multiple controls targeting the
 * same motor cleanly (active input wins, neutral yields), and handles edge-triggered
 * controls plus emergency stop failsafes.
 */
export class GamepadDriveEngine {
  private readonly twoPositionStates = new Map<
    string,
    TwoPositionRuntimeState
  >()
  private readonly stepperStates = new Map<string, StepperRuntimeState>()
  private readonly rampStates = new Map<string, DigitalRampState>()
  private readonly lastCommands = new Map<string, LastMotorCommand>()
  private readonly minIntervalMs: number

  constructor(minIntervalMs = 40) {
    this.minIntervalMs = minIntervalMs
  }

  reset(): void {
    this.twoPositionStates.clear()
    this.stepperStates.clear()
    this.rampStates.clear()
    this.lastCommands.clear()
  }

  private applyRamp(key: string, target: number, now: number): number {
    const { value, nextState } = stepDigitalRamp(
      target,
      this.rampStates.get(key),
      now
    )
    this.rampStates.set(key, nextState)
    return value
  }

  getTwoPositionExtended(controlId: string): boolean {
    return this.twoPositionStates.get(controlId)?.extended ?? false
  }

  stopProfileMotors(
    controls: readonly GamepadControl[],
    hubs: readonly HubEntry[],
    mode: StopModeName = "brake"
  ): void {
    const hubsById = new Map(hubs.map((h) => [h.id, h]))
    const stopped = new Set<string>()
    for (const control of controls) {
      for (const target of getControlTargets(control)) {
        const key = `${target.hubId}:${target.port}`
        if (stopped.has(key)) {
          continue
        }
        stopped.add(key)
        const motor = resolveMotor(hubsById, target)
        if (motor) {
          void motor.stop(mode).catch(() => {})
        }
      }
    }
    this.lastCommands.clear()
  }

  tick(
    input: ControlInputFrame | GamepadSnapshot | null,
    controls: readonly GamepadControl[],
    hubs: readonly HubEntry[],
    now = Date.now()
  ): Map<string, ControlLiveFeedback> {
    const frame = toInputFrame(input)
    const hubsById = new Map(hubs.map((h) => [h.id, h]))
    const feedback = new Map<string, ControlLiveFeedback>()
    const motorIntents = new Map<string, MotorIntentSlot>()

    const recordIntent = (intent: MotorTickIntent) => {
      const key = `${intent.target.hubId}:${intent.target.port}`
      const slot = motorIntents.get(key) ?? {}
      if (intent.kind === "oneshot" || intent.active) {
        slot.active = intent
      } else if (!slot.neutral || intent.kind === "track") {
        slot.neutral = intent
      }
      motorIntents.set(key, slot)
    }

    const hasGamepad = frame.gamepad !== null

    for (const control of controls) {
      if (!isControlReadyToDrive(control, hasGamepad)) {
        continue
      }

      switch (control.type) {
        case "speed": {
          const raw = resolveSpeedRawInput(control, frame)
          const shapedRaw =
            isDigitalContinuousInput(control) && control.curve === "exponential"
              ? this.applyRamp(control.id, raw, now)
              : raw
          const { normalized, output } = evaluateSpeedValue(control, shapedRaw)
          feedback.set(control.id, {
            controlId: control.id,
            label: `${output}%`,
            value: normalized,
            active: output !== 0,
          })
          for (const target of control.targets) {
            if (control.controlMode === "dc") {
              const signed = target.inverted ? -output : output
              recordIntent({
                kind: "continuous",
                target,
                mode: "dc",
                value: signed,
                stopMode: control.stopMode,
                active: signed !== 0,
              })
            } else {
              const motor = resolveMotor(hubsById, target)
              const degPerSec = resolveMotorSpeedDegPerSec(
                output,
                motor?.limits?.speed
              )
              const signed = target.inverted ? -degPerSec : degPerSec
              recordIntent({
                kind: "continuous",
                target,
                mode: "run",
                value: signed,
                stopMode: control.stopMode,
                active: signed !== 0,
              })
            }
          }
          break
        }

        case "servo": {
          const { normalized, targetAngle } = evaluateServoControl(
            control,
            frame
          )
          const active = Math.abs(normalized) > 0
          feedback.set(control.id, {
            controlId: control.id,
            label: `${targetAngle}°`,
            value: normalized,
            active,
          })
          for (const target of control.targets) {
            const signedAngle = target.inverted ? -targetAngle : targetAngle
            recordIntent({
              kind: "track",
              target,
              targetAngle: signedAngle,
              active,
            })
          }
          break
        }

        case "differential": {
          const rawInputs = resolveDifferentialRawInputs(control, frame)
          const useRamp =
            isDigitalContinuousInput(control) && control.curve === "exponential"
          const primary = useRamp
            ? this.applyRamp(`${control.id}:primary`, rawInputs.primary, now)
            : rawInputs.primary
          const secondary = useRamp
            ? this.applyRamp(
                `${control.id}:secondary`,
                rawInputs.secondary,
                now
              )
            : rawInputs.secondary
          const { leftNormalized, rightNormalized, leftSpeed, rightSpeed } =
            evaluateDifferentialValues(control, primary, secondary)
          feedback.set(control.id, {
            controlId: control.id,
            label: `L ${leftSpeed}% · R ${rightSpeed}%`,
            value: leftNormalized,
            secondaryValue: rightNormalized,
            active: leftSpeed !== 0 || rightSpeed !== 0,
          })
          for (const target of control.leftTargets) {
            const motor = resolveMotor(hubsById, target)
            const degPerSec = resolveMotorSpeedDegPerSec(
              leftSpeed,
              motor?.limits?.speed
            )
            const signed = target.inverted ? -degPerSec : degPerSec
            recordIntent({
              kind: "continuous",
              target,
              mode: "run",
              value: signed,
              stopMode: control.stopMode,
              active: signed !== 0,
            })
          }
          for (const target of control.rightTargets) {
            const motor = resolveMotor(hubsById, target)
            const degPerSec = resolveMotorSpeedDegPerSec(
              rightSpeed,
              motor?.limits?.speed
            )
            const signed = target.inverted ? -degPerSec : degPerSec
            recordIntent({
              kind: "continuous",
              target,
              mode: "run",
              value: signed,
              stopMode: control.stopMode,
              active: signed !== 0,
            })
          }
          break
        }

        case "two-position": {
          let state = this.twoPositionStates.get(control.id)
          if (!state) {
            state = createTwoPositionRuntimeState()
            this.twoPositionStates.set(control.id, state)
          }
          const { triggered, extended } = evaluateTwoPositionControl(
            control,
            frame,
            state
          )
          feedback.set(control.id, {
            controlId: control.id,
            label: extended
              ? m.gamepad_control_extended()
              : m.gamepad_control_collapsed(),
            value: extended ? 1 : 0,
            active: extended,
          })
          if (triggered) {
            for (const target of control.targets) {
              recordIntent({
                kind: "oneshot",
                target,
                execute: (motor) => {
                  const speedDeg = resolveMotorSpeedDegPerSec(
                    Math.abs(control.speed),
                    motor.limits?.speed
                  )
                  if (control.mode === "stall") {
                    const dir = extended ? 1 : -1
                    const signedSpeed =
                      (target.inverted ? -dir : dir) * speedDeg
                    void motor
                      .runUntilStalled(signedSpeed, control.stopMode)
                      .catch(() => {})
                  } else {
                    const rawAngle = extended
                      ? control.extendedAngle
                      : control.collapsedAngle
                    const signedAngle = target.inverted ? -rawAngle : rawAngle
                    void motor
                      .runTarget(speedDeg, signedAngle, control.stopMode)
                      .catch(() => {})
                  }
                },
              })
            }
          }
          break
        }

        case "stepper": {
          let state = this.stepperStates.get(control.id)
          if (!state) {
            state = createStepperRuntimeState()
            this.stepperStates.set(control.id, state)
          }
          const delta = evaluateStepperControl(control, frame, state)
          feedback.set(control.id, {
            controlId: control.id,
            label:
              delta !== null
                ? `${delta > 0 ? "+" : ""}${delta}°`
                : m.common_ready(),
            value: delta !== null ? Math.sign(delta) : 0,
            active: delta !== null,
          })
          if (delta !== null) {
            for (const target of control.targets) {
              recordIntent({
                kind: "oneshot",
                target,
                execute: (motor) => {
                  const signedDelta = target.inverted ? -delta : delta
                  const speedDeg = resolveMotorSpeedDegPerSec(
                    Math.abs(control.speed),
                    motor.limits?.speed
                  )
                  void motor
                    .runAngle(speedDeg, signedDelta, control.stopMode)
                    .catch(() => {})
                },
              })
            }
          }
          break
        }
      }
    }

    for (const [key, slot] of motorIntents) {
      const chosen = slot.active ?? slot.neutral
      if (!chosen) continue
      if (chosen.kind === "oneshot") {
        const motor = resolveMotor(hubsById, chosen.target)
        if (motor) {
          this.lastCommands.delete(key)
          chosen.execute(motor)
        }
      } else if (chosen.kind === "track") {
        this.dispatchTrackTarget(
          hubsById,
          chosen.target,
          chosen.targetAngle,
          now
        )
      } else {
        this.dispatchContinuous(
          hubsById,
          chosen.target,
          chosen.mode,
          chosen.value,
          chosen.stopMode,
          now
        )
      }
    }

    return feedback
  }

  private dispatchContinuous(
    hubsById: ReadonlyMap<string, HubEntry>,
    target: MotorTarget,
    kind: "run" | "dc",
    value: number,
    stopMode: StopModeName,
    now: number
  ): void {
    const motor = resolveMotor(hubsById, target)
    if (!motor) {
      return
    }
    const key = `${target.hubId}:${target.port}`
    const prev = this.lastCommands.get(key)

    if (value === 0) {
      if (prev && prev.kind !== "stop") {
        void motor.stop(stopMode).catch(() => {})
        this.lastCommands.set(key, { kind: "stop", value: 0, sentAt: now })
      }
      return
    }

    if (
      prev &&
      prev.kind === kind &&
      Math.abs(prev.value - value) < (kind === "dc" ? 2 : 12) &&
      now - prev.sentAt < 200
    ) {
      return
    }
    if (prev && now - prev.sentAt < this.minIntervalMs) {
      return
    }

    if (kind === "dc") {
      motor.dc(value)
    } else {
      motor.run(value)
    }
    this.lastCommands.set(key, { kind, value, sentAt: now })
  }

  private dispatchTrackTarget(
    hubsById: ReadonlyMap<string, HubEntry>,
    target: MotorTarget,
    targetAngle: number,
    now: number
  ): void {
    const motor = resolveMotor(hubsById, target)
    if (!motor) {
      return
    }
    const key = `${target.hubId}:${target.port}`
    const prev = this.lastCommands.get(key)
    const isExactCenter = targetAngle === 0 && prev?.value !== 0
    if (
      prev &&
      prev.kind === "track" &&
      !isExactCenter &&
      Math.abs(prev.value - targetAngle) < 2
    ) {
      return
    }
    if (prev && !isExactCenter && now - prev.sentAt < this.minIntervalMs) {
      return
    }
    const speed = resolveMotorSpeedDegPerSec(80, motor.limits?.speed)
    motor.runTarget(speed, targetAngle, "hold", { delivery: "coalesce" })
    this.lastCommands.set(key, {
      kind: "track",
      value: targetAngle,
      sentAt: now,
    })
  }
}

export async function calibrateServoCenter(
  motor: Motor,
  speed = 300
): Promise<{ halfRange: number }> {
  await motor.runUntilStalled(-Math.abs(speed), "coast", 50)
  const minAngle = motor.angle
  await motor.runUntilStalled(Math.abs(speed), "coast", 50)
  const maxAngle = motor.angle
  const center = Math.round((minAngle + maxAngle) / 2)
  const halfRange = Math.round(Math.abs(maxAngle - minAngle) / 2)
  await motor.runTarget(Math.abs(speed), center, "hold")
  await motor.resetAngle(0)
  return { halfRange }
}
