import { useEffect, useRef, useState } from "react"
import { Button } from "@workspace/ui/components/button"
import { Joystick } from "@workspace/ui/components/joystick"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@workspace/ui/components/segmented-control"
import { Slider } from "@workspace/ui/components/slider"
import { SteeringDial } from "@workspace/ui/components/steering-dial"
import { Text } from "@workspace/ui/components/text"
import { Toggle } from "@workspace/ui/components/toggle"
import { cn } from "@workspace/ui/lib/utils"
import { RotateCcwIcon, RotateCwIcon } from "lucide-react"

import type { ControlLiveFeedback } from "../lib/gamepad/engine"
import type { GamepadControl } from "../lib/gamepad/types"
import { m } from "../paraglide/messages"

export interface OnScreenControlWidgetProps {
  control: GamepadControl
  feedback?: ControlLiveFeedback
  onValuesChange: (primary: number, secondary?: number) => void
  onTrigger: (channel: "primary" | "secondary") => void
  onClear: () => void
}

function formatSignedPercent(percent: number): string {
  const rounded = Math.round(percent)
  if (rounded === 0) return "0%"
  return rounded > 0 ? `+${rounded}%` : `${rounded}%`
}

function ThrottleFaderConsole({
  ariaLabel,
  leftLabel,
  centerLabel,
  rightLabel,
  onChange,
  onRelease,
}: {
  ariaLabel: string
  leftLabel: string
  centerLabel: string
  rightLabel: string
  onChange: (value: number) => void
  onRelease: () => void
}) {
  const [percent, setPercent] = useState(0)
  const onReleaseRef = useRef(onRelease)
  onReleaseRef.current = onRelease

  useEffect(() => {
    return () => {
      onReleaseRef.current()
    }
  }, [])

  function handleSliderChange(values: number[]) {
    const next = values[0] ?? 0
    setPercent(next)
    if (next === 0) {
      onRelease()
    } else {
      onChange(next / 100)
    }
  }

  function handleSliderCommit(values: number[]) {
    const next = values[0] ?? 0
    setPercent(next)
    if (next === 0) {
      onRelease()
    }
  }

  const segmentsPerSide = 8
  const litSegments = Math.round((Math.abs(percent) / 100) * segmentsPerSide)

  return (
    <div className="instrument-screen flex flex-col gap-2 rounded-lg p-3 select-none">
      <div className="flex items-center justify-between gap-2 font-mono text-xs tabular-nums">
        <span
          className={cn(
            "flex items-center gap-1 font-semibold transition-colors",
            percent < 0 ? "text-primary" : "text-foreground"
          )}
        >
          <span aria-hidden="true">◀</span>
          {leftLabel}
        </span>
        <span
          className={cn(
            "rounded-sm border px-2 py-0.5 font-semibold",
            percent !== 0
              ? "border-primary/50 bg-primary/15 text-primary"
              : "border-border bg-card text-foreground"
          )}
        >
          {formatSignedPercent(percent)}
        </span>
        <span
          className={cn(
            "flex items-center gap-1 font-semibold transition-colors",
            percent > 0 ? "text-primary" : "text-foreground"
          )}
        >
          {rightLabel}
          <span aria-hidden="true">▶</span>
        </span>
      </div>

      {/* Bidirectional segmented LED power bar */}
      <div
        aria-hidden="true"
        className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 px-0.5"
      >
        <div className="flex flex-row-reverse gap-1">
          {Array.from({ length: segmentsPerSide }, (_, index) => {
            const lit = percent < 0 && index < litSegments
            return (
              <span
                key={`rev-${index}`}
                className={cn(
                  "h-2 flex-1 rounded-[2px] border transition-colors",
                  lit
                    ? "border-primary bg-primary"
                    : "border-border/70 bg-secondary/70"
                )}
              />
            )
          })}
        </div>
        <span className="h-3 w-0.5 rounded-full bg-foreground/40" />
        <div className="flex gap-1">
          {Array.from({ length: segmentsPerSide }, (_, index) => {
            const lit = percent > 0 && index < litSegments
            return (
              <span
                key={`fwd-${index}`}
                className={cn(
                  "h-2 flex-1 rounded-[2px] border transition-colors",
                  lit
                    ? "border-primary bg-primary"
                    : "border-border/70 bg-secondary/70"
                )}
              />
            )
          })}
        </div>
      </div>

      <Slider
        variant="fader"
        min={-100}
        max={100}
        step={1}
        value={[percent]}
        sticky
        stickyValue={0}
        origin={0}
        thumbLabel={ariaLabel}
        onValueChange={handleSliderChange}
        onValueCommit={handleSliderCommit}
      />

      <div className="flex items-center justify-between px-0.5 font-mono text-xs font-medium text-foreground tabular-nums">
        <span>-100%</span>
        <span>-50%</span>
        <span className="font-semibold">{centerLabel}</span>
        <span>+50%</span>
        <span>+100%</span>
      </div>
    </div>
  )
}

