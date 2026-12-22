import { useMemo } from "react"
import { areaY, defineChart, lineY, ruleY } from "@tanstack/charts"
import { Chart } from "@tanstack/charts/react"
import { scaleLinear } from "@tanstack/charts/scales/linear"

import type {
  ColorDistanceSample,
  ColorSample,
  ForceSample,
  MotorSample,
  UltrasonicSample,
} from "../lib/telemetry-history"
import {
  FULL_TURN_DEG,
  HALF_TURN_DEG,
  toMotorPosition,
} from "../lib/motor-display"
import { m } from "../paraglide/messages"

/**
 * Passing the `scaleLinear` factory makes the chart infer its domain from the
 * data, so fixed vertical bounds need a pre-configured scale instance.
 */
function fixedLinearScale(domain: [number, number]) {
  return scaleLinear(domain, [0, 1]).clamp(true)
}

export type MotorChartMetric = "speed" | "position" | "load"

interface PositionRow {
  t: number
  position: number | null
}

function range(start: number, end: number): number[] {
  return Array.from(
    { length: Math.max(0, end - start + 1) },
    (_, i) => start + i
  )
}

/**
 * Converts accumulated rotation angles into positions (-180° to 180°). Each
 * wrap extends the line to the chart edge and splits it with a null gap, so
 * wraps don't render as vertical jumps across the chart.
 */
export function toPositionSamples(
  samples: readonly Pick<MotorSample, "t" | "angle">[]
): PositionRow[] {
  const turnOf = (angle: number) =>
    Math.floor((angle + HALF_TURN_DEG) / FULL_TURN_DEG)
  const rows: PositionRow[] = []
  samples.forEach((sample, index) => {
    const previous = samples[index - 1]
    if (previous) {
      const from = previous.angle
      const to = sample.angle
      const rising = to > from
      const crossed = rising
        ? range(turnOf(from) + 1, turnOf(to))
        : range(turnOf(to) + 1, turnOf(from)).reverse()
      for (const turn of crossed) {
        const boundary = turn * FULL_TURN_DEG - HALF_TURN_DEG
        const t =
          previous.t +
          ((boundary - from) / (to - from)) * (sample.t - previous.t)
        rows.push(
          { t, position: rising ? HALF_TURN_DEG : -HALF_TURN_DEG },
          { t, position: null },
          { t, position: rising ? -HALF_TURN_DEG : HALF_TURN_DEG }
        )
      }
    }
    rows.push({ t: sample.t, position: toMotorPosition(sample.angle) })
  })
  return rows
}

interface MotorTelemetryChartProps {
  samples: readonly MotorSample[]
  metric: MotorChartMetric
  maxSpeed: number
  maxTorque: number
  port: string
}

export function MotorTelemetryChart({
  samples,
  metric,
  maxSpeed,
  maxTorque,
  port,
}: MotorTelemetryChartProps) {
  const rows = useMemo(() => {
    if (samples.length >= 2) {
      return samples
    }
    return [
      { t: 0, speed: 0, load: 0, angle: 0 },
      { t: 1, speed: 0, load: 0, angle: 0 },
    ]
  }, [samples])

  const xDomain = useMemo((): [number, number] => {
    const first = rows[0]?.t ?? 0
    const last = rows[rows.length - 1]?.t ?? 1
    return last > first ? [first, last] : [first, first + 1]
  }, [rows])

  const points = useMemo(
    () =>
      metric === "position"
        ? toPositionSamples(rows).map(({ t, position }, index) => ({
            id: `${t}-${index}`,
            t,
            value: position,
          }))
        : rows.map((row, index) => ({
            id: `${row.t}-${index}`,
            t: row.t,
            value: row[metric],
          })),
    [rows, metric]
  )

  const yDomain = useMemo((): [number, number] => {
    if (metric === "speed") {
      return [-maxSpeed, maxSpeed]
    }
    if (metric === "position") {
      return [-HALF_TURN_DEG, HALF_TURN_DEG]
    }
    return [0, Math.max(100, maxTorque)]
  }, [metric, maxSpeed, maxTorque])

  const accent =
    metric === "speed"
      ? "var(--chart-1)"
      : metric === "position"
        ? "var(--chart-4)"
        : "var(--chart-2)"

  const showZeroRule = metric !== "load"

  const definition = useMemo(() => {
    const yTicks =
      metric === "load"
        ? [0, Math.round(yDomain[1] / 2), yDomain[1]]
        : [yDomain[0], 0, yDomain[1]]

    return defineChart({
      marks: [
        ...(showZeroRule
          ? [
              ruleY([0], {
                y: (v) => v,
                stroke: "var(--muted-foreground)",
                strokeOpacity: 0.35,
                strokeDasharray: "3 3",
              }),
            ]
          : []),
        areaY(points, {
          key: "id",
          x: "t",
          y1: 0,
          y2: "value",
          fill: accent,
          fillOpacity: 0.14,
        }),
        lineY(points, {
          key: "id",
          x: "t",
          y: "value",
          stroke: accent,
          strokeWidth: 2,
        }),
      ],
      scales: {
        x: {
          scale: scaleLinear,
          domain: xDomain,
          axis: false,
        },
        y: {
          scale: fixedLinearScale(yDomain),
          grid: true,
          axis: {
            ticks: {
              values: yTicks,
              format: (value) =>
                metric === "position"
                  ? `${Math.round(value)}°`
                  : `${Math.round(value)}`,
            },
          },
        },
      },
      margin: {
        top: 8,
        right: 8,
        bottom: 8,
        left: metric === "position" ? 44 : 38,
      },
      theme: {
        foreground: "var(--instrument-screen-muted)",
        grid: "var(--border)",
        axis: "var(--border)",
      },
    })
  }, [points, metric, accent, showZeroRule, xDomain, yDomain])

  return (
    <div className="instrument-screen overflow-hidden rounded-md px-2 py-1.5">
      <Chart
        definition={definition}
        height={112}
        initialWidth={320}
        ariaLabel={m.chart_motor_aria({ port, metric })}
      />
    </div>
  )
}

