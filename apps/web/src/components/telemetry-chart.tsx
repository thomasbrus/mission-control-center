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
import { m } from "../paraglide/messages"

export type MotorChartMetric = "speed" | "angle" | "load"

export function computeAngleDomain(
  samples: readonly Pick<MotorSample, "angle">[]
): [number, number] {
  if (samples.length === 0) {
    return [-45, 45]
  }
  let min = Infinity
  let max = -Infinity
  for (const sample of samples) {
    if (sample.angle < min) min = sample.angle
    if (sample.angle > max) max = sample.angle
  }
  const span = max - min
  if (span === 0) {
    return [min - 45, max + 45]
  }
  const pad = Math.max(10, Math.ceil(span * 0.15))
  return [Math.floor(min - pad), Math.ceil(max + pad)]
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

  const yDomain = useMemo((): [number, number] => {
    if (metric === "speed") {
      return [-maxSpeed, maxSpeed]
    }
    if (metric === "angle") {
      return computeAngleDomain(rows)
    }
    return [0, Math.max(100, maxTorque)]
  }, [metric, maxSpeed, maxTorque, rows])

  const accent =
    metric === "speed"
      ? "var(--chart-1)"
      : metric === "angle"
        ? "var(--chart-4)"
        : "var(--chart-2)"

  const showZeroRule =
    metric === "speed" ||
    (metric === "angle" && yDomain[0] <= 0 && yDomain[1] >= 0)

  const definition = useMemo(() => {
    const yTicks =
      metric === "speed"
        ? [-maxSpeed, 0, maxSpeed]
        : metric === "angle"
          ? [yDomain[0], Math.round((yDomain[0] + yDomain[1]) / 2), yDomain[1]]
          : [0, Math.round(yDomain[1] / 2), yDomain[1]]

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
        areaY(rows, {
          x: "t",
          y: metric,
          fill: accent,
          fillOpacity: 0.14,
        }),
        lineY(rows, {
          x: "t",
          y: metric,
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
          scale: scaleLinear,
          domain: yDomain,
          grid: true,
          axis: {
            ticks: {
              values: yTicks,
              format: (value) =>
                metric === "angle"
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
        left: metric === "angle" ? 44 : 38,
      },
      theme: {
        foreground: "var(--instrument-screen-muted)",
        grid: "var(--border)",
        axis: "var(--border)",
      },
    })
  }, [rows, metric, accent, showZeroRule, maxSpeed, xDomain, yDomain])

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
          scale: scaleLinear,
          domain: [0, 10],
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
  accent = "var(--chart-1)",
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
          scale: scaleLinear,
          domain: [0, 100],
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
          scale: scaleLinear,
          domain: [0, 2000],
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
          scale: scaleLinear,
          domain: [0, 100],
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
