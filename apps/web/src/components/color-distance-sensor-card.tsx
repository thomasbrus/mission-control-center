import { useId } from "react"
import type { ColorDistanceSensorSnapshot } from "@workspace/client"
import { Badge } from "@workspace/ui/components/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from "@workspace/ui/components/meter"

import { hsvToCss } from "../lib/color-utils"
import type { ColorDistanceSample } from "../lib/telemetry-history"
import { HubBadge, type HubBadgeInfo } from "./hub-badge"
import { ProximityTelemetryChart } from "./telemetry-chart"

interface ColorDistanceSensorCardProps {
  sensor: ColorDistanceSensorSnapshot
  samples: readonly ColorDistanceSample[]
  disabled?: boolean
  hubBadge?: HubBadgeInfo
}

export function ColorDistanceSensorCard({
  sensor,
  samples,
  disabled = false,
  hubBadge,
}: ColorDistanceSensorCardProps) {
  const uid = useId().replace(/:/g, "")
  const hasColor = sensor.colorName !== "None"
  const liveRgb = hsvToCss(sensor.h, sensor.s, Math.max(12, sensor.v))
  const nearnessPct = Math.max(0, Math.min(100, 100 - sensor.distancePct))
  const targetY = 58 - (sensor.distancePct / 100) * 42

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <CardTitle className="flex items-center gap-2">
              <span className="inline-flex size-6 items-center justify-center rounded-sm border border-border bg-secondary font-mono text-xs font-bold">
                {sensor.port}
              </span>
              {sensor.deviceName}
            </CardTitle>
            <CardDescription>Color &amp; distance</CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {hubBadge && <HubBadge {...hubBadge} />}
            {disabled ? (
              <Badge variant="outline">Disconnected</Badge>
            ) : (
              <Badge variant={hasColor ? "default" : "secondary"} className="gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full border border-white/30"
                  style={{ backgroundColor: hasColor ? liveRgb : "#52525b" }}
                />
                {sensor.colorName}
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <div className="grid gap-3 sm:grid-cols-[8.5rem_1fr]">
          <div className="instrument-screen relative flex flex-col items-center justify-between overflow-hidden rounded-md p-2.5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 transition-opacity duration-200"
              style={{
                opacity: disabled ? 0.04 : 0.16,
                background: `radial-gradient(circle at 35% 78%, ${liveRgb} 0%, transparent 60%)`,
              }}
            />

            <div className="relative z-10 flex w-full items-center justify-between">
              <span className="text-[10px] font-medium tracking-widest text-muted-foreground uppercase">
                Sensor
              </span>
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{
                  backgroundColor: disabled ? "#52525b" : liveRgb,
                }}
              />
            </div>

            <svg
              viewBox="0 0 100 108"
              className="relative z-10 h-28 w-24"
              aria-hidden="true"
            >
              <defs>
                <radialGradient id={`cd-lens-${uid}`} cx="38%" cy="32%" r="65%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.85" />
                  <stop offset="38%" stopColor={liveRgb} stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#090d16" stopOpacity="0.95" />
                </radialGradient>
              </defs>

              {/* IR proximity beam cone */}
              <polygon
                points={`66,68 ${50},${targetY} ${82},${targetY}`}
                fill="#10b981"
                opacity={disabled ? 0.04 : 0.16}
              />

              {/* Target object bar */}
              {!disabled && sensor.distancePct < 100 && (
                <line
                  x1="46"
                  y1={targetY}
                  x2="86"
                  y2={targetY}
                  stroke="#34d399"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              )}

              {/* BOOST dual-aperture sensor head */}
              <rect
                x="12"
                y="68"
                width="76"
                height="34"
                rx="6"
                fill="var(--secondary)"
                stroke="var(--border)"
                strokeWidth="1.5"
              />

              {/* Left aperture: RGB color lens */}
              <circle
                cx="34"
                cy="85"
                r="11"
                fill={`url(#cd-lens-${uid})`}
                stroke="var(--border)"
                strokeWidth="1.5"
              />
              <ellipse
                cx="30"
                cy="81"
                rx="3"
                ry="2"
                transform="rotate(-30 30 81)"
                fill="#ffffff"
                opacity="0.55"
              />

              {/* Right aperture: IR emitter/receiver */}
              <circle
                cx="66"
                cy="85"
                r="11"
                fill="var(--background)"
                stroke={disabled ? "var(--muted-foreground)" : "#10b981"}
                strokeWidth="1.8"
              />
              <circle
                cx="66"
                cy="85"
                r="4.5"
                fill={disabled ? "var(--muted)" : "#10b981"}
                opacity="0.85"
              />
            </svg>

            <span className="relative z-10 font-mono text-[10px] text-muted-foreground tabular-nums">
              {sensor.distancePct}% dist
            </span>
          </div>

          <div className="flex flex-col justify-between gap-3">
            <div className="instrument-screen grid grid-cols-3 gap-2 rounded-md p-3 font-mono tabular-nums">
              <div className="flex flex-col">
                <span className="text-[10px] text-muted-foreground">DIST</span>
                <span className="text-base font-semibold text-emerald-600 dark:text-emerald-400">
                  {sensor.distancePct}%
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-muted-foreground">REFLECT</span>
                <span className="text-base font-semibold text-foreground">
                  {sensor.reflection}%
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-muted-foreground">HUE</span>
                <span className="text-base font-semibold text-primary">
                  {sensor.h}°
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Meter
                value={nearnessPct}
                min={0}
                max={100}
                getValueLabel={() => `${sensor.distancePct}% distance`}
              >
                <div className="flex items-center justify-between">
                  <MeterLabel>Proximity</MeterLabel>
                  <MeterValue>{sensor.distancePct}% dist</MeterValue>
                </div>
                <MeterTrack className="h-3">
                  <MeterIndicator className="bg-gradient-to-r from-emerald-500 to-teal-300" />
                </MeterTrack>
              </Meter>
            </div>
          </div>
        </div>

        <ProximityTelemetryChart samples={samples} port={sensor.port} />
      </CardContent>
    </Card>
  )
}
