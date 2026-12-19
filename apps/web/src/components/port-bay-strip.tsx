import {
  DEVICE_TYPE,
  PORT_NAMES,
  type HubSnapshot,
} from "@workspace/client"
import { cn } from "@workspace/ui/lib/utils"

import { normalizeDisplaySpeed } from "../lib/motor-display"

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
          Hub Port Bay
        </span>
        {snapshot.nativeTelemetryActive && (
          <span className="font-mono text-[10px] text-muted-foreground">
            Pybricks v4.1 Native Telemetry
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {visiblePorts.map((port) => {
          const nativeInfo = snapshot.nativePorts[port]
          const motorInfo = snapshot.motors[port]
          const forceInfo = snapshot.forceSensors[port]
          const portType = snapshot.ports[port]
          const connected = Boolean(
            forceInfo ||
              motorInfo ||
              (nativeInfo && nativeInfo.deviceId !== 0) ||
              (portType !== undefined && portType !== DEVICE_TYPE.NONE)
          )
          const label =
            forceInfo?.deviceName ??
            motorInfo?.deviceName ??
            nativeInfo?.deviceName ??
            (portType === DEVICE_TYPE.MOTOR ? "Motor" : "Empty")

          return (
            <div
              key={port}
              className="recessed-well flex items-center gap-2.5 rounded-xl px-2.5 py-2"
            >
              <div className="flex size-7 shrink-0 flex-col items-center justify-center rounded-md border border-border/90 bg-card font-mono text-xs font-bold text-foreground shadow-xs">
                {port}
              </div>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      forceInfo
                        ? "bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.8)]"
                        : connected
                          ? "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.8)]"
                          : "bg-muted-foreground/30"
                    )}
                  />
                  <span className="truncate text-xs font-medium text-foreground">
                    {connected ? label : "Open"}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {forceInfo
                    ? `${forceInfo.forceN.toFixed(1)} N`
                    : motorInfo
                      ? `${normalizeDisplaySpeed(motorInfo.speed)}°/s`
                      : "—"}
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