function TankChassisSchematic({
  left,
  right,
}: {
  left: number
  right: number
}) {
  const leftActive = Math.abs(left) > 2
  const rightActive = Math.abs(right) > 2
  const yaw = left - right
  const turning = Math.abs(yaw) > 15

  const renderChevrons = (x: number, speed: number) => {
    const active = Math.abs(speed) > 2
    const forward = speed >= 0
    return [-18, 0, 18].map((dy) => {
      const y = 50 + dy
      const d = forward
        ? `M ${x - 5} ${y + 3} L ${x} ${y - 3} L ${x + 5} ${y + 3}`
        : `M ${x - 5} ${y - 3} L ${x} ${y + 3} L ${x + 5} ${y - 3}`
      return (
        <path
          key={dy}
          d={d}
          fill="none"
          stroke={active ? "var(--primary)" : "var(--foreground)"}
          strokeOpacity={active ? 1 : 0.3}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )
    })
  }

  return (
    <svg viewBox="0 0 92 100" className="h-28 w-24 shrink-0" aria-hidden="true">
      {/* Left caterpillar tread */}
      <rect
        x="6"
        y="12"
        width="20"
        height="76"
        rx="6"
        fill="var(--well-bg)"
        stroke={leftActive ? "var(--primary)" : "var(--border)"}
        strokeWidth={leftActive ? 1.8 : 1.3}
      />
      {renderChevrons(16, left)}

      {/* Right caterpillar tread */}
      <rect
        x="66"
        y="12"
        width="20"
        height="76"
        rx="6"
        fill="var(--well-bg)"
        stroke={rightActive ? "var(--primary)" : "var(--border)"}
        strokeWidth={rightActive ? 1.8 : 1.3}
      />
      {renderChevrons(76, right)}

      {/* Center Technic chassis frame */}
      <rect
        x="28"
        y="24"
        width="36"
        height="52"
        rx="5"
        fill="var(--card)"
        stroke="var(--border)"
        strokeWidth="1.3"
      />
      {/* Axle crossbars */}
      <line
        x1="26"
        y1="34"
        x2="66"
        y2="34"
        stroke="var(--border)"
        strokeWidth="2"
      />
      <line
        x1="26"
        y1="66"
        x2="66"
        y2="66"
        stroke="var(--border)"
        strokeWidth="2"
      />

      {/* Live heading / turn indicator */}
      {turning ? (
        <path
          d={
            yaw > 0
              ? "M 38 56 A 10 10 0 0 1 54 46"
              : "M 54 56 A 10 10 0 0 0 38 46"
          }
          fill="none"
          stroke="var(--primary)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      ) : leftActive || rightActive ? (
        <path
          d={
            left + right >= 0
              ? "M 46 58 V 42 M 41 47 L 46 42 L 51 47"
              : "M 46 42 V 58 M 41 53 L 46 58 L 51 53"
          }
          fill="none"
          stroke="var(--primary)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <circle
          cx="46"
          cy="50"
          r="4"
          fill="var(--secondary)"
          stroke="var(--border)"
          strokeWidth="1.2"
        />
      )}
    </svg>
  )
}