interface ForceTelemetryChartProps {
  samples: readonly ForceSample[]
  port: string
}

export function ForceTelemetryChart({
  samples,
  port,
}: ForceTelemetryChartProps) {
  const rows = useMemo(() => {
    if (samples.length >= 2) {
      return samples
    }
    return [
      { t: 0, forceN: 0 },
      { t: 1, forceN: 0 },
    ]
  }, [samples])

  const xDomain = useMemo((): [number, number] => {
    const first = rows[0]?.t ?? 0
    const last = rows[rows.length - 1]?.t ?? 1
    return last > first ? [first, last] : [first, first + 1]
  }, [rows])

  const definition = useMemo(() => {
    return defineChart({
      marks: [
        ruleY([0.5], {
          y: (v) => v,
          stroke: "rgba(244,63,94,0.35)",
          strokeDasharray: "3 3",
        }),
        areaY(rows, {
          x: "t",
          y: "forceN",
          fill: "#fb7185",
          fillOpacity: 0.22,
        }),
        lineY(rows, {
          x: "t",
          y: "forceN",
          stroke: "#f43f5e",
          strokeWidth: 2,
        }),
      ],
      scales: {
        x: {
          scale: scaleLinear,
          domain: xDomain,
          axis: false,
        },
        y: {
          scale: fixedLinearScale([0, 10]),
          grid: true,
          axis: {
            ticks: {
              values: [0, 5, 10],
              format: (value) => `${value}N`,
            },
          },
        },
      },
      margin: { top: 8, right: 8, bottom: 8, left: 32 },
      theme: {
        foreground: "var(--instrument-screen-muted)",
        grid: "var(--border)",
        axis: "var(--border)",
      },
    })
  }, [rows, xDomain])

  return (
    <div className="instrument-screen flex h-full items-center overflow-hidden rounded-md px-2 py-1.5">
      <Chart
        definition={definition}
        height={108}
        initialWidth={320}
        ariaLabel={m.chart_force_aria({ port })}
      />
    </div>
  )
}

interface ReflectionTelemetryChartProps {
  samples: readonly ColorSample[]
  port: string
  accent?: string
}

export function ReflectionTelemetryChart({
  samples,
  port,
  accent = "var(--muted-foreground)",
}: ReflectionTelemetryChartProps) {
  const rows = useMemo(() => {
    if (samples.length >= 2) {
      return samples
    }
    return [
      { t: 0, reflection: 0, v: 0 },
      { t: 1, reflection: 0, v: 0 },
    ]
  }, [samples])

  const xDomain = useMemo((): [number, number] => {
    const first = rows[0]?.t ?? 0
    const last = rows[rows.length - 1]?.t ?? 1
    return last > first ? [first, last] : [first, first + 1]
  }, [rows])

  const definition = useMemo(() => {
    return defineChart({
      marks: [
        areaY(rows, {
          x: "t",
          y: "reflection",
          fill: accent,
          fillOpacity: 0.2,
        }),
        lineY(rows, {
          x: "t",
          y: "reflection",
          stroke: accent,
          strokeWidth: 2,
        }),
      ],
      scales: {
        x: {
          scale: scaleLinear,
          domain: xDomain,
          axis: false,
        },
        y: {
          scale: fixedLinearScale([0, 100]),
          grid: true,
          axis: {
            ticks: {
              values: [0, 50, 100],
              format: (value) => `${value}%`,
            },
          },
        },
      },
      margin: { top: 8, right: 8, bottom: 8, left: 36 },
      theme: {
        foreground: "var(--instrument-screen-muted)",
        grid: "var(--border)",
        axis: "var(--border)",
      },
    })
  }, [rows, xDomain, accent])

  return (
    <div className="instrument-screen overflow-hidden rounded-md px-2 py-1.5">
      <Chart
        definition={definition}
        height={108}
        initialWidth={320}
        ariaLabel={m.chart_color_aria({ port })}
      />
    </div>
  )
}

