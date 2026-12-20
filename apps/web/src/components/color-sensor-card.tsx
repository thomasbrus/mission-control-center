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
import { m } from "../paraglide/messages"
import { HubBadge, type HubBadgeInfo } from "./hub-badge"
import { ColorSensorSchematic } from "./lego-schematics"
import { SensorColorReadout } from "./sensor-color-readout"
import { ReflectionTelemetryChart } from "./telemetry-chart"

interface ColorSensorCardProps {
  id?: string
  sensor: ColorSensorSnapshot
  samples: readonly ColorSample[]
  disabled?: boolean
  hubBadge?: HubBadgeInfo
}

export function ColorSensorCard({
  id,
  sensor,
  samples,
  disabled = false,
  hubBadge,
}: ColorSensorCardProps) {
  const hasColor = sensor.colorName !== "None"
  const liveRgb = hsvToCss(sensor.h, sensor.s, sensor.v)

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
            <CardDescription>{m.sensor_color_description()}</CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {hubBadge && <HubBadge {...hubBadge} />}
            {disabled ? (
              <Badge variant="outline">{m.common_disconnected()}</Badge>
            ) : (
              <Badge variant="outline" className="gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-3 rounded-sm border border-border"
                  style={{ backgroundColor: hasColor ? liveRgb : undefined }}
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
            <ColorSensorSchematic
              liveRgb={liveRgb}
              hasColor={hasColor}
              disabled={disabled}
              className="relative z-10 size-24"
            />
          </div>

          <div className="flex flex-col justify-between gap-3">
            <SensorColorReadout
              port={sensor.port}
              h={sensor.h}
              s={sensor.s}
              v={sensor.v}
            />

            <div className="flex flex-col gap-1.5">
              <Meter
                value={sensor.reflection}
                min={0}
                max={100}
                getValueLabel={(v) =>
                  m.sensor_color_meter_value_aria({ value: v })
                }
              >
                <div className="flex items-center justify-between">
                  <MeterLabel>{m.sensor_color_meter_label()}</MeterLabel>
                  <MeterValue>{sensor.reflection}%</MeterValue>
                </div>
                <MeterTrack className="h-3">
                  <MeterIndicator className="bg-gradient-to-r from-neutral-700 to-neutral-400 dark:from-neutral-500 dark:to-neutral-100" />
                </MeterTrack>
              </Meter>
            </div>
          </div>
        </div>

        <ReflectionTelemetryChart samples={samples} port={sensor.port} />
      </CardContent>
    </Card>
  )
}
