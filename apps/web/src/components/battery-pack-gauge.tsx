import type { HubBatterySnapshot } from "@workspace/client"
import {
  Meter,
  MeterLabel,
  MeterValue,
} from "@workspace/ui/components/meter"
import { cn } from "@workspace/ui/lib/utils"

interface BatteryPackGaugeProps {
  battery: HubBatterySnapshot
}

const CELL_COUNT = 5

export function BatteryPackGauge({ battery }: BatteryPackGaugeProps) {
  const pct = Math.max(0, Math.min(100, battery.percentage))
  const filledCells = Math.round((pct / 100) * CELL_COUNT)
  const tone =
    pct <= 20
      ? "bg-red-500"
      : pct <= 45
        ? "bg-amber-500"
        : "bg-emerald-500"

  return (
    <div className="instrument-screen flex flex-col justify-between gap-3 rounded-md p-3">
      <Meter
        value={pct}
        min={0}
        max={100}
        getValueLabel={(v) => `${v}% battery, ${battery.voltageMv} millivolts`}
      >
        <div className="flex items-center justify-between gap-2">
          <MeterLabel className="text-[10px] tracking-widest text-muted-foreground uppercase">
            Battery
          </MeterLabel>
          <MeterValue className="text-xs font-semibold text-foreground">
            {pct}%
          </MeterValue>
        </div>

        <div className="mt-1 flex items-center gap-1.5">
          <div className="grid flex-1 grid-cols-5 gap-1.5 rounded-sm border border-border bg-card p-1.5 dark:bg-background">
            {Array.from({ length: CELL_COUNT }, (_, idx) => {
              const active = idx < filledCells
              return (
                <div
                  key={idx}
                  aria-hidden="true"
                  className={cn(
                    "h-5 rounded-[2px] transition-colors duration-200",
                    active ? tone : "bg-muted"
                  )}
                />
              )
            })}
          </div>
          <div
            aria-hidden="true"
            className="h-4 w-1.5 rounded-r-[2px] bg-muted-foreground/50"
          />
        </div>
      </Meter>

      <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground tabular-nums">
        <span>{(battery.voltageMv / 1000).toFixed(2)} V</span>
        <span>{battery.voltageMv} mV</span>
      </div>
    </div>
  )
}
