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
import { m } from "../paraglide/messages"
import { HubBadge, type HubBadgeInfo } from "./hub-badge"
import { ForceSensorSchematic } from "./lego-schematics"
import { ForceTelemetryChart } from "./telemetry-chart"

interface ForceSensorCardProps {
  id?: string
  hubId: string
  sensor: ForceSensorSnapshot
  samples: readonly ForceSample[]
  isSimulated: boolean
  disabled?: boolean
  wide?: boolean
  hubBadge?: HubBadgeInfo
  onResetPeak: () => void
}

export function ForceSensorCard({
  id,
  hubId,
  sensor,
  samples,
  isSimulated,
  disabled = false,
  wide = false,
  hubBadge,
  onResetPeak,
}: ForceSensorCardProps) {
  const [simSlider, setSimSlider] = useState(0)

  const peakPct = Math.max(0, Math.min(100, (sensor.peakForceN / 10) * 100))

  const handlePlungerPressStart = () => {
    if (!isSimulated || disabled) return
    setSimSlider(7.5)
    setSimulatedForce(hubId, 7.5)
  }

  const handlePlungerPressEnd = () => {
    if (!isSimulated || disabled) return
    setSimSlider(0)
    setSimulatedForce(hubId, 0)
  }

  const handleSimSlider = (values: number[]) => {
    const next = values[0] ?? 0
    setSimSlider(next)
    setSimulatedForce(hubId, next)
  }

  return (
    <Card
      id={id}
      tabIndex={id ? -1 : undefined}
      className="scroll-mt-4 focus:outline-none lg:scroll-mt-6"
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
            <CardDescription>{m.sensor_force_description()}</CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {hubBadge && <HubBadge {...hubBadge} />}
            {disabled ? (
              <Badge variant="outline">{m.common_disconnected()}</Badge>
            ) : sensor.pressed ? (
              <Badge variant="destructive">
                {m.sensor_force_status_pressed()}
              </Badge>
            ) : sensor.touched ? (
              <Badge variant="default">{m.sensor_force_status_touched()}</Badge>
            ) : (
              <Badge variant="secondary">
                {m.sensor_force_status_released()}
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent
        className={cn(wide && "grid gap-4 xl:grid-cols-2 xl:items-stretch")}
      >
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
                ? m.sensor_force_sim_button_aria({ port: sensor.port })
                : m.sensor_force_button_aria({ port: sensor.port })
            }
            className={cn(
              "instrument-screen group relative flex flex-col items-center justify-center gap-1.5 rounded-md p-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isSimulated && !disabled ? "cursor-pointer" : "cursor-default"
            )}
          >
            <ForceSensorSchematic
              forceN={sensor.forceN}
              distanceMm={sensor.distanceMm}
              touched={sensor.touched}
              pressed={sensor.pressed}
              className="h-28 w-26"
            />

            {isSimulated && (
              <span className="font-mono text-xs text-foreground">
                {m.sensor_force_hold_to_press()}
              </span>
            )}
          </button>

          <div className="flex flex-col justify-between gap-3">
            <div className="instrument-screen grid grid-cols-3 gap-2 rounded-md p-3 font-mono tabular-nums">
              <div className="flex flex-col">
                <span className="text-[10px] text-muted-foreground uppercase">
                  {m.sensor_force_metric_force()}
                </span>
                <span className="text-base font-semibold text-rose-600 dark:text-rose-400">
                  {sensor.forceN.toFixed(1)} N
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-muted-foreground uppercase">
                  {m.sensor_force_metric_travel()}
                </span>
                <span className="text-base font-semibold text-foreground">
                  {sensor.distanceMm.toFixed(1)} mm
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-muted-foreground uppercase">
                  {m.sensor_force_metric_peak()}
                </span>
                <span className="text-base font-semibold text-primary">
                  {sensor.peakForceN.toFixed(1)} N
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Meter
                value={sensor.forceN}
                min={0}
                max={10}
                getValueLabel={(v) =>
                  m.sensor_force_meter_value_aria({ value: v.toFixed(1) })
                }
              >
                <div className="flex items-center justify-between">
                  <MeterLabel>{m.sensor_force_meter_label()}</MeterLabel>
                  <div className="flex items-center gap-2">
                    <MeterValue>{sensor.forceN.toFixed(1)} / 10 N</MeterValue>
                    <Button
                      variant="ghost"
                      size="xs"
                      disabled={sensor.peakForceN === 0}
                      onClick={onResetPeak}
                      aria-label={m.sensor_force_reset_peak_aria({
                        port: sensor.port,
                      })}
                    >
                      <RotateCcwIcon className="size-3" />
                      {m.sensor_force_reset_peak()}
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
                    {m.sensor_force_test_label()}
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
                  thumbLabel={m.sensor_force_sim_slider_aria({
                    port: sensor.port,
                  })}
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