function TankDriveConsole({
  name,
  onValuesChange,
  onClear,
}: {
  name: string
  onValuesChange: (left: number, right: number) => void
  onClear: () => void
}) {
  const [leftPct, setLeftPct] = useState(0)
  const [rightPct, setRightPct] = useState(0)
  const valuesRef = useRef({ left: 0, right: 0 })
  const onClearRef = useRef(onClear)
  onClearRef.current = onClear

  useEffect(() => {
    return () => {
      valuesRef.current = { left: 0, right: 0 }
      onClearRef.current()
    }
  }, [])

  function updateLeft(values: number[]) {
    const pct = values[0] ?? 0
    setLeftPct(pct)
    valuesRef.current.left = pct / 100
    if (valuesRef.current.left === 0 && valuesRef.current.right === 0) {
      onClear()
    } else {
      onValuesChange(valuesRef.current.left, valuesRef.current.right)
    }
  }

  function updateRight(values: number[]) {
    const pct = values[0] ?? 0
    setRightPct(pct)
    valuesRef.current.right = pct / 100
    if (valuesRef.current.left === 0 && valuesRef.current.right === 0) {
      onClear()
    } else {
      onValuesChange(valuesRef.current.left, valuesRef.current.right)
    }
  }

  return (
    <div className="instrument-screen flex items-center justify-center gap-4 rounded-lg px-4 py-3 select-none">
      <div className="flex flex-col items-center gap-1.5">
        <div className="flex items-center gap-1 font-mono text-xs tabular-nums">
          <Text variant="mono" weight="semibold" className="text-xs">
            {m.controls_on_screen_left()}
          </Text>
          <span
            className={cn(
              "font-semibold",
              leftPct !== 0 ? "text-primary" : "text-foreground"
            )}
          >
            {formatSignedPercent(leftPct)}
          </span>
        </div>
        <div className="h-40 py-1">
          <Slider
            variant="fader"
            orientation="vertical"
            min={-100}
            max={100}
            step={1}
            value={[leftPct]}
            sticky
            stickyValue={0}
            origin={0}
            thumbLabel={m.controls_on_screen_left_slider_aria({ name })}
            onValueChange={updateLeft}
            onValueCommit={updateLeft}
          />
        </div>
      </div>

      <TankChassisSchematic left={leftPct} right={rightPct} />

      <div className="flex flex-col items-center gap-1.5">
        <div className="flex items-center gap-1 font-mono text-xs tabular-nums">
          <Text variant="mono" weight="semibold" className="text-xs">
            {m.controls_on_screen_right()}
          </Text>
          <span
            className={cn(
              "font-semibold",
              rightPct !== 0 ? "text-primary" : "text-foreground"
            )}
          >
            {formatSignedPercent(rightPct)}
          </span>
        </div>
        <div className="h-40 py-1">
          <Slider
            variant="fader"
            orientation="vertical"
            min={-100}
            max={100}
            step={1}
            value={[rightPct]}
            sticky
            stickyValue={0}
            origin={0}
            thumbLabel={m.controls_on_screen_right_slider_aria({ name })}
            onValueChange={updateRight}
            onValueCommit={updateRight}
          />
        </div>
      </div>
    </div>
  )
}

