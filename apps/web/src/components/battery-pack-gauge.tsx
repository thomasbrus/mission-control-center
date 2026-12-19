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
      ? "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.65)]"
      : pct <= 45
        ? "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.55)]"
        : "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.55)]"

  return (
    <div className="instrument-screen flex flex-col justify-between gap-3 rounded-xl p-3.5">
      <Meter
        value={pct}
        min={0}
        max={100}
        getValueLabel={(v) => `${v}% battery, ${battery.voltageMv} millivolts`}
      >
        <div className="flex items-center justify-between gap-2">
          <MeterLabel className="text-[10px] tracking-widest text-neutral-400 uppercase">
            Battery Pack
          </MeterLabel>
          <MeterValue className="text-xs font-semibold text-neutral-100">
            {pct}%
          </MeterValue>
        </div>

        <div className="mt-1 flex items-center gap-1.5">
          <div className="grid flex-1 grid-cols-5 gap-1.5 rounded-lg border border-white/15 bg-black/45 p-1.5 shadow-inner">
            {Array.from({ length: CELL_COUNT }, (_, idx) => {
              const active = idx < filledCells
              return (
                <div
                  key={idx}
                  aria-hidden="true"
                  className={cn(
                    "h-5 rounded-[4px] transition-all duration-300",
                    active ? tone : "bg-white/8"
                  )}
                />
              )
            })}
          </div>
          <div
            aria-hidden="true"
            className="h-4 w-1.5 rounded-r-sm bg-neutral-500/80"
          />
        </div>
      </Meter>

      <div className="flex items-center justify-between font-mono text-[11px] text-neutral-400 tabular-nums">
        <span>{(battery.voltageMv / 1000).toFixed(2)} V</span>
        <span>{battery.voltageMv} mV</span>
      </div>
    </div>
  )
}
