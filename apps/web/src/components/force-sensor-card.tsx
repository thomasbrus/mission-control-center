import { useState } from "react"
import type { ForceSensorSnapshot } from "@workspace/client"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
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
import { Slider } from "@workspace/ui/components/slider"
import { cn } from "@workspace/ui/lib/utils"
import { RotateCcwIcon } from "lucide-react"

import { setSimulatedForce } from "../lib/hub-registry"
import type { ForceSample } from "../lib/telemetry-history"
import { ForceTelemetryChart } from "./telemetry-chart"

interface ForceSensorCardProps {
  sensor: ForceSensorSnapshot
  samples: readonly ForceSample[]
  isSimulated: boolean
  disabled?: boolean
  onResetPeak: () => void
}

function buildSpringPath(topY: number, bottomY: number, coils = 6): string {
  const height = Math.max(12, bottomY - topY)
  const step = height / coils
  const segments: string[] = [`M 50 ${topY}`]
  for (let i = 0; i < coils; i++) {
    const y1 = topY + step * (i + 0.25)
    const y2 = topY + step * (i + 0.75)
    const y3 = topY + step * (i + 1)
    segments.push(`L 36 ${y1.toFixed(1)}`)
    segments.push(`L 64 ${y2.toFixed(1)}`)
    segments.push(`L 50 ${y3.toFixed(1)}`)
  }
  return segments.join(" ")
}

