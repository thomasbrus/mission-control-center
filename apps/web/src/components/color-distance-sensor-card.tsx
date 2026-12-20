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
import { m } from "../paraglide/messages"
import { HubBadge, type HubBadgeInfo } from "./hub-badge"
import { ColorDistanceSensorSchematic } from "./lego-schematics"
import { ProximityTelemetryChart } from "./telemetry-chart"

interface ColorDistanceSensorCardProps {
  id?: string
  sensor: ColorDistanceSensorSnapshot
  samples: readonly ColorDistanceSample[]
  disabled?: boolean
  hubBadge?: HubBadgeInfo
}

export function ColorDistanceSensorCard({
  id,
  sensor,
  samples,
  disabled = false,
  hubBadge,
}: ColorDistanceSensorCardProps) {
  const hasColor = sensor.colorName !== "None"
  const liveRgb = hsvToCss(sensor.h, sensor.s, Math.max(12, sensor.v))
  const nearnessPct = Math.max(0, Math.min(100, 100 - sensor.distancePct))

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
            <CardDescription>
              {m.sensor_color_distance_description()}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {hubBadge && <HubBadge {...hubBadge} />}
            {disabled ? (
              <Badge variant="outline">{m.common_disconnected()}</Badge>
            ) : (
              <Badge
                variant={hasColor ? "default" : "secondary"}
                className="gap-1.5"
              >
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
          <div className="instrument-screen relative flex flex-col items-center justify-center gap-1.5 overflow-hidden rounded-md p-2.5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 transition-opacity duration-200"
              style={{
                opacity: disabled ? 0.04 : 0.16,
                background: `radial-gradient(circle at 35% 78%, ${liveRgb} 0%, transparent 60%)`,
              }}
            />

            <ColorDistanceSensorSchematic
              liveRgb={liveRgb}
              hasColor={hasColor}
              distancePct={sensor.distancePct}
              disabled={disabled}
              className="relative z-10 h-28 w-26"
            />

            <span className="relative z-10 font-mono text-xs text-foreground tabular-nums">
              {m.sensor_color_distance_readout({
                distance: sensor.distancePct,
              })}
            </span>
          </div>

          <div className="flex flex-col justify-between gap-3">
            <div className="instrument-screen grid grid-cols-3 gap-2 rounded-md p-3 font-mono tabular-nums">
              <div className="flex flex-col">
                <span className="text-[10px] text-muted-foreground uppercase">
                  {m.sensor_color_distance_metric_dist()}
                </span>
                <span className="text-base font-semibold text-emerald-600 dark:text-emerald-400">
                  {sensor.distancePct}%
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-muted-foreground uppercase">
                  {m.sensor_color_metric_reflect()}
                </span>
                <span className="text-base font-semibold text-foreground">
                  {sensor.reflection}%
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-muted-foreground uppercase">
                  {m.sensor_color_metric_hue()}
                </span>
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
                getValueLabel={() =>
                  m.sensor_color_distance_meter_value_aria({
                    distance: sensor.distancePct,
                  })
                }
              >
                <div className="flex items-center justify-between">
                  <MeterLabel>
                    {m.sensor_color_distance_meter_label()}
                  </MeterLabel>
                  <MeterValue>
                    {m.sensor_color_distance_readout({
                      distance: sensor.distancePct,
                    })}
                  </MeterValue>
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