function LinearActuatorSchematic({ extended }: { extended: boolean }) {
  const rodExtend = extended ? 44 : 0
  return (
    <svg
      viewBox="0 0 220 44"
      className="h-11 w-full"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      {/* Rear Technic mounting eye */}
      <circle
        cx="16"
        cy="22"
        r="9"
        fill="var(--secondary)"
        stroke="var(--border)"
        strokeWidth="1.5"
      />
      <circle
        cx="16"
        cy="22"
        r="3.5"
        fill="var(--well-bg)"
        stroke="var(--foreground)"
        strokeOpacity="0.4"
        strokeWidth="1.1"
      />

      {/* Sliding piston rod + front clevis (drawn behind cylinder so it telescopes smoothly out of the housing) */}
      <g
        style={{
          transform: `translateX(${rodExtend}px)`,
          transition: "transform 200ms ease-out",
        }}
      >
        <rect
          x="76"
          y="17"
          width="82"
          height="10"
          rx="2"
          fill="var(--secondary)"
          stroke="var(--foreground)"
          strokeOpacity="0.4"
          strokeWidth="1.2"
        />
        <line
          x1="80"
          y1="20.5"
          x2="150"
          y2="20.5"
          stroke="var(--card)"
          strokeOpacity="0.65"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <circle
          cx="158"
          cy="22"
          r="9"
          fill={extended ? "var(--primary)" : "var(--card)"}
          stroke={extended ? "var(--primary)" : "var(--border)"}
          strokeWidth="1.6"
        />
        <circle
          cx="158"
          cy="22"
          r="3.5"
          fill={extended ? "var(--primary-foreground)" : "var(--well-bg)"}
        />
      </g>

      {/* Front cylinder gland collar */}
      <rect
        x="118"
        y="13"
        width="8"
        height="18"
        rx="2"
        fill="var(--secondary)"
        stroke="var(--border)"
        strokeWidth="1.3"
      />

      {/* Actuator cylinder housing */}
      <rect
        x="24"
        y="9"
        width="96"
        height="26"
        rx="4"
        fill="var(--card)"
        stroke={extended ? "var(--primary)" : "var(--border)"}
        strokeOpacity={extended ? 0.75 : 1}
        strokeWidth="1.5"
      />
      {/* Cooling / grip ribs on cylinder */}
      {[40, 50, 60, 70].map((rx) => (
        <line
          key={rx}
          x1={rx}
          y1="13"
          x2={rx}
          y2="31"
          stroke="var(--border)"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      ))}

      {/* Status LED pip on cylinder */}
      <circle
        cx="100"
        cy="22"
        r="4"
        fill={extended ? "var(--primary)" : "var(--well-bg)"}
        stroke={extended ? "var(--primary)" : "var(--border)"}
        strokeWidth="1.3"
      />
    </svg>
  )
}

function ActuatorSwitchConsole({
  name,
  singleButton,
  extended,
  onTrigger,
}: {
  name: string
  singleButton: boolean
  extended: boolean
  onTrigger: (channel: "primary" | "secondary") => void
}) {
  if (singleButton) {
    return (
      <div className="instrument-screen flex flex-col rounded-lg p-2 select-none">
        <Toggle
          pressed={extended}
          onPressedChange={() => onTrigger("primary")}
          aria-label={m.controls_on_screen_position_aria({ name })}
          className="tactile-cap flex h-auto w-full flex-col items-stretch gap-2.5 px-3 py-2.5 text-sm font-medium"
        >
          <LinearActuatorSchematic extended={extended} />
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className={cn(
                  "size-2.5 rounded-full border transition-colors",
                  extended
                    ? "border-primary bg-primary"
                    : "border-border bg-secondary"
                )}
              />
              {m.controls_on_screen_toggle_button()}
            </span>
            <span className="font-mono text-xs font-semibold">
              {extended
                ? m.gamepad_control_extended()
                : m.gamepad_control_collapsed()}
            </span>
          </div>
        </Toggle>
      </div>
    )
  }

  return (
    <div className="instrument-screen flex flex-col gap-2.5 rounded-lg p-3 select-none">
      <button
        type="button"
        aria-label={m.controls_on_screen_toggle_button()}
        onClick={() => onTrigger(extended ? "secondary" : "primary")}
        className="cursor-pointer rounded-md border border-transparent px-1 py-1 transition-colors outline-none hover:border-primary/45 hover:bg-muted/60 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
      >
        <LinearActuatorSchematic extended={extended} />
      </button>

      <SegmentedControl
        aria-label={m.controls_on_screen_position_aria({ name })}
        value={extended ? "extended" : "collapsed"}
        onValueChange={(next) => {
          if (next === "extended") {
            onTrigger("primary")
          } else if (next === "collapsed") {
            onTrigger("secondary")
          }
        }}
        className="w-full p-1"
      >
        <SegmentedControlIndicator />
        <SegmentedControlItem
          value="collapsed"
          className="h-9 text-sm font-medium"
        >
          {m.gamepad_control_collapsed()}
        </SegmentedControlItem>
        <SegmentedControlItem
          value="extended"
          className="h-9 text-sm font-medium"
        >
          {m.gamepad_control_extended()}
        </SegmentedControlItem>
      </SegmentedControl>
    </div>
  )
}

