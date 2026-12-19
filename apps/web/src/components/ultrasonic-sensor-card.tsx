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

import { getDeviceCardClassName } from "../lib/device-anchor"
import { setSimulatedUltrasonicMm } from "../lib/hub-registry"
import type { UltrasonicSample } from "../lib/telemetry-history"
import { HubBadge, type HubBadgeInfo } from "./hub-badge"
import { UltrasonicSensorSchematic } from "./lego-schematics"
import { DistanceTelemetryChart } from "./telemetry-chart"

interface UltrasonicSensorCardProps {
  id?: string
  highlighted?: boolean
  hubId: string
  sensor: UltrasonicSensorSnapshot
  samples: readonly UltrasonicSample[]
  isSimulated: boolean
  disabled?: boolean
  hubBadge?: HubBadgeInfo
  onResetMin: () => void
}

export function UltrasonicSensorCard({
  id,
  highlighted = false,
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
    <Card
      id={id}
      tabIndex={id ? -1 : undefined}
      data-highlighted={highlighted ? "true" : undefined}
      className={getDeviceCardClassName(highlighted)}
    >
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
          <div className="instrument-screen relative flex flex-col items-center justify-center gap-1.5 overflow-hidden rounded-md p-2.5">
            <UltrasonicSensorSchematic
              distanceMm={sensor.distanceMm}
              outOfRange={outOfRange}
              disabled={disabled}
              className="h-28 w-26"
            />

            <span className="font-mono text-xs text-foreground tabular-nums">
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
