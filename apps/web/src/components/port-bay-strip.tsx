import {
  DEVICE_TYPE,
  PORT_NAMES,
  type HubSnapshot,
} from "@workspace/client"
import { cn } from "@workspace/ui/lib/utils"

import { normalizeDisplaySpeed } from "../lib/motor-display"
import {
  DeviceSchematicIcon,
  type DeviceSchematicKind,
} from "./lego-schematics"

interface PortBayStripProps {
  snapshot: HubSnapshot
}

export function PortBayStrip({ snapshot }: PortBayStripProps) {
  const portCount = Math.max(
    4,
    Object.keys(snapshot.ports).length,
    Object.keys(snapshot.nativePorts).length
  )
  const visiblePorts = PORT_NAMES.slice(0, portCount)

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
          Ports
        </span>
        {snapshot.nativeTelemetryActive && (
          <span className="font-mono text-[10px] text-muted-foreground">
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
          const connected = Boolean(
            forceInfo ||
              colorInfo ||
              ultrasonicInfo ||
              colorDistanceInfo ||
              motorInfo ||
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

          return (
            <div
              key={port}
              className="recessed-well flex items-center gap-2.5 rounded-md px-2.5 py-2"
            >
              <div className="flex size-7 shrink-0 flex-col items-center justify-center rounded-sm border border-border bg-card font-mono text-xs font-bold text-foreground">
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
                <span className="truncate font-mono text-xs text-foreground/80">
                  {readout}
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
