import type { Motor, StopModeName } from "@workspace/client"

import { m } from "../../paraglide/messages"
import type { HubEntry } from "../hub-registry"
import {
  getControlTargets,
  type DifferentialControl,
  type GamepadControl,
  type GamepadInputSource,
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
  gamepad: GamepadSnapshot,
  input?: GamepadInputSource
): number {
  if (!input) {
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

export function evaluateSpeedControl(
  control: SpeedControl,
  gamepad: GamepadSnapshot
): { normalized: number; output: number } {
  let raw = 0
  if (control.inputMode === "axis") {
    raw = readInputValue(gamepad, control.axisInput)
  } else {
    const pos = readInputValue(gamepad, control.positiveInput)
    const neg = readInputValue(gamepad, control.negativeInput)
    raw = pos - neg
  }

  const normalized = applyDeadzoneAndCurve(raw, control.deadzone, control.curve)
  const limit = clamp(control.maxSpeed, 0, 100)
  return {
    normalized,
    output: Math.round(normalized * limit),
  }
}

export function evaluateServoControl(
  control: ServoControl,
  gamepad: GamepadSnapshot
): { normalized: number; targetAngle: number } {
  const raw = readInputValue(gamepad, control.axisInput)
  const normalized = applyDeadzoneAndCurve(raw, control.deadzone, "linear")
  const targetAngle = Math.round(
    control.centerOffset + normalized * control.maxAngle
  )
  return { normalized, targetAngle }
}

export function evaluateDifferentialControl(
  control: DifferentialControl,
  gamepad: GamepadSnapshot
): {
  leftNormalized: number
  rightNormalized: number
  leftSpeed: number
  rightSpeed: number
} {
  let leftRaw = 0
  let rightRaw = 0

  if (control.driveStyle === "arcade") {
    const throttle = applyDeadzoneAndCurve(
      readInputValue(gamepad, control.throttleInput),
      control.deadzone,
      control.curve
    )
    const turn =
      applyDeadzoneAndCurve(
        readInputValue(gamepad, control.turnInput),
        control.deadzone,
        control.curve
      ) * control.turnRate
    leftRaw = clamp(throttle + turn, -1, 1)
    rightRaw = clamp(throttle - turn, -1, 1)
  } else {
    leftRaw = applyDeadzoneAndCurve(
      readInputValue(gamepad, control.leftInput),
      control.deadzone,
      control.curve
    )
    rightRaw = applyDeadzoneAndCurve(
      readInputValue(gamepad, control.rightInput),
      control.deadzone,
      control.curve
    )
  }

  const limit = clamp(control.maxSpeed, 0, 100)
  return {
    leftNormalized: leftRaw,
    rightNormalized: rightRaw,
    leftSpeed: Math.round(leftRaw * limit),
    rightSpeed: Math.round(rightRaw * limit),
  }
}

export interface TwoPositionRuntimeState {
  extended: boolean
  prevTogglePressed: boolean
  prevExtendedPressed: boolean
  prevCollapsedPressed: boolean
  prevAxisZone: -1 | 0 | 1
}

export function createTwoPositionRuntimeState(): TwoPositionRuntimeState {
  return {
    extended: false,
    prevTogglePressed: false,
    prevExtendedPressed: false,
    prevCollapsedPressed: false,
    prevAxisZone: 0,
  }
}

export function evaluateTwoPositionControl(
  control: TwoPositionControl,
  gamepad: GamepadSnapshot,
  state: TwoPositionRuntimeState
): { triggered: boolean; extended: boolean } {
  let triggered = false
  let nextExtended = state.extended

  if (control.inputMode === "single-button") {
    const pressed = readInputValue(gamepad, control.toggleInput) > 0.5
    if (pressed && !state.prevTogglePressed) {
      nextExtended = !state.extended
      triggered = true
    }
    state.prevTogglePressed = pressed
  } else if (control.inputMode === "two-buttons") {
    const extPressed = readInputValue(gamepad, control.extendedInput) > 0.5
    const colPressed = readInputValue(gamepad, control.collapsedInput) > 0.5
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
    const val = readInputValue(gamepad, control.axisInput)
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
}

export function createStepperRuntimeState(): StepperRuntimeState {
  return {
    prevUpPressed: false,
    prevDownPressed: false,
  }
}

export function evaluateStepperControl(
  control: StepperControl,
  gamepad: GamepadSnapshot,
  state: StepperRuntimeState
): number | null {
  const upPressed = readInputValue(gamepad, control.stepUpInput) > 0.5
  const downPressed =
    control.inputMode === "two-buttons"
      ? readInputValue(gamepad, control.stepDownInput) > 0.5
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

/**
 * Stateful execution engine for a single active gamepad profile.
 * Keeps BLE traffic coalesced (~25 Hz) and handles edge-triggered controls
 * plus emergency stop failsafes.
 */
export class GamepadDriveEngine {
  private readonly twoPositionStates = new Map<
    string,
    TwoPositionRuntimeState
  >()
  private readonly stepperStates = new Map<string, StepperRuntimeState>()
  private readonly lastCommands = new Map<string, LastMotorCommand>()
  private readonly minIntervalMs: number

  constructor(minIntervalMs = 40) {
    this.minIntervalMs = minIntervalMs
  }

  reset(): void {
    this.twoPositionStates.clear()
    this.stepperStates.clear()
    this.lastCommands.clear()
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
    gamepad: GamepadSnapshot,
    controls: readonly GamepadControl[],
    hubs: readonly HubEntry[],
    now = Date.now()
  ): Map<string, ControlLiveFeedback> {
    const hubsById = new Map(hubs.map((h) => [h.id, h]))
    const feedback = new Map<string, ControlLiveFeedback>()

    for (const control of controls) {
      if (!control.enabled) {
        continue
      }

      switch (control.type) {
        case "speed": {
          const { normalized, output } = evaluateSpeedControl(control, gamepad)
          feedback.set(control.id, {
            controlId: control.id,
            label: `${output}%`,
            value: normalized,
            active: output !== 0,
          })
          for (const target of control.targets) {
            if (control.controlMode === "dc") {
              const signed = target.inverted ? -output : output
              this.dispatchContinuous(
                hubsById,
                target,
                "dc",
                signed,
                control.stopMode,
                now
              )
            } else {
              const motor = resolveMotor(hubsById, target)
              const degPerSec = resolveMotorSpeedDegPerSec(
                output,
                motor?.limits?.speed
              )
              const signed = target.inverted ? -degPerSec : degPerSec
              this.dispatchContinuous(
                hubsById,
                target,
                "run",
                signed,
                control.stopMode,
                now
              )
            }
          }
          break
        }

        case "servo": {
          const { normalized, targetAngle } = evaluateServoControl(
            control,
            gamepad
          )
          feedback.set(control.id, {
            controlId: control.id,
            label: `${targetAngle}°`,
            value: normalized,
            active: Math.abs(normalized) > 0,
          })
          for (const target of control.targets) {
            const signedAngle = target.inverted ? -targetAngle : targetAngle
            this.dispatchTrackTarget(hubsById, target, signedAngle, now)
          }
          break
        }

        case "differential": {
          const { leftNormalized, rightNormalized, leftSpeed, rightSpeed } =
            evaluateDifferentialControl(control, gamepad)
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
            this.dispatchContinuous(
              hubsById,
              target,
              "run",
              signed,
              control.stopMode,
              now
            )
          }
          for (const target of control.rightTargets) {
            const motor = resolveMotor(hubsById, target)
            const degPerSec = resolveMotorSpeedDegPerSec(
              rightSpeed,
              motor?.limits?.speed
            )
            const signed = target.inverted ? -degPerSec : degPerSec
            this.dispatchContinuous(
              hubsById,
              target,
              "run",
              signed,
              control.stopMode,
              now
            )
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
            gamepad,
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
              const motor = resolveMotor(hubsById, target)
              if (!motor) {
                continue
              }
              const speedDeg = resolveMotorSpeedDegPerSec(
                Math.abs(control.speed),
                motor.limits?.speed
              )
              if (control.mode === "stall") {
                const dir = extended ? 1 : -1
                const signedSpeed = (target.inverted ? -dir : dir) * speedDeg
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
          const delta = evaluateStepperControl(control, gamepad, state)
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
              const motor = resolveMotor(hubsById, target)
              if (!motor) {
                continue
              }
              const signedDelta = target.inverted ? -delta : delta
              const speedDeg = resolveMotorSpeedDegPerSec(
                Math.abs(control.speed),
                motor.limits?.speed
              )
              void motor
                .runAngle(speedDeg, signedDelta, control.stopMode)
                .catch(() => {})
            }
          }
          break
        }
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
    if (
      prev &&
      prev.kind === "track" &&
      Math.abs(prev.value - targetAngle) < 2
    ) {
      return
    }
    if (prev && now - prev.sentAt < this.minIntervalMs) {
      return
    }
    motor.trackTarget(targetAngle)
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
