import { useId } from "react"
import type { ColorSensorSnapshot } from "@workspace/client"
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
import type { ColorSample } from "../lib/telemetry-history"
import { HubBadge, type HubBadgeInfo } from "./hub-badge"
import { ReflectionTelemetryChart } from "./telemetry-chart"

interface ColorSensorCardProps {
  sensor: ColorSensorSnapshot
  samples: readonly ColorSample[]
  disabled?: boolean
  hubBadge?: HubBadgeInfo
}

export function ColorSensorCard({
  sensor,
  samples,
  disabled = false,
  hubBadge,
}: ColorSensorCardProps) {
  const uid = useId().replace(/:/g, "")
  const hasColor = sensor.colorName !== "None"
  const liveRgb = hsvToCss(sensor.h, sensor.s, Math.max(12, sensor.v))
  const glowOpacity = disabled ? 0.08 : Math.max(0.15, sensor.v / 100) * 0.55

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
            <CardDescription>Color &amp; reflection</CardDescription>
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
                opacity: glowOpacity * 0.4,
                background: `radial-gradient(circle at 50% 50%, ${liveRgb} 0%, transparent 65%)`,
              }}
            />

            <div className="relative z-10 flex w-full items-center justify-between">
              <span className="text-[10px] font-medium tracking-widest text-muted-foreground uppercase">
                Sensor
              </span>
              <span
                aria-hidden="true"
                className="size-2 rounded-full transition-colors"
                style={{
                  backgroundColor: disabled ? "#52525b" : liveRgb,
                }}
              />
            </div>

            <svg
              viewBox="0 0 100 100"
              className="relative z-10 size-24"
              aria-hidden="true"
            >
              <defs>
                <radialGradient id={`lens-${uid}`} cx="38%" cy="32%" r="65%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.82" />
                  <stop offset="32%" stopColor={liveRgb} stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#090d16" stopOpacity="0.95" />
                </radialGradient>
                <linearGradient
                  id={`bezel-${uid}`}
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="#334155" />
                  <stop offset="50%" stopColor="#1e293b" />
                  <stop offset="100%" stopColor="#0f172a" />
                </linearGradient>
              </defs>

              <rect
                x="10"
                y="10"
                width="80"
                height="80"
                rx="18"
                fill={`url(#bezel-${uid})`}
                stroke="rgba(148,163,184,0.35)"
                strokeWidth="1.5"
              />

              <circle
                cx="50"
                cy="50"
                r="31"
                fill="#090d16"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="1.5"
              />

              {/* 3-segment white LED illumination ring */}
              <circle
                cx="50"
                cy="50"
                r="26"
                fill="none"
                stroke="#f8fafc"
                strokeWidth="3"
                strokeDasharray="34 20.5"
                strokeLinecap="round"
                opacity={disabled ? 0.12 : 0.85}
              />

              {/* Central optical glass lens */}
              <circle
                cx="50"
                cy="50"
                r="19"
                fill={`url(#lens-${uid})`}
                stroke="rgba(255,255,255,0.35)"
                strokeWidth="1.2"
              />

              {/* Glass specular highlight */}
              <ellipse
                cx="43"
                cy="42"
                rx="5"
                ry="3"
                transform="rotate(-32 43 42)"
                fill="#ffffff"
                opacity="0.55"
              />
            </svg>

            <span className="relative z-10 font-mono text-[10px] text-muted-foreground tabular-nums">
              H {sensor.h}° · V {sensor.v}%
            </span>
          </div>

          <div className="flex flex-col justify-between gap-3">
            <div className="instrument-screen grid grid-cols-3 gap-2 rounded-md p-3 font-mono tabular-nums">
              <div className="flex flex-col">
                <span className="text-[10px] text-muted-foreground">HUE</span>
                <span className="text-base font-semibold text-foreground">
                  {sensor.h}°
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-muted-foreground">SAT</span>
                <span className="text-base font-semibold text-foreground">
                  {sensor.s}%
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-muted-foreground">REFLECT</span>
                <span className="text-base font-semibold text-primary">
                  {sensor.reflection}%
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Meter
                value={sensor.reflection}
                min={0}
                max={100}
                getValueLabel={(v) => `${v}% surface reflection`}
              >
                <div className="flex items-center justify-between">
                  <MeterLabel>Surface Reflection</MeterLabel>
                  <MeterValue>{sensor.reflection}%</MeterValue>
                </div>
                <MeterTrack className="h-3">
                  <MeterIndicator
                    style={{
                      background: hasColor
                        ? `linear-gradient(90deg, ${liveRgb}, #f8fafc)`
                        : undefined,
                    }}
                    className="bg-gradient-to-r from-sky-500 to-violet-400"
                  />
                </MeterTrack>
              </Meter>
            </div>
          </div>
        </div>

        <ReflectionTelemetryChart
          samples={samples}
          port={sensor.port}
          accent={hasColor ? liveRgb : "var(--chart-1)"}
        />
      </CardContent>
    </Card>
  )
}