export function ForceSensorCard({
  sensor,
  samples,
  isSimulated,
  disabled = false,
  onResetPeak,
}: ForceSensorCardProps) {
  const [simSlider, setSimSlider] = useState(0)

  const ratio = Math.max(0, Math.min(1, sensor.forceN / 10))
  const travelPx = ratio * 26
  const capTopY = 12 + travelPx
  const springTopY = capTopY + 26
  const springBottomY = 92
  const springPath = buildSpringPath(springTopY, springBottomY)
  const peakPct = Math.max(0, Math.min(100, (sensor.peakForceN / 10) * 100))

  const handlePlungerPressStart = () => {
    if (!isSimulated || disabled) return
    setSimSlider(7.5)
    setSimulatedForce(7.5)
  }

  const handlePlungerPressEnd = () => {
    if (!isSimulated || disabled) return
    setSimSlider(0)
    setSimulatedForce(0)
  }

  const handleSimSlider = (values: number[]) => {
    const next = values[0] ?? 0
    setSimSlider(next)
    setSimulatedForce(next)
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <CardTitle className="flex items-center gap-2">
              <span className="inline-flex size-6 items-center justify-center rounded-md border border-border bg-secondary font-mono text-xs font-bold">
                {sensor.port}
              </span>
              {sensor.deviceName}
            </CardTitle>
            <CardDescription>
              0–10 N tactile plunger · 8 mm travel
            </CardDescription>
          </div>

          <div className="flex items-center gap-1.5">
            {disabled ? (
              <Badge variant="outline">Disconnected</Badge>
            ) : sensor.pressed ? (
              <Badge variant="destructive">Pressed</Badge>
            ) : sensor.touched ? (
              <Badge variant="default">Touched</Badge>
            ) : (
              <Badge variant="secondary">Released</Badge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <div className="grid gap-3 sm:grid-cols-[8.5rem_1fr]">
          <button
            type="button"
            disabled={!isSimulated || disabled}
            onPointerDown={handlePlungerPressStart}
            onPointerUp={handlePlungerPressEnd}
            onPointerLeave={handlePlungerPressEnd}
            onPointerCancel={handlePlungerPressEnd}
            aria-label={
              isSimulated
                ? `Simulate pressing force sensor on port ${sensor.port}`
                : `Force sensor plunger on port ${sensor.port}`
            }
            className={cn(
              "instrument-screen group relative flex flex-col items-center justify-between rounded-xl p-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isSimulated && !disabled
                ? "cursor-pointer"
                : "cursor-default"
            )}
          >
            <div className="flex w-full items-center justify-between">
              <span className="text-[10px] font-medium tracking-widest text-neutral-400 uppercase">
                Plunger
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "size-2 rounded-full transition-all",
                  sensor.pressed
                    ? "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]"
                    : sensor.touched
                      ? "bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.8)]"
                      : "bg-neutral-600"
                )}
              />
            </div>

            <svg
              viewBox="0 0 100 108"
              className="h-28 w-24"
              aria-hidden="true"
            >
              <rect
                x="22"
                y="42"
                width="56"
                height="58"
                rx="8"
                fill="#151c2c"
                stroke="rgba(148,163,184,0.35)"
                strokeWidth="1.5"
              />
              <rect
                x="30"
                y="48"
                width="40"
                height="46"
                rx="4"
                fill="#090d16"
              />

              <path
                d={springPath}
                fill="none"
                stroke="#94a3b8"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              <rect
                x="44"
                y={capTopY + 14}
                width="12"
                height="16"
                rx="2"
                fill="#64748b"
              />

              <rect
                x="24"
                y={capTopY}
                width="52"
                height="16"
                rx="5"
                fill="#f43f5e"
                stroke="#fda4af"
                strokeWidth="1.2"
              />
              <line
                x1="34"
                y1={capTopY + 4}
                x2="66"
                y2={capTopY + 4}
                stroke="rgba(255,255,255,0.45)"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>

            <span className="font-mono text-[10px] text-neutral-400">
              {isSimulated ? "Hold cap to press" : "Live hardware"}
            </span>
          </button>

          <div className="flex flex-col justify-between gap-3">
            <div className="instrument-screen grid grid-cols-3 gap-2 rounded-xl p-3 font-mono tabular-nums">
              <div className="flex flex-col">
                <span className="text-[10px] text-neutral-400">FORCE</span>
                <span className="text-base font-semibold text-rose-400">
                  {sensor.forceN.toFixed(1)} N
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-neutral-400">TRAVEL</span>
                <span className="text-base font-semibold text-neutral-100">
                  {sensor.distanceMm.toFixed(1)} mm
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-neutral-400">PEAK</span>
                <span className="text-base font-semibold text-amber-400">
                  {sensor.peakForceN.toFixed(1)} N
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Meter
                value={sensor.forceN}
                min={0}
                max={10}
                getValueLabel={(v) => `${v.toFixed(1)} newtons of 10 newtons`}
              >
                <div className="flex items-center justify-between">
                  <MeterLabel>Applied Force</MeterLabel>
                  <div className="flex items-center gap-2">
                    <MeterValue>{sensor.forceN.toFixed(1)} / 10 N</MeterValue>
                    <Button
                      variant="ghost"
                      size="xs"
                      disabled={sensor.peakForceN === 0}
                      onClick={onResetPeak}
                      aria-label={`Reset peak force for port ${sensor.port}`}
                    >
                      <RotateCcwIcon className="size-3" />
                      Reset Peak
                    </Button>
                  </div>
                </div>
                <MeterTrack className="h-3">
                  <MeterIndicator className="bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500" />
                  {sensor.peakForceN > 0 && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 w-0.5 bg-foreground"
                      style={{ left: `${peakPct}%` }}
                    />
                  )}
                </MeterTrack>
              </Meter>
            </div>

            {isSimulated && (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    Simulate Applied Force
                  </span>
                  <span className="font-mono tabular-nums">
                    {simSlider.toFixed(1)} N
                  </span>
                </div>
                <Slider
                  variant="fader"
                  min={0}
                  max={10}
                  step={0.2}
                  value={[simSlider]}
                  disabled={disabled}
                  sticky
                  stickyValue={0}
                  onValueChange={handleSimSlider}
                  thumbLabel={`Simulated force on port ${sensor.port}`}
                />
              </div>
            )}
          </div>
        </div>

        <ForceTelemetryChart samples={samples} port={sensor.port} />
      </CardContent>
    </Card>
  )
}
