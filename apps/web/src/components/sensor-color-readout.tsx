import { Badge } from "@workspace/ui/components/badge"
import { Text } from "@workspace/ui/components/text"

import { hsvToCss } from "../lib/color-utils"
import { m } from "../paraglide/messages"

interface SensorColorReadoutProps {
  port: string
  h: number
  s: number
  v: number
}

export function SensorColorReadout({ port, h, s, v }: SensorColorReadoutProps) {
  return (
    <div className="instrument-screen flex flex-col gap-3 rounded-md p-3">
      <div className="flex items-center gap-3">
        <Badge
          variant="outline"
          className="size-10 shrink-0 rounded-md"
          aria-label={m.sensor_color_swatch_aria({
            port,
            hue: h,
            sat: s,
            value: v,
          })}
          style={{ backgroundColor: hsvToCss(h, s, v) }}
        />
        <div className="flex min-w-0 flex-1 items-start justify-between gap-2">
          <div className="flex flex-col">
            <Text variant="caption">{m.sensor_color_metric_hue()}</Text>
            <Text variant="metric">{h}°</Text>
          </div>
          <div className="flex flex-col">
            <Text variant="caption">{m.sensor_color_metric_sat()}</Text>
            <Text variant="metric">{s}%</Text>
          </div>
          <div className="flex flex-col">
            <Text variant="caption">{m.sensor_color_metric_value()}</Text>
            <Text variant="metric">{v}%</Text>
          </div>
        </div>
      </div>
      <div
        role="img"
        aria-label={m.sensor_color_hue_chart_aria({ port, hue: h })}
        className="relative mx-1 h-3 rounded-full"
        style={{
          background:
            "linear-gradient(90deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)",
        }}
      >
        <span
          aria-hidden="true"
          className="absolute -inset-y-1 w-1.5 -translate-x-1/2 rounded-full border border-background bg-foreground ring-1 ring-foreground"
          style={{ left: `${Math.max(0, Math.min(360, h)) / 3.6}%` }}
        />
      </div>
      <div aria-hidden="true" className="flex justify-between">
        <Text variant="mono">0°</Text>
        <Text variant="mono">180°</Text>
        <Text variant="mono">360°</Text>
      </div>
    </div>
  )
}