interface DistanceTelemetryChartProps {
  samples: readonly UltrasonicSample[]
  port: string
}

export function DistanceTelemetryChart({
  samples,
  port,
}: DistanceTelemetryChartProps) {
  const rows = useMemo(() => {
    if (samples.length >= 2) {
      return samples
    }
    return [
      { t: 0, distanceMm: 0 },
      { t: 1, distanceMm: 0 },
    ]
  }, [samples])

  const xDomain = useMemo((): [number, number] => {
    const first = rows[0]?.t ?? 0
    const last = rows[rows.length - 1]?.t ?? 1
    return last > first ? [first, last] : [first, first + 1]
  }, [rows])

  const definition = useMemo(() => {
    return defineChart({
      marks: [
        ruleY([200], {
          y: (v) => v,
          stroke: "rgba(34,211,238,0.35)",
          strokeDasharray: "3 3",
        }),
        areaY(rows, {
          x: "t",
          y: "distanceMm",
          fill: "#22d3ee",
          fillOpacity: 0.18,
        }),
        lineY(rows, {
          x: "t",
          y: "distanceMm",
          stroke: "#06b6d4",
          strokeWidth: 2,
        }),
      ],
      scales: {
        x: {
          scale: scaleLinear,
          domain: xDomain,
          axis: false,
        },
        y: {
          scale: fixedLinearScale([0, 2000]),
          grid: true,
          axis: {
            ticks: {
              values: [0, 1000, 2000],
              format: (value) => `${value}`,
            },
          },
        },
      },
      margin: { top: 8, right: 8, bottom: 8, left: 40 },
      theme: {
        foreground: "var(--instrument-screen-muted)",
        grid: "var(--border)",
        axis: "var(--border)",
      },
    })
  }, [rows, xDomain])

  return (
    <div className="instrument-screen overflow-hidden rounded-md px-2 py-1.5">
      <Chart
        definition={definition}
        height={108}
        initialWidth={320}
        ariaLabel={m.chart_ultrasonic_aria({ port })}
      />
    </div>
  )
}

interface ProximityTelemetryChartProps {
  samples: readonly ColorDistanceSample[]
  port: string
}

export function ProximityTelemetryChart({
  samples,
  port,
}: ProximityTelemetryChartProps) {
  const rows = useMemo(() => {
    if (samples.length >= 2) {
      return samples
    }
    return [
      { t: 0, distancePct: 0, reflection: 0 },
      { t: 1, distancePct: 0, reflection: 0 },
    ]
  }, [samples])

  const xDomain = useMemo((): [number, number] => {
    const first = rows[0]?.t ?? 0
    const last = rows[rows.length - 1]?.t ?? 1
    return last > first ? [first, last] : [first, first + 1]
  }, [rows])

  const definition = useMemo(() => {
    return defineChart({
      marks: [
        areaY(rows, {
          x: "t",
          y: "distancePct",
          fill: "#34d399",
          fillOpacity: 0.18,
        }),
        lineY(rows, {
          x: "t",
          y: "distancePct",
          stroke: "#10b981",
          strokeWidth: 2,
        }),
      ],
      scales: {
        x: {
          scale: scaleLinear,
          domain: xDomain,
          axis: false,
        },
        y: {
          scale: fixedLinearScale([0, 100]),
          grid: true,
          axis: {
            ticks: {
              values: [0, 50, 100],
              format: (value) => `${value}%`,
            },
          },
        },
      },
      margin: { top: 8, right: 8, bottom: 8, left: 36 },
      theme: {
        foreground: "var(--instrument-screen-muted)",
        grid: "var(--border)",
        axis: "var(--border)",
      },
    })
  }, [rows, xDomain])

  return (
    <div className="instrument-screen overflow-hidden rounded-md px-2 py-1.5">
      <Chart
        definition={definition}
        height={108}
        initialWidth={320}
        ariaLabel={m.chart_color_distance_aria({ port })}
      />
    </div>
  )
}
