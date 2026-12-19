import { useEffect, useRef, useState } from "react"
import { PORT_NAMES, type HubSnapshot, type PortName } from "@workspace/client"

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

const EMPTY_HISTORY: TelemetryHistory = {
  motors: {},
  forceSensors: {},
  colorSensors: {},
  ultrasonicSensors: {},
  colorDistanceSensors: {},
  imu: [],
}

function appendCapped<T>(prev: readonly T[] | undefined, item: T): readonly T[] {
  if (!prev || prev.length === 0) {
    return [item]
  }
  if (prev.length >= MAX_SAMPLES) {
    return [...prev.slice(prev.length - MAX_SAMPLES + 1), item]
  }
  return [...prev, item]
}

export function useTelemetryHistory(
  snapshot: HubSnapshot | null
): TelemetryHistory {
  const [history, setHistory] = useState<TelemetryHistory>(EMPTY_HISTORY)
  const snapshotRef = useRef<HubSnapshot | null>(snapshot)
  const startTimeRef = useRef<number | null>(null)
  const hubKey = snapshot?.name ?? null

  snapshotRef.current = snapshot

  useEffect(() => {
    if (!hubKey) {
      startTimeRef.current = null
      setHistory(EMPTY_HISTORY)
      return
    }

    startTimeRef.current = Date.now()
    setHistory(EMPTY_HISTORY)

    const timer = setInterval(() => {
      const current = snapshotRef.current
      if (!current || current.connectionState !== "connected") {
        return
      }
      const origin = startTimeRef.current ?? Date.now()
      const t = Number(((Date.now() - origin) / 1000).toFixed(2))

      setHistory((prev) => {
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

        const nextUltrasonic: Partial<
          Record<PortName, readonly UltrasonicSample[]>
        > = {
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
            nextColorDistance[port] = appendCapped(
              prev.colorDistanceSensors[port],
              {
                t,
                distancePct: sensor.distancePct,
                reflection: sensor.reflection,
              }
            )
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
      })
    }, SAMPLE_INTERVAL_MS)

    return () => {
      clearInterval(timer)
    }
  }, [hubKey])

  return history
}
