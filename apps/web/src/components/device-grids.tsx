import { PORT_NAMES } from "@workspace/client"

import { getDeviceAnchorId } from "../lib/device-anchor"
import type { HubEntry } from "../lib/hub-registry"
import {
  EMPTY_TELEMETRY_HISTORY,
  type TelemetryHistory,
} from "../lib/telemetry-history"
import { m } from "../paraglide/messages"
import { ColorDistanceSensorCard } from "./color-distance-sensor-card"
import { ColorSensorCard } from "./color-sensor-card"
import { ForceSensorCard } from "./force-sensor-card"
import type { HubBadgeInfo } from "./hub-badge"
import { MotorCard } from "./motor-card"
import { UltrasonicSensorCard } from "./ultrasonic-sensor-card"

export interface CollectedDevices {
  readonly motors: Array<{
    entry: HubEntry
    port: (typeof PORT_NAMES)[number]
    motor: ReturnType<HubEntry["hub"]["motor"]>
    state: NonNullable<
      HubEntry["snapshot"]["motors"][(typeof PORT_NAMES)[number]]
    >
    disabled: boolean
    hubBadge?: HubBadgeInfo
  }>
  readonly forceSensors: Array<{
    entry: HubEntry
    port: (typeof PORT_NAMES)[number]
    sensor: NonNullable<
      HubEntry["snapshot"]["forceSensors"][(typeof PORT_NAMES)[number]]
    >
    disabled: boolean
    hubBadge?: HubBadgeInfo
  }>
  readonly colorSensors: Array<{
    entry: HubEntry
    port: (typeof PORT_NAMES)[number]
    sensor: NonNullable<
      HubEntry["snapshot"]["colorSensors"][(typeof PORT_NAMES)[number]]
    >
    disabled: boolean
    hubBadge?: HubBadgeInfo
  }>
  readonly ultrasonicSensors: Array<{
    entry: HubEntry
    port: (typeof PORT_NAMES)[number]
    sensor: NonNullable<
      HubEntry["snapshot"]["ultrasonicSensors"][(typeof PORT_NAMES)[number]]
    >
    disabled: boolean
    hubBadge?: HubBadgeInfo
  }>
  readonly colorDistanceSensors: Array<{
    entry: HubEntry
    port: (typeof PORT_NAMES)[number]
    sensor: NonNullable<
      HubEntry["snapshot"]["colorDistanceSensors"][(typeof PORT_NAMES)[number]]
    >
    disabled: boolean
    hubBadge?: HubBadgeInfo
  }>
  readonly totalSensors: number
}

export function collectHubDevices(
  hubs: readonly HubEntry[],
  hubFilterId: string | "all" = "all"
): CollectedDevices {
  const showHubBadges = hubs.length > 1
  const filtered =
    hubFilterId === "all" ? hubs : hubs.filter((h) => h.id === hubFilterId)

  const motors: CollectedDevices["motors"] = []
  const forceSensors: CollectedDevices["forceSensors"] = []
  const colorSensors: CollectedDevices["colorSensors"] = []
  const ultrasonicSensors: CollectedDevices["ultrasonicSensors"] = []
  const colorDistanceSensors: CollectedDevices["colorDistanceSensors"] = []

  for (const entry of filtered) {
    const { hub, snapshot } = entry
    const isConnected = snapshot.connectionState === "connected"
    const disabled = !(isConnected && snapshot.programRunning)
    const hubBadge: HubBadgeInfo | undefined = showHubBadges
      ? { name: entry.displayName, color: entry.color }
      : undefined

    for (const port of PORT_NAMES) {
      const motorState = snapshot.motors[port]
      if (motorState) {
        motors.push({
          entry,
          port,
          motor: hub.motor(port),
          state: motorState,
          disabled,
          hubBadge,
        })
      }

      const force = snapshot.forceSensors[port]
      if (force) {
        forceSensors.push({ entry, port, sensor: force, disabled, hubBadge })
      }

      const color = snapshot.colorSensors[port]
      if (color) {
        colorSensors.push({ entry, port, sensor: color, disabled, hubBadge })
      }

      const ultrasonic = snapshot.ultrasonicSensors[port]
      if (ultrasonic) {
        ultrasonicSensors.push({
          entry,
          port,
          sensor: ultrasonic,
          disabled,
          hubBadge,
        })
      }

      const colorDist = snapshot.colorDistanceSensors[port]
      if (colorDist) {
        colorDistanceSensors.push({
          entry,
          port,
          sensor: colorDist,
          disabled,
          hubBadge,
        })
      }
    }
  }

  const totalSensors =
    forceSensors.length +
    colorSensors.length +
    ultrasonicSensors.length +
    colorDistanceSensors.length

  return {
    motors,
    forceSensors,
    colorSensors,
    ultrasonicSensors,
    colorDistanceSensors,
    totalSensors,
  }
}

