import { Link, useRouter } from "@tanstack/react-router"
import { DEVICE_TYPE, PORT_NAMES, type HubSnapshot } from "@workspace/client"
import { cn } from "@workspace/ui/lib/utils"
import { ChevronRightIcon } from "lucide-react"

import { getDeviceAnchorId } from "../lib/device-anchor"
import { formatDisplaySpeed, toMotorPosition } from "../lib/motor-display"
import { m } from "../paraglide/messages"
import {
  DeviceSchematicIcon,
  type DeviceSchematicKind,
} from "./lego-schematics"

interface HubPortsProps {
  hubId: string
  snapshot: HubSnapshot
}

export function HubPorts({ hubId, snapshot }: HubPortsProps) {
  const router: unknown = useRouter({ warn: false })
  const portCount = Math.max(
    4,
    Object.keys(snapshot.ports).length,
    Object.keys(snapshot.nativePorts).length
  )
  const visiblePorts = PORT_NAMES.slice(0, portCount)

  return (
    <div className="@container flex flex-col gap-2">
      <span className="text-xs font-medium tracking-wider text-foreground uppercase">
        {m.hub_section_ports()}
      </span>
      <div
        className={cn(
          "grid grid-cols-1 gap-2 @[36rem]:grid-cols-2",
          portCount > 4 && "@[54rem]:grid-cols-3"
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
            (portType === DEVICE_TYPE.MOTOR
              ? m.port_fallback_motor()
              : m.port_empty())

          const readout = forceInfo
            ? `${forceInfo.forceN.toFixed(1)} N`
            : colorInfo
              ? `${colorInfo.colorName} (${colorInfo.reflection}%)`
              : ultrasonicInfo
                ? ultrasonicInfo.distanceMm >= 2000
                  ? m.sensor_ultrasonic_out_of_range()
                  : `${ultrasonicInfo.distanceMm} mm`
                : colorDistanceInfo
                  ? `${colorDistanceInfo.colorName} (${colorDistanceInfo.distancePct}%)`
                  : motorInfo
                    ? `${toMotorPosition(motorInfo.angle)}° (${formatDisplaySpeed(motorInfo.speed)})`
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

          const tone = forceInfo
            ? {
                accent: "text-rose-600 dark:text-rose-400",
                visualBg: "bg-rose-500/10 dark:bg-rose-400/15",
                cardTint: "from-rose-500/[0.06] dark:from-rose-400/12",
              }
            : colorInfo
              ? {
                  accent: "text-violet-600 dark:text-violet-400",
                  visualBg: "bg-violet-500/10 dark:bg-violet-400/15",
                  cardTint: "from-violet-500/[0.06] dark:from-violet-400/12",
                }
              : ultrasonicInfo
                ? {
                    accent: "text-cyan-600 dark:text-cyan-400",
                    visualBg: "bg-cyan-500/10 dark:bg-cyan-400/15",
                    cardTint: "from-cyan-500/[0.06] dark:from-cyan-400/12",
                  }
                : colorDistanceInfo
                  ? {
                      accent: "text-amber-600 dark:text-amber-400",
                      visualBg: "bg-amber-500/10 dark:bg-amber-400/15",
                      cardTint: "from-amber-500/[0.06] dark:from-amber-400/12",
                    }
                  : connected
                    ? {
                        accent: "text-emerald-600 dark:text-emerald-400",
                        visualBg: "bg-emerald-500/10 dark:bg-emerald-400/15",
                        cardTint:
                          "from-emerald-500/[0.06] dark:from-emerald-400/12",
                      }
                    : {
                        accent: "text-foreground/50",
                        visualBg: "bg-transparent",
                        cardTint: "",
                      }

          const tileContent = (
            <>
              <div
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-sm border font-mono text-xs transition-colors",
                  hasDeviceCard
                    ? "border-border bg-secondary font-bold text-foreground group-hover:border-primary/50 group-hover:bg-primary/10 group-hover:text-primary"
                    : "border-dashed border-border/80 bg-transparent font-medium text-foreground"
                )}
              >
                {port}
              </div>
              <div
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-sm transition-colors",
                  hasDeviceCard ? tone.visualBg : "bg-transparent"
                )}
              >
                <DeviceSchematicIcon
                  kind={schematicKind}
                  className={cn("size-6 shrink-0", tone.accent)}
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
                <span
                  className={cn(
                    "truncate text-sm leading-tight",
                    hasDeviceCard
                      ? "font-medium text-foreground"
                      : "font-normal text-muted-foreground"
                  )}
                >
                  {connected ? label : m.port_empty()}
                </span>
                <span
                  className={cn(
                    "truncate font-mono leading-tight tabular-nums",
                    hasDeviceCard
                      ? "text-xs text-foreground"
                      : "text-sm text-muted-foreground"
                  )}
                >
                  {readout}
                </span>
              </div>
              {hasDeviceCard && (
                <ChevronRightIcon
                  aria-hidden="true"
                  className="size-4 shrink-0 text-foreground/60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary"
                />
              )}
            </>
          )

          if (hasDeviceCard) {
            const anchorId = getDeviceAnchorId(hubId, port)
            const linkClassName = cn(
              "tactile-cap group flex items-center gap-2 rounded-md border border-border bg-card bg-linear-to-br via-transparent to-transparent px-2.5 py-2 shadow-xs transition-colors outline-none hover:border-primary/60 hover:shadow-sm focus-visible:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring",
              tone.cardTint
            )
            const ariaLabel = m.port_device_link_aria({ label, port })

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
              data-disabled=""
              className="flex items-center gap-2 rounded-md border border-dashed border-border/80 bg-muted/45 px-2.5 py-2 select-none dark:bg-muted/25"
            >
              {tileContent}
            </div>
          )
        })}
      </div>
    </div>
  )
}
