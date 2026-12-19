import { useState } from "react"
import type { UltrasonicSensorSnapshot } from "@workspace/client"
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
import { RotateCcwIcon } from "lucide-react"

import { setSimulatedUltrasonicMm } from "../lib/hub-registry"
import type { UltrasonicSample } from "../lib/telemetry-history"
import { HubBadge, type HubBadgeInfo } from "./hub-badge"
import { DistanceTelemetryChart } from "./telemetry-chart"

interface UltrasonicSensorCardProps {
  hubId: string
  sensor: UltrasonicSensorSnapshot
  samples: readonly UltrasonicSample[]
  isSimulated: boolean
  disabled?: boolean
  hubBadge?: HubBadgeInfo
  onResetMin: () => void
}

export function UltrasonicSensorCard({
  hubId,
  sensor,
  samples,
  isSimulated,
  disabled = false,
  hubBadge,
  onResetMin,
}: UltrasonicSensorCardProps) {
  const [simMm, setSimMm] = useState<number | null>(null)
  const outOfRange = sensor.distanceMm >= 2000
  const proximityPct = outOfRange
    ? 0
    : Math.max(0, Math.min(100, ((2000 - sensor.distanceMm) / 2000) * 100))
  const targetY = outOfRange
    ? 12
    : 64 - Math.max(0, Math.min(1, sensor.distanceMm / 2000)) * 48
  const minMarkerPct = Math.max(
    0,
    Math.min(100, ((2000 - sensor.minDistanceMm) / 2000) * 100)
  )

  const handleSimSlider = (values: number[]) => {
    const next = values[0] ?? 400
    setSimMm(next)
    setSimulatedUltrasonicMm(hubId, next)
  }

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
            <CardDescription>0–2000 mm</CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {hubBadge && <HubBadge {...hubBadge} />}
            {disabled ? (
              <Badge variant="outline">Disconnected</Badge>
            ) : outOfRange ? (
              <Badge variant="secondary">Out of range</Badge>
            ) : sensor.distanceMm <= 200 ? (
              <Badge variant="destructive">Near</Badge>
            ) : (
              <Badge variant="default">In range</Badge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <div className="grid gap-3 sm:grid-cols-[8.5rem_1fr]">
          <div className="instrument-screen relative flex flex-col items-center justify-between overflow-hidden rounded-md p-2.5">
            <div className="flex w-full items-center justify-between">
              <span className="text-[10px] font-medium tracking-widest text-muted-foreground uppercase">
                Sensor
              </span>
              <span
                aria-hidden="true"
                className={
                  disabled || outOfRange
                    ? "size-2 rounded-full bg-muted-foreground/35"
                    : "size-2 rounded-full bg-cyan-500"
                }
              />
            </div>

            <svg
              viewBox="0 0 100 108"
              className="h-28 w-24"
              aria-hidden="true"
            >
              {/* Sonar range arcs */}
              <path
                d="M 24 62 A 30 30 0 0 1 76 62"
                fill="none"
                stroke="rgba(34,211,238,0.18)"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
              <path
                d="M 14 48 A 42 42 0 0 1 86 48"
                fill="none"
                stroke="rgba(34,211,238,0.14)"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
              <path
                d="M 8 32 A 54 54 0 0 1 92 32"
                fill="none"
                stroke="rgba(34,211,238,0.1)"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />

              {/* Target echo bar */}
              {!outOfRange && !disabled && (
                <g>
                  <line
                    x1="28"
                    y1={targetY}
                    x2="72"
                    y2={targetY}
                    stroke="#22d3ee"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                  <line
                    x1="22"
                    y1={targetY}
                    x2="78"
                    y2={targetY}
                    stroke="#22d3ee"
                    strokeWidth="6"
                    strokeLinecap="round"
                    opacity="0.22"
                  />
                </g>
              )}

              {/* Dual-eye ultrasonic faceplate */}
              <rect
                x="12"
                y="70"
                width="76"
                height="32"
                rx="6"
                fill="var(--secondary)"
                stroke="var(--border)"
                strokeWidth="1.5"
              />
              {/* Left eye */}
              <circle
                cx="33"
                cy="86"
                r="11"
                fill="var(--background)"
                stroke={disabled ? "var(--muted-foreground)" : "#06b6d4"}
                strokeWidth="2"
              />
              <circle cx="33" cy="86" r="5" fill="var(--muted)" />
              {/* Right eye */}
              <circle
                cx="67"
                cy="86"
                r="11"
                fill="var(--background)"
                stroke={disabled ? "var(--muted-foreground)" : "#06b6d4"}
                strokeWidth="2"
              />
              <circle cx="67" cy="86" r="5" fill="var(--muted)" />
            </svg>

            <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
              {outOfRange ? "≥ 200 cm" : `${(sensor.distanceMm / 10).toFixed(1)} cm`}
            </span>
          </div>

          <div className="flex flex-col justify-between gap-3">
            <div className="instrument-screen grid grid-cols-3 gap-2 rounded-md p-3 font-mono tabular-nums">
              <div className="flex flex-col">
                <span className="text-[10px] text-muted-foreground">
                  DISTANCE
                </span>
                <span className="text-base font-semibold text-cyan-600 dark:text-cyan-400">
                  {outOfRange ? "—" : `${sensor.distanceMm} mm`}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-muted-foreground">METERS</span>
                <span className="text-base font-semibold text-foreground">
                  {outOfRange ? "—" : `${(sensor.distanceMm / 1000).toFixed(2)} m`}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-muted-foreground">CLOSEST</span>
                <span className="text-base font-semibold text-primary">
                  {sensor.minDistanceMm >= 2000
                    ? "—"
                    : `${sensor.minDistanceMm} mm`}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Meter
                value={proximityPct}
                min={0}
                max={100}
                getValueLabel={() =>
                  outOfRange
                    ? "Out of range"
                    : `${sensor.distanceMm} millimeters`
                }
              >
                <div className="flex items-center justify-between">
                  <MeterLabel>Target Proximity</MeterLabel>
                  <div className="flex items-center gap-2">
                    <MeterValue>
                      {outOfRange ? "Out of range" : `${sensor.distanceMm} mm`}
                    </MeterValue>
                    <Button
                      variant="ghost"
                      size="xs"
                      disabled={sensor.minDistanceMm >= 2000}
                      onClick={onResetMin}
                      aria-label={`Reset closest distance for port ${sensor.port}`}
                    >
                      <RotateCcwIcon className="size-3" />
                      Reset Min
                    </Button>
                  </div>
                </div>
                <MeterTrack className="h-3">
                  <MeterIndicator className="bg-gradient-to-r from-sky-500 via-cyan-400 to-emerald-400" />
                  {sensor.minDistanceMm < 2000 && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 w-0.5 bg-foreground"
                      style={{ left: `${minMarkerPct}%` }}
                    />
                  )}
                </MeterTrack>
              </Meter>
            </div>

            {isSimulated && (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    Test Distance
                  </span>
                  <span className="font-mono tabular-nums">
                    {simMm === null ? "Auto wave" : `${simMm} mm`}
                  </span>
                </div>
                <Slider
                  variant="fader"
                  min={40}
                  max={2000}
                  step={10}
                  value={[simMm ?? sensor.distanceMm]}
                  disabled={disabled}
                  onValueChange={handleSimSlider}
                  thumbLabel={`Simulated distance on port ${sensor.port}`}
                />
              </div>
            )}
          </div>
        </div>

        <DistanceTelemetryChart samples={samples} port={sensor.port} />
      </CardContent>
    </Card>
  )
}
