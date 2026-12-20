import { Text } from "@workspace/ui/components/text"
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
  readonly hubIds: readonly string[]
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
    hubIds: filtered.map((entry) => entry.id),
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

interface DeviceGridProps {
  devices: CollectedDevices
  histories: Readonly<Record<string, TelemetryHistory>>
  category?: "all" | "motors" | "sensors"
}

export function DeviceGrid({
  devices,
  histories,
  category = "all",
}: DeviceGridProps) {
  const sensors = [
    ...devices.forceSensors.map((device) => ({
      ...device,
      type: "force" as const,
    })),
    ...devices.colorSensors.map((device) => ({
      ...device,
      type: "color" as const,
    })),
    ...devices.ultrasonicSensors.map((device) => ({
      ...device,
      type: "ultrasonic" as const,
    })),
    ...devices.colorDistanceSensors.map((device) => ({
      ...device,
      type: "colorDistance" as const,
    })),
  ]
  const ordered = [
    ...(category === "motors" ? [] : sensors),
    ...(category === "sensors"
      ? []
      : devices.motors.map((device) => ({
          ...device,
          type: "motor" as const,
        }))),
  ].sort(
    (a, b) =>
      devices.hubIds.indexOf(a.entry.id) - devices.hubIds.indexOf(b.entry.id) ||
      PORT_NAMES.indexOf(a.port) - PORT_NAMES.indexOf(b.port)
  )

  return (
    <div
      className={
        ordered.length === 1
          ? "grid items-start gap-4"
          : "grid items-start gap-4 supports-[display:grid-lanes]:[display:grid-lanes] lg:grid-cols-2 2xl:grid-cols-3"
      }
    >
      {ordered.map((device) => {
        const { entry, port, disabled, hubBadge } = device
        const history = histories[entry.id] ?? EMPTY_TELEMETRY_HISTORY
        const common = {
          id: getDeviceAnchorId(entry.id, port),
          disabled,
          hubBadge,
        }
        switch (device.type) {
          case "force":
            return (
              <ForceSensorCard
                key={`${entry.id}-${port}`}
                {...common}
                hubId={entry.id}
                sensor={device.sensor}
                samples={history.forceSensors[port] ?? []}
                isSimulated={entry.isSimulated}
                wide={ordered.length === 1}
                onResetPeak={() => entry.hub.resetForcePeak(port)}
              />
            )
          case "color":
            return (
              <ColorSensorCard
                key={`${entry.id}-${port}`}
                {...common}
                sensor={device.sensor}
                samples={history.colorSensors[port] ?? []}
              />
            )
          case "ultrasonic":
            return (
              <UltrasonicSensorCard
                key={`${entry.id}-${port}`}
                {...common}
                hubId={entry.id}
                sensor={device.sensor}
                samples={history.ultrasonicSensors[port] ?? []}
                isSimulated={entry.isSimulated}
                onResetMin={() => entry.hub.resetUltrasonicMin(port)}
              />
            )
          case "colorDistance":
            return (
              <ColorDistanceSensorCard
                key={`${entry.id}-${port}`}
                {...common}
                sensor={device.sensor}
                samples={history.colorDistanceSensors[port] ?? []}
              />
            )
          case "motor":
            return (
              <MotorCard
                key={`${entry.id}-${port}`}
                {...common}
                motor={device.motor}
                state={device.state}
                samples={history.motors[port] ?? []}
              />
            )
        }
      })}
    </div>
  )
}

interface DeviceSectionProps extends DeviceGridProps {
  showHeading?: boolean
}

export function SensorsSection({
  devices,
  histories,
  showHeading = true,
}: DeviceSectionProps) {
  if (devices.totalSensors === 0) {
    return null
  }

  return (
    <section className="flex flex-col gap-3">
      {showHeading && (
        <Text as="h2" variant="eyebrow">
          {m.devices_section_sensors({ count: devices.totalSensors })}
        </Text>
      )}
      <DeviceGrid devices={devices} histories={histories} category="sensors" />
    </section>
  )
}

export function MotorsSection({
  devices,
  histories,
  showHeading = true,
}: DeviceSectionProps) {
  if (devices.motors.length === 0) {
    return null
  }

  return (
    <section className="flex flex-col gap-3">
      {showHeading && (
        <Text as="h2" variant="eyebrow">
          {m.devices_section_motors({ count: devices.motors.length })}
        </Text>
      )}
      <DeviceGrid devices={devices} histories={histories} category="motors" />
    </section>
  )
}