export function findDeviceCategoryByAnchorId(
  devices: CollectedDevices,
  anchorId: string
): "motor" | "sensor" | null {
  if (!anchorId) {
    return null
  }
  if (
    devices.motors.some(
      ({ entry, port }) => getDeviceAnchorId(entry.id, port) === anchorId
    )
  ) {
    return "motor"
  }
  const sensors = [
    ...devices.forceSensors,
    ...devices.colorSensors,
    ...devices.ultrasonicSensors,
    ...devices.colorDistanceSensors,
  ]
  if (
    sensors.some(
      ({ entry, port }) => getDeviceAnchorId(entry.id, port) === anchorId
    )
  ) {
    return "sensor"
  }
  return null
}

interface SensorsSectionProps {
  devices: CollectedDevices
  histories: Readonly<Record<string, TelemetryHistory>>
  showHeading?: boolean
}

export function SensorsSection({
  devices,
  histories,
  showHeading = true,
}: SensorsSectionProps) {
  if (devices.totalSensors === 0) {
    return null
  }

  return (
    <section className="flex flex-col gap-3">
      {showHeading && (
        <h2 className="text-xs font-medium tracking-wider text-foreground uppercase">
          {m.devices_section_sensors({ count: devices.totalSensors })}
        </h2>
      )}
      <div
        className={
          devices.totalSensors > 1
            ? "grid gap-4 lg:grid-cols-2 2xl:grid-cols-3"
            : "grid gap-4"
        }
      >
        {devices.forceSensors.map(
          ({ entry, port, sensor, disabled, hubBadge }) => {
            const history = histories[entry.id] ?? EMPTY_TELEMETRY_HISTORY
            return (
              <ForceSensorCard
                key={`${entry.id}-force-${port}`}
                id={getDeviceAnchorId(entry.id, port)}
                hubId={entry.id}
                sensor={sensor}
                samples={history.forceSensors[port] ?? []}
                isSimulated={entry.isSimulated}
                disabled={disabled}
                wide={devices.totalSensors === 1}
                hubBadge={hubBadge}
                onResetPeak={() => entry.hub.resetForcePeak(port)}
              />
            )
          }
        )}
        {devices.colorSensors.map(
          ({ entry, port, sensor, disabled, hubBadge }) => {
            const history = histories[entry.id] ?? EMPTY_TELEMETRY_HISTORY
            return (
              <ColorSensorCard
                key={`${entry.id}-color-${port}`}
                id={getDeviceAnchorId(entry.id, port)}
                sensor={sensor}
                samples={history.colorSensors[port] ?? []}
                disabled={disabled}
                hubBadge={hubBadge}
              />
            )
          }
        )}
        {devices.ultrasonicSensors.map(
          ({ entry, port, sensor, disabled, hubBadge }) => {
            const history = histories[entry.id] ?? EMPTY_TELEMETRY_HISTORY
            return (
              <UltrasonicSensorCard
                key={`${entry.id}-ultrasonic-${port}`}
                id={getDeviceAnchorId(entry.id, port)}
                hubId={entry.id}
                sensor={sensor}
                samples={history.ultrasonicSensors[port] ?? []}
                isSimulated={entry.isSimulated}
                disabled={disabled}
                hubBadge={hubBadge}
                onResetMin={() => entry.hub.resetUltrasonicMin(port)}
              />
            )
          }
        )}
        {devices.colorDistanceSensors.map(
          ({ entry, port, sensor, disabled, hubBadge }) => {
            const history = histories[entry.id] ?? EMPTY_TELEMETRY_HISTORY
            return (
              <ColorDistanceSensorCard
                key={`${entry.id}-color-dist-${port}`}
                id={getDeviceAnchorId(entry.id, port)}
                sensor={sensor}
                samples={history.colorDistanceSensors[port] ?? []}
                disabled={disabled}
                hubBadge={hubBadge}
              />
            )
          }
        )}
      </div>
    </section>
  )
}

interface MotorsSectionProps {
  devices: CollectedDevices
  histories: Readonly<Record<string, TelemetryHistory>>
  showHeading?: boolean
}

export function MotorsSection({
  devices,
  histories,
  showHeading = true,
}: MotorsSectionProps) {
  if (devices.motors.length === 0) {
    return null
  }

  return (
    <section className="flex flex-col gap-3">
      {showHeading && (
        <h2 className="text-xs font-medium tracking-wider text-foreground uppercase">
          {m.devices_section_motors({ count: devices.motors.length })}
        </h2>
      )}
      <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {devices.motors.map(
          ({ entry, port, motor, state, disabled, hubBadge }) => {
            const history = histories[entry.id] ?? EMPTY_TELEMETRY_HISTORY
            return (
              <MotorCard
                key={`${entry.id}-motor-${port}`}
                id={getDeviceAnchorId(entry.id, port)}
                motor={motor}
                state={state}
                samples={history.motors[port] ?? []}
                disabled={disabled}
                hubBadge={hubBadge}
              />
            )
          }
        )}
      </div>
    </section>
  )
}
