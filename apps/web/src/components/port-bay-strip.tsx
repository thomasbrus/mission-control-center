import { Link, useRouter } from "@tanstack/react-router"
import {
  DEVICE_TYPE,
  PORT_NAMES,
  type HubSnapshot,
} from "@workspace/client"
import { cn } from "@workspace/ui/lib/utils"
import { ChevronRightIcon } from "lucide-react"

import { getDeviceAnchorId } from "../lib/device-anchor"
import { normalizeDisplaySpeed } from "../lib/motor-display"
import {
  DeviceSchematicIcon,
  type DeviceSchematicKind,
} from "./lego-schematics"

interface PortBayStripProps {
  hubId: string
  snapshot: HubSnapshot
}

export function PortBayStrip({ hubId, snapshot }: PortBayStripProps) {
  const router: unknown = useRouter({ warn: false })
  const portCount = Math.max(
    4,
    Object.keys(snapshot.ports).length,
    Object.keys(snapshot.nativePorts).length
  )
  const visiblePorts = PORT_NAMES.slice(0, portCount)

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium tracking-wider text-foreground uppercase">
          Ports
        </span>
        {snapshot.nativeTelemetryActive && (
          <span className="font-mono text-xs text-foreground">
            Pybricks v4.1 Native Telemetry
          </span>
        )}
      </div>
      <div
        className={cn(
          "grid grid-cols-2 gap-2",
          portCount > 4 ? "sm:grid-cols-3" : "sm:grid-cols-2"
        )}
      >
        {visiblePorts.map((port) => {
          const nativeInfo = snapshot.nativePorts[port]
          const motorInfo = snapshot.motors[port]
          const forceInfo = snapshot.forceSensors[port]
          const colorInfo = snapshot.colorSensors[port]
          const ultrasonicInfo = snapshot.ultrasonicSensors[port]
          const colorDistanceInfo = snapshot.colorDistanceSensors[port]
          const portType = snapshot.ports[port]
          const hasDeviceCard = Boolean(
            forceInfo ||
              colorInfo ||
              ultrasonicInfo ||
              colorDistanceInfo ||
              motorInfo
          )
          const connected = Boolean(
            hasDeviceCard ||
              (nativeInfo && nativeInfo.deviceId !== 0) ||
              (portType !== undefined && portType !== DEVICE_TYPE.NONE)
          )
          const label =
            forceInfo?.deviceName ??
            colorInfo?.deviceName ??
            ultrasonicInfo?.deviceName ??
            colorDistanceInfo?.deviceName ??
            motorInfo?.deviceName ??
            nativeInfo?.deviceName ??
            (portType === DEVICE_TYPE.MOTOR ? "Motor" : "Empty")

          const readout = forceInfo
            ? `${forceInfo.forceN.toFixed(1)} N`
            : colorInfo
              ? `${colorInfo.colorName} · ${colorInfo.reflection}%`
              : ultrasonicInfo
                ? ultrasonicInfo.distanceMm >= 2000
                  ? "Out of range"
                  : `${ultrasonicInfo.distanceMm} mm`
                : colorDistanceInfo
                  ? `${colorDistanceInfo.colorName} · ${colorDistanceInfo.distancePct}%`
                  : motorInfo
                    ? `${normalizeDisplaySpeed(motorInfo.speed)}°/s`
                    : "—"

          const schematicKind: DeviceSchematicKind = forceInfo
            ? "force"
            : colorInfo
              ? "color"
              : ultrasonicInfo
                ? "ultrasonic"
                : colorDistanceInfo
                  ? "color-distance"
                  : motorInfo || portType === DEVICE_TYPE.MOTOR
                    ? "motor"
                    : "empty"

          const accentClass = forceInfo
            ? "text-rose-600 dark:text-rose-400"
            : colorInfo
              ? "text-violet-600 dark:text-violet-400"
              : ultrasonicInfo
                ? "text-cyan-600 dark:text-cyan-400"
                : colorDistanceInfo
                  ? "text-amber-600 dark:text-amber-400"
                  : connected
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-foreground/40"

          const tileContent = (
            <>
              <div
                className={cn(
                  "flex size-7 shrink-0 flex-col items-center justify-center rounded-sm border border-border bg-card font-mono text-xs font-bold text-foreground transition-colors",
                  hasDeviceCard && "group-hover:border-primary/50"
                )}
              >
                {port}
              </div>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-center gap-1.5">
                  <DeviceSchematicIcon
                    kind={schematicKind}
                    className={cn("size-3.5 shrink-0", accentClass)}
                  />
                  <span className="truncate text-xs font-medium text-foreground">
                    {connected ? label : "Empty"}
                  </span>
                </div>
                <span className="truncate font-mono text-xs text-foreground">
                  {readout}
                </span>
              </div>
              {hasDeviceCard && (
                <ChevronRightIcon
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-foreground/60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary"
                />
              )}
            </>
          )

          if (hasDeviceCard) {
            const anchorId = getDeviceAnchorId(hubId, port)
            const linkClassName =
              "recessed-well tactile-cap group flex items-center gap-2.5 rounded-md px-2.5 py-2 transition-colors outline-none hover:border-primary/50 hover:bg-card focus-visible:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-accent/70"
            const ariaLabel = `${label} on port ${port}`

            if (router) {
              return (
                <Link
                  key={port}
                  to="/motors-sensors"
                  hash={anchorId}
                  hashScrollIntoView={false}
                  aria-label={ariaLabel}
                  className={linkClassName}
                >
                  {tileContent}
                </Link>
              )
            }

            return (
              <a
                key={port}
                href={`/motors-sensors#${anchorId}`}
                aria-label={ariaLabel}
                className={linkClassName}
              >
                {tileContent}
              </a>
            )
          }

          return (
            <div
              key={port}
              className="recessed-well flex items-center gap-2.5 rounded-md px-2.5 py-2"
            >
              {tileContent}
            </div>
          )
        })}
      </div>
    </div>
  )
}
