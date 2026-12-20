"use client"

import * as React from "react"
import { createParts, type PartProps } from "@ui-sdk/react/primitive"
import { cn } from "cn"

import {
  steeringDial,
  type SteeringDialChangeReason,
  type SteeringDialOptions,
} from "./steering-dial-primitive"

const parts = createParts(steeringDial, {
  root: "div",
  control: "div",
})

export const SteeringDialRoot = parts.Root
export const SteeringDialControl = parts.Control

export interface SteeringDialProps
  extends
    SteeringDialOptions,
    Omit<PartProps<"div">, "defaultValue" | "onChange"> {
  ariaLabel: string
  leftLabel?: string
  centerLabel?: string
  rightLabel?: string
}

function polarToCartesian(
  cx: number,
  cy: number,
  r: number,
  angleDeg: number
): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  }
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
): string {
  const start = polarToCartesian(cx, cy, r, startDeg)
  const end = polarToCartesian(cx, cy, r, endDeg)
  const sweep = endDeg >= startDeg ? 1 : 0
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} ${sweep} ${end.x.toFixed(2)} ${end.y.toFixed(2)}`
}

function formatSignedDeg(value: number): string {
  if (value === 0) return "0°"
  return value > 0 ? `+${value}°` : `${value}°`
}

export function SteeringDial({
  ariaLabel,
  leftLabel,
  centerLabel = "0°",
  rightLabel,
  min = -90,
  max = 90,
  step = 5,
  value,
  defaultValue,
  onValueChange,
  onValueCommit,
  className,
  ...props
}: SteeringDialProps) {
  const [internal, setInternal] = React.useState<number>(
    () => value ?? defaultValue ?? 0
  )
  const current = value ?? internal

  const handleValueChange: SteeringDialOptions["onValueChange"] = (
    next,
    details
  ) => {
    if (value === undefined) {
      setInternal(next)
    }
    onValueChange?.(next, details)
  }

  const range = max - min || 1
  const normalized = Math.max(
    -1,
    Math.min(1, ((current - min) / range) * 2 - 1)
  )
  const sweepDeg = normalized * 90
  const isActive = current !== 0

  const cx = 110
  const cy = 96
  const arcRadius = 72
  const knob = polarToCartesian(cx, cy, arcRadius, sweepDeg)
  const ticks = [-90, -67.5, -45, -22.5, 0, 22.5, 45, 67.5, 90]

  return (
    <SteeringDialRoot
      min={min}
      max={max}
      step={step}
      value={value}
      defaultValue={defaultValue}
      onValueChange={handleValueChange}
      onValueCommit={onValueCommit}
      className={cn(
        "instrument-screen group/steer flex flex-col gap-2 rounded-lg p-3 select-none",
        className
      )}
      {...props}
    >
      <SteeringDialControl
        aria-label={ariaLabel}
        className="group/dial relative mx-auto flex h-36 w-full max-w-[240px] cursor-grab items-center justify-center rounded-md transition-colors outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring data-[dragging]:cursor-grabbing"
      >
        <svg
          viewBox="0 0 220 140"
          className="size-full overflow-visible"
          aria-hidden="true"
        >
          {/* Recessed semicircular rail */}
          <path
            d={describeArc(cx, cy, arcRadius, -90, 90)}
            fill="none"
            stroke="var(--well-bg)"
            strokeWidth="12"
            strokeLinecap="round"
          />
          <path
            d={describeArc(cx, cy, arcRadius, -90, 90)}
            fill="none"
            stroke="var(--border)"
            strokeWidth="1.2"
            strokeLinecap="round"
            className="transition-colors group-hover/dial:stroke-primary/45"
          />

          {/* Calibrated protractor tick marks */}
          {ticks.map((deg) => {
            const major = deg % 45 === 0
            const inner = polarToCartesian(
              cx,
              cy,
              arcRadius - (major ? 14 : 10),
              deg
            )
            const outer = polarToCartesian(cx, cy, arcRadius - 6, deg)
            return (
              <line
                key={deg}
                x1={inner.x}
                y1={inner.y}
                x2={outer.x}
                y2={outer.y}
                stroke={deg === 0 ? "var(--primary)" : "var(--foreground)"}
                strokeOpacity={deg === 0 ? 0.9 : major ? 0.55 : 0.25}
                strokeWidth={deg === 0 ? 2.2 : major ? 1.5 : 1}
                strokeLinecap="round"
              />
            )
          })}

          {/* Active steering sweep arc from center (12 o'clock) */}
          {Math.abs(sweepDeg) > 0.5 && (
            <path
              d={describeArc(cx, cy, arcRadius, 0, sweepDeg)}
              fill="none"
              stroke="var(--primary)"
              strokeWidth="7"
              strokeLinecap="round"
            />
          )}

          {/* Rotating LEGO Technic 3-spoke steering wheel hub */}
          <g
            transform={`translate(${cx}, ${cy}) rotate(${sweepDeg})`}
            className="group-not-data-[dragging]/steer:transition-transform group-not-data-[dragging]/steer:duration-150 group-not-data-[dragging]/steer:ease-out"
          >
            {/* Outer rim */}
            <circle
              cx="0"
              cy="0"
              r="36"
              fill="none"
              stroke={isActive ? "var(--primary)" : "var(--border)"}
              strokeOpacity={isActive ? 0.8 : 1}
              strokeWidth="5"
              className="transition-colors group-hover/dial:stroke-primary/65"
            />
            {/* Top 12-o'clock alignment stripe */}
            <line
              x1="0"
              y1="-39"
              x2="0"
              y2="-33"
              stroke="var(--primary)"
              strokeWidth="3"
              strokeLinecap="round"
            />
            {/* Three Technic spokes */}
            <line
              x1="0"
              y1="-12"
              x2="0"
              y2="-33"
              stroke="var(--foreground)"
              strokeOpacity="0.35"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <line
              x1="-10"
              y1="6"
              x2="-29"
              y2="17"
              stroke="var(--foreground)"
              strokeOpacity="0.35"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <line
              x1="10"
              y1="6"
              x2="29"
              y2="17"
              stroke="var(--foreground)"
              strokeOpacity="0.35"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            {/* Center hub boss */}
            <circle
              cx="0"
              cy="0"
              r="14"
              fill="var(--card)"
              stroke="var(--border)"
              strokeWidth="1.6"
            />
            {/* Iconic LEGO Technic cross-axle hole */}
            <path
              d="M -2.2 -6.5 H 2.2 V -2.2 H 6.5 V 2.2 H 2.2 V 6.5 H -2.2 V 2.2 H -6.5 V -2.2 H -2.2 Z"
              fill="var(--well-bg)"
              stroke="var(--foreground)"
              strokeOpacity="0.4"
              strokeWidth="1"
            />
          </g>

          {/* Knurled thumb knob riding the outer arc */}
          <g transform={`translate(${knob.x}, ${knob.y})`}>
            <circle
              cx="0"
              cy="0"
              r="11"
              fill={isActive ? "var(--primary)" : "var(--card)"}
              stroke={isActive ? "var(--primary)" : "var(--foreground)"}
              strokeOpacity={isActive ? 1 : 0.45}
              strokeWidth="2"
              className="group-hover/dial:stroke-opacity-100 transition-colors group-hover/dial:stroke-primary"
            />
            <circle
              cx="0"
              cy="0"
              r="4.5"
              fill={isActive ? "var(--primary-foreground)" : "var(--primary)"}
            />
          </g>
        </svg>
      </SteeringDialControl>

      <div className="flex items-center justify-between px-1 font-mono text-xs font-medium text-foreground tabular-nums">
        <span>{leftLabel ?? `${min}°`}</span>
        <span
          className={cn(
            "rounded-sm border px-2 py-0.5 font-semibold",
            isActive
              ? "border-primary/50 bg-primary/15 text-primary"
              : "border-border bg-card text-foreground"
          )}
        >
          {isActive ? formatSignedDeg(current) : centerLabel}
        </span>
        <span>{rightLabel ?? `+${max}°`}</span>
      </div>
    </SteeringDialRoot>
  )
}

export type { SteeringDialChangeReason, SteeringDialOptions }