function TechnicGearSchematic({
  angleDeg,
  active,
}: {
  angleDeg: number
  active: boolean
}) {
  const teeth = 12
  return (
    <svg viewBox="0 0 88 88" className="size-20 shrink-0" aria-hidden="true">
      {/* Static 12-o'clock reference marker */}
      <polygon points="44,3 40,9 48,9" fill="var(--primary)" />

      {/* Rotating Technic toothed gear */}
      <g
        style={{
          transform: `rotate(${angleDeg}deg)`,
          transformOrigin: "44px 44px",
          transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        {Array.from({ length: teeth }, (_, i) => {
          const deg = (i * 360) / teeth
          return (
            <rect
              key={i}
              x="40.5"
              y="10"
              width="7"
              height="8"
              rx="1.5"
              fill={i === 0 ? "var(--primary)" : "var(--secondary)"}
              stroke={i === 0 ? "var(--primary)" : "var(--border)"}
              strokeWidth="1.2"
              transform={`rotate(${deg} 44 44)`}
            />
          )
        })}

        <circle
          cx="44"
          cy="44"
          r="27"
          fill="var(--card)"
          stroke={active ? "var(--primary)" : "var(--border)"}
          strokeWidth="1.6"
        />

        {/* Four Technic pin holes */}
        {[0, 90, 180, 270].map((deg) => (
          <circle
            key={deg}
            cx="44"
            cy="26"
            r="3.2"
            fill="var(--well-bg)"
            stroke="var(--border)"
            strokeWidth="1.1"
            transform={`rotate(${deg} 44 44)`}
          />
        ))}

        {/* Center LEGO Technic cross-axle hole */}
        <path
          d="M 41.8 37.5 H 46.2 V 41.8 H 50.5 V 46.2 H 46.2 V 50.5 H 41.8 V 46.2 H 37.5 V 41.8 H 41.8 Z"
          fill="var(--well-bg)"
          stroke="var(--foreground)"
          strokeOpacity="0.45"
          strokeWidth="1.1"
        />
      </g>
    </svg>
  )
}

function RotaryIndexerConsole({
  name,
  stepAngle,
  singleButton,
  feedback,
  onTrigger,
}: {
  name: string
  stepAngle: number
  singleButton: boolean
  feedback?: ControlLiveFeedback
  onTrigger: (channel: "primary" | "secondary") => void
}) {
  const [visualAngle, setVisualAngle] = useState(0)

  function step(direction: 1 | -1) {
    setVisualAngle((prev) => prev + direction * stepAngle)
    onTrigger(direction === 1 ? "primary" : "secondary")
  }

  return (
    <div className="instrument-screen flex items-center justify-between gap-3 rounded-lg p-3 select-none">
      {!singleButton && (
        <Button
          type="button"
          size="lg"
          variant="outline"
          className="tactile-cap flex-1 font-mono"
          aria-label={m.controls_on_screen_step_ccw_aria({
            name,
            angle: stepAngle,
          })}
          onClick={() => step(-1)}
        >
          <RotateCcwIcon data-icon="inline-start" />−{stepAngle}°
        </Button>
      )}

      <div className="flex flex-col items-center gap-1">
        <TechnicGearSchematic
          angleDeg={visualAngle}
          active={Boolean(feedback?.active)}
        />
        <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
          {visualAngle > 0 ? `+${visualAngle}°` : `${visualAngle}°`}
        </span>
      </div>

      <Button
        type="button"
        size="lg"
        variant="outline"
        className="tactile-cap flex-1 font-mono"
        aria-label={m.controls_on_screen_step_cw_aria({
          name,
          angle: stepAngle,
        })}
        onClick={() => step(1)}
      >
        +{stepAngle}°
        <RotateCwIcon data-icon="inline-end" />
      </Button>
    </div>
  )
}

function SteeringControlConsole({
  ariaLabel,
  maxAngle,
  onValuesChange,
  onClear,
}: {
  ariaLabel: string
  maxAngle: number
  onValuesChange: (primary: number, secondary?: number) => void
  onClear: () => void
}) {
  const onClearRef = useRef(onClear)
  onClearRef.current = onClear

  useEffect(() => {
    return () => {
      onClearRef.current()
    }
  }, [])

  return (
    <SteeringDial
      ariaLabel={ariaLabel}
      min={-maxAngle}
      max={maxAngle}
      step={Math.max(1, Math.round(maxAngle / 18))}
      leftLabel={`−${maxAngle}°`}
      centerLabel={m.controls_on_screen_center()}
      rightLabel={`+${maxAngle}°`}
      onValueChange={(angle) => {
        if (angle === 0) {
          onClear()
        } else {
          onValuesChange(angle / (maxAngle || 1), 0)
        }
      }}
      onValueCommit={(angle) => {
        if (angle === 0) {
          onClear()
        }
      }}
    />
  )
}

function ArcadeJoystickConsole({
  ariaLabel,
  onValuesChange,
  onClear,
}: {
  ariaLabel: string
  onValuesChange: (throttle: number, turn: number) => void
  onClear: () => void
}) {
  const onClearRef = useRef(onClear)
  onClearRef.current = onClear

  useEffect(() => {
    return () => {
      onClearRef.current()
    }
  }, [])

  return (
    <Joystick
      ariaLabel={ariaLabel}
      forwardLabel={m.controls_on_screen_forward()}
      reverseLabel={m.controls_on_screen_reverse()}
      leftLabel={m.controls_on_screen_left_short()}
      rightLabel={m.controls_on_screen_right_short()}
      throttleTag={m.controls_on_screen_throttle_short()}
      turnTag={m.controls_on_screen_turn_short()}
      onValueChange={({ x, y }) => {
        if (x === 0 && y === 0) {
          onClear()
        } else {
          onValuesChange(y, x)
        }
      }}
      onValueCommit={({ x, y }) => {
        if (x === 0 && y === 0) {
          onClear()
        }
      }}
    />
  )
}

export function OnScreenControlWidget({
  control,
  feedback,
  onValuesChange,
  onTrigger,
  onClear,
}: OnScreenControlWidgetProps) {
  const displayName = control.name || control.type

  switch (control.type) {
    case "speed":
      return (
        <ThrottleFaderConsole
          ariaLabel={m.controls_on_screen_speed_slider_aria({
            name: displayName,
          })}
          leftLabel={m.controls_on_screen_reverse()}
          centerLabel="0%"
          rightLabel={m.controls_on_screen_forward()}
          onChange={(val) => onValuesChange(val, 0)}
          onRelease={onClear}
        />
      )

    case "servo":
      return (
        <SteeringControlConsole
          ariaLabel={m.controls_on_screen_servo_slider_aria({
            name: displayName,
          })}
          maxAngle={control.maxAngle}
          onValuesChange={onValuesChange}
          onClear={onClear}
        />
      )

    case "differential":
      if (control.driveStyle === "arcade") {
        return (
          <ArcadeJoystickConsole
            ariaLabel={m.controls_on_screen_joystick_aria({
              name: displayName,
            })}
            onValuesChange={(throttle, turn) => onValuesChange(throttle, turn)}
            onClear={onClear}
          />
        )
      }
      return (
        <TankDriveConsole
          name={displayName}
          onValuesChange={(left, right) => onValuesChange(left, right)}
          onClear={onClear}
        />
      )

    case "two-position":
      return (
        <ActuatorSwitchConsole
          name={displayName}
          singleButton={control.inputMode === "single-button"}
          extended={Boolean(feedback?.active)}
          onTrigger={onTrigger}
        />
      )

    case "stepper":
      return (
        <RotaryIndexerConsole
          name={displayName}
          stepAngle={control.stepAngle}
          singleButton={control.inputMode === "single-button"}
          feedback={feedback}
          onTrigger={onTrigger}
        />
      )
  }
}
