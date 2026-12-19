import { useEffect, useRef, useState } from "react"
import { PORT_NAMES, type HubSnapshot, type PortName } from "@workspace/client"

import type { HubEntry } from "./hub-registry"
import { normalizeDisplaySpeed } from "./motor-display"

export interface MotorSample {
  readonly t: number
  readonly speed: number
  readonly load: number
  readonly angle: number
}

export interface ForceSample {
  readonly t: number
  readonly forceN: number
}

export interface ColorSample {
  readonly t: number
  readonly reflection: number
  readonly v: number
}

export interface UltrasonicSample {
  readonly t: number
  readonly distanceMm: number
}

export interface ColorDistanceSample {
  readonly t: number
  readonly distancePct: number
  readonly reflection: number
}

export interface ImuSample {
  readonly t: number
  readonly pitch: number
  readonly roll: number
  readonly heading: number
}

export interface TelemetryHistory {
  readonly motors: Readonly<Partial<Record<PortName, readonly MotorSample[]>>>
  readonly forceSensors: Readonly<
    Partial<Record<PortName, readonly ForceSample[]>>
  >
  readonly colorSensors: Readonly<
    Partial<Record<PortName, readonly ColorSample[]>>
  >
  readonly ultrasonicSensors: Readonly<
    Partial<Record<PortName, readonly UltrasonicSample[]>>
  >
  readonly colorDistanceSensors: Readonly<
    Partial<Record<PortName, readonly ColorDistanceSample[]>>
  >
  readonly imu: readonly ImuSample[]
}

const MAX_SAMPLES = 90
const SAMPLE_INTERVAL_MS = 100

export const EMPTY_TELEMETRY_HISTORY: TelemetryHistory = {
  motors: {},
  forceSensors: {},
  colorSensors: {},
  ultrasonicSensors: {},
  colorDistanceSensors: {},
  imu: [],
}

function appendCapped<T>(
  prev: readonly T[] | undefined,
  item: T
): readonly T[] {
  if (!prev || prev.length === 0) {
    return [item]
  }
  if (prev.length >= MAX_SAMPLES) {
    return [...prev.slice(prev.length - MAX_SAMPLES + 1), item]
  }
  return [...prev, item]
}

function sampleHubSnapshot(
  prev: TelemetryHistory,
  current: HubSnapshot,
  t: number
): TelemetryHistory {
  const nextMotors: Partial<Record<PortName, readonly MotorSample[]>> = {
    ...prev.motors,
  }
  for (const port of PORT_NAMES) {
    const motor = current.motors[port]
    if (motor) {
      nextMotors[port] = appendCapped(prev.motors[port], {
        t,
        speed: normalizeDisplaySpeed(motor.speed),
        load: motor.load,
        angle: motor.angle,
      })
    }
  }

  const nextForce: Partial<Record<PortName, readonly ForceSample[]>> = {
    ...prev.forceSensors,
  }
  for (const port of PORT_NAMES) {
    const sensor = current.forceSensors[port]
    if (sensor) {
      nextForce[port] = appendCapped(prev.forceSensors[port], {
        t,
        forceN: sensor.forceN,
      })
    }
  }

  const nextColor: Partial<Record<PortName, readonly ColorSample[]>> = {
    ...prev.colorSensors,
  }
  for (const port of PORT_NAMES) {
    const sensor = current.colorSensors[port]
    if (sensor) {
      nextColor[port] = appendCapped(prev.colorSensors[port], {
        t,
        reflection: sensor.reflection,
        v: sensor.v,
      })
    }
  }

  const nextUltrasonic: Partial<Record<PortName, readonly UltrasonicSample[]>> =
    {
      ...prev.ultrasonicSensors,
    }
  for (const port of PORT_NAMES) {
    const sensor = current.ultrasonicSensors[port]
    if (sensor) {
      nextUltrasonic[port] = appendCapped(prev.ultrasonicSensors[port], {
        t,
        distanceMm: sensor.distanceMm,
      })
    }
  }

  const nextColorDistance: Partial<
    Record<PortName, readonly ColorDistanceSample[]>
  > = {
    ...prev.colorDistanceSensors,
  }
  for (const port of PORT_NAMES) {
    const sensor = current.colorDistanceSensors[port]
    if (sensor) {
      nextColorDistance[port] = appendCapped(prev.colorDistanceSensors[port], {
        t,
        distancePct: sensor.distancePct,
        reflection: sensor.reflection,
      })
    }
  }

  const nextImu = appendCapped(prev.imu, {
    t,
    pitch: current.imu.pitch,
    roll: current.imu.roll,
    heading: current.imu.heading,
  })

  return {
    motors: nextMotors,
    forceSensors: nextForce,
    colorSensors: nextColor,
    ultrasonicSensors: nextUltrasonic,
    colorDistanceSensors: nextColorDistance,
    imu: nextImu,
  }
}

export function useMultiHubTelemetryHistory(
  hubs: readonly HubEntry[]
): Readonly<Record<string, TelemetryHistory>> {
  const [histories, setHistories] = useState<Record<string, TelemetryHistory>>(
    {}
  )
  const hubsRef = useRef<readonly HubEntry[]>(hubs)
  const startTimesRef = useRef<Map<string, number>>(new Map())

  hubsRef.current = hubs
  const hasAnyHub = hubs.length > 0

  useEffect(() => {
    if (!hasAnyHub) {
      startTimesRef.current.clear()
      setHistories({})
      return
    }

    const timer = setInterval(() => {
      const currentHubs = hubsRef.current
      const activeIds = new Set(currentHubs.map((entry) => entry.id))
      const now = Date.now()

      for (const id of startTimesRef.current.keys()) {
        if (!activeIds.has(id)) {
          startTimesRef.current.delete(id)
        }
      }

      setHistories((prev) => {
        const next: Record<string, TelemetryHistory> = {}
        for (const entry of currentHubs) {
          const existing = prev[entry.id] ?? EMPTY_TELEMETRY_HISTORY
          if (entry.snapshot.connectionState !== "connected") {
            next[entry.id] = existing
            continue
          }
          let origin = startTimesRef.current.get(entry.id)
          if (origin === undefined) {
            origin = now
            startTimesRef.current.set(entry.id, origin)
          }
          const t = Number(((now - origin) / 1000).toFixed(2))
          next[entry.id] = sampleHubSnapshot(existing, entry.snapshot, t)
        }
        return next
      })
    }, SAMPLE_INTERVAL_MS)

    return () => {
      clearInterval(timer)
    }
  }, [hasAnyHub])

  return histories
}
