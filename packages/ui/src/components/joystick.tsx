"use client"

import * as React from "react"
import { createParts, type PartProps } from "@ui-sdk/react/primitive"
import { cn } from "cn"

import {
  joystick,
  type JoystickChangeReason,
  type JoystickOptions,
  type JoystickValue,
} from "./joystick-primitive"

const parts = createParts(joystick, {
  root: "div",
  surface: "div",
  thumb: "div",
})

export const JoystickRoot = parts.Root
export const JoystickSurface = parts.Surface
export const JoystickThumb = parts.Thumb

export interface JoystickProps
  extends JoystickOptions, Omit<PartProps<"div">, "defaultValue" | "onChange"> {
  ariaLabel: string
  forwardLabel?: string
  reverseLabel?: string
  leftLabel?: string
  rightLabel?: string
  throttleTag?: string
  turnTag?: string
}

function formatSignedPct(v: number): string {
  const pct = Math.round(v * 100)
  if (pct === 0) return "0%"
  return pct > 0 ? `+${pct}%` : `${pct}%`
}

export function Joystick({
  ariaLabel,
  forwardLabel = "FWD",
  reverseLabel = "REV",
  leftLabel = "L",
  rightLabel = "R",
  throttleTag = "THR",
  turnTag = "TRN",
  className,
  value,
  defaultValue,
  onValueChange,
  onValueCommit,
  ...props
}: JoystickProps) {
  const uid = React.useId().replace(/:/g, "")
  const capGradId = `joy-cap-${uid}`
  const wellGradId = `joy-well-${uid}`

  const [internal, setInternal] = React.useState<JoystickValue>(
    () => value ?? defaultValue ?? { x: 0, y: 0 }
  )
  const current = value ?? internal

  const handleValueChange: JoystickOptions["onValueChange"] = (
    next,
    details
  ) => {
    if (value === undefined) {
      setInternal(next)
    }
    onValueChange?.(next, details)
  }

  const magnitude = Math.hypot(current.x, current.y)
  const isActive = magnitude > 0.02
  const svgTravel = 46
  const stickX = 88 + current.x * svgTravel
  const stickY = 88 - current.y * svgTravel

  return (
    <JoystickRoot
      value={value}
      defaultValue={defaultValue}
      onValueChange={handleValueChange}
      onValueCommit={onValueCommit}
      className={cn(
        "instrument-screen group/joy relative flex flex-col items-center gap-2 rounded-lg p-3 select-none",
        className
      )}
      {...props}
    >
      <div className="flex w-full items-center justify-between px-0.5 font-mono text-xs tabular-nums">
        <span className="flex items-center gap-1.5 text-foreground">
          <span
            aria-hidden="true"
            className={cn(
              "size-1.5 rounded-full transition-colors",
              Math.abs(current.y) > 0.02 ? "bg-primary" : "bg-border"
            )}
          />
          <span className="font-semibold">{throttleTag}</span>
          <span
            className={cn(
              "font-semibold",
              Math.abs(current.y) > 0.02 && "text-primary"
            )}
          >
            {formatSignedPct(current.y)}
          </span>
        </span>
        <span className="flex items-center gap-1.5 text-foreground">
          <span className="font-semibold">{turnTag}</span>
          <span
            className={cn(
              "font-semibold",
              Math.abs(current.x) > 0.02 && "text-primary"
            )}
          >
            {formatSignedPct(current.x)}
          </span>
          <span
            aria-hidden="true"
            className={cn(
              "size-1.5 rounded-full transition-colors",
              Math.abs(current.x) > 0.02 ? "bg-primary" : "bg-border"
            )}
          />
        </span>
      </div>

      <JoystickSurface className="group/surface relative flex size-44 cursor-grab items-center justify-center rounded-2xl active:cursor-grabbing data-[dragging]:cursor-grabbing">
        <svg
          viewBox="0 0 176 176"
          className="pointer-events-none size-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id={wellGradId} cx="50%" cy="45%" r="55%">
              <stop offset="0%" stopColor="var(--background)" />
              <stop offset="100%" stopColor="var(--well-bg)" />
            </radialGradient>
            <radialGradient id={capGradId} cx="38%" cy="34%" r="68%">
              <stop offset="0%" stopColor="var(--card)" />
              <stop offset="100%" stopColor="var(--secondary)" />
            </radialGradient>
          </defs>

          {/* Outer chamfered gimbal bezel */}
          <rect
            x="6"
            y="6"
            width="164"
            height="164"
            rx="24"
            fill="var(--card)"
            stroke="var(--border)"
            strokeWidth="1.4"
            className="transition-colors group-hover/surface:stroke-primary/50"
          />

          {/* Four corner hex screws */}
          {[
            [20, 20],
            [156, 20],
            [20, 156],
            [156, 156],
          ].map(([sx, sy]) => (
            <g key={`${sx}-${sy}`}>
              <circle
                cx={sx}
                cy={sy}
                r="4"
                fill="var(--secondary)"
                stroke="var(--border)"
                strokeWidth="1"
              />
              <circle cx={sx} cy={sy} r="1.4" fill="var(--muted-foreground)" />
            </g>
          ))}

          {/* Recessed circular gimbal well */}
          <circle
            cx="88"
            cy="88"
            r="64"
            fill={`url(#${wellGradId})`}
            stroke={isActive ? "var(--primary)" : "var(--border)"}
            strokeOpacity={isActive ? 0.65 : 1}
            strokeWidth="1.6"
            className="transition-colors group-hover/surface:stroke-primary/55"
          />

          {/* Range rings (50% and deadzone) */}
          <circle
            cx="88"
            cy="88"
            r="38"
            fill="none"
            stroke="var(--border)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <circle
            cx="88"
            cy="88"
            r="14"
            fill="none"
            stroke="var(--border)"
            strokeWidth="1"
            opacity="0.7"
          />

          {/* Cardinal crosshair axes */}
          <line
            x1="28"
            y1="88"
            x2="148"
            y2="88"
            stroke="var(--border)"
            strokeWidth="1"
            opacity="0.75"
          />
          <line
            x1="88"
            y1="28"
            x2="88"
            y2="148"
            stroke="var(--border)"
            strokeWidth="1"
            opacity="0.75"
          />

          {/* Directional chevrons on the gimbal ring */}
          <path
            d="M 83 34 L 88 28 L 93 34"
            fill="none"
            stroke={current.y > 0.15 ? "var(--primary)" : "var(--foreground)"}
            strokeOpacity={current.y > 0.15 ? 1 : 0.4}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 83 142 L 88 148 L 93 142"
            fill="none"
            stroke={current.y < -0.15 ? "var(--primary)" : "var(--foreground)"}
            strokeOpacity={current.y < -0.15 ? 1 : 0.4}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 34 83 L 28 88 L 34 93"
            fill="none"
            stroke={current.x < -0.15 ? "var(--primary)" : "var(--foreground)"}
            strokeOpacity={current.x < -0.15 ? 1 : 0.4}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 142 83 L 148 88 L 142 93"
            fill="none"
            stroke={current.x > 0.15 ? "var(--primary)" : "var(--foreground)"}
            strokeOpacity={current.x > 0.15 ? 1 : 0.4}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Bezel cardinal labels */}
          <text
            x="88"
            y="18"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="700"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            fill={current.y > 0.15 ? "var(--primary)" : "var(--foreground)"}
          >
            {forwardLabel}
          </text>
          <text
            x="88"
            y="165"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="700"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            fill={current.y < -0.15 ? "var(--primary)" : "var(--foreground)"}
          >
            {reverseLabel}
          </text>
          <text
            x="16"
            y="91"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="700"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            fill={current.x < -0.15 ? "var(--primary)" : "var(--foreground)"}
          >
            {leftLabel}
          </text>
          <text
            x="160"
            y="91"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="700"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            fill={current.x > 0.15 ? "var(--primary)" : "var(--foreground)"}
          >
            {rightLabel}
          </text>

          {/* Gimbal base socket & angled stem to thumb */}
          <circle
            cx="88"
            cy="88"
            r="8"
            fill="var(--secondary)"
            stroke="var(--border)"
            strokeWidth="1.2"
          />
          {isActive && (
            <>
              <line
                x1="88"
                y1="88"
                x2={stickX}
                y2={stickY}
                stroke="var(--primary)"
                strokeOpacity="0.32"
                strokeWidth="9"
                strokeLinecap="round"
              />
              <line
                x1="88"
                y1="88"
                x2={stickX}
                y2={stickY}
                stroke="var(--primary)"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </>
          )}
        </svg>

        {/* Focusable tactile thumb cap */}
        <JoystickThumb
          aria-label={ariaLabel}
          className={cn(
            "absolute top-1/2 left-1/2 flex size-12 items-center justify-center rounded-full border-2 border-border bg-card shadow-md transition-[border-color,box-shadow,background-color] outline-none group-hover/surface:border-primary/70 group-hover/surface:shadow-lg focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50",
            "data-[active]:border-primary data-[dragging]:scale-105 data-[dragging]:border-primary data-[dragging]:shadow-lg",
            "not-data-[dragging]:transition-[transform,border-color,box-shadow] not-data-[dragging]:duration-150 not-data-[dragging]:ease-out"
          )}
          style={{
            transform: `translate(calc(-50% + var(--joystick-x, 0) * 46px), calc(-50% - var(--joystick-y, 0) * 46px))`,
          }}
        >
          <span
            aria-hidden="true"
            className="flex size-8 items-center justify-center rounded-full border border-border/80 bg-secondary shadow-inner transition-colors group-hover/surface:border-primary/50 group-data-[dragging]/joy:border-primary/50"
          >
            <span
              className={cn(
                "size-3 rounded-full transition-colors",
                isActive
                  ? "bg-primary shadow-xs"
                  : "bg-foreground/30 group-hover/surface:bg-primary/70"
              )}
            />
          </span>
        </JoystickThumb>
      </JoystickSurface>
    </JoystickRoot>
  )
}

export type { JoystickChangeReason, JoystickOptions, JoystickValue }
