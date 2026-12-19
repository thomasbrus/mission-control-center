import {
  HUB_TYPE,
  type HubBatterySnapshot,
  type HubTypeCode,
} from "@workspace/client"
import {
  Meter,
  MeterLabel,
  MeterValue,
} from "@workspace/ui/components/meter"
import { cn } from "@workspace/ui/lib/utils"

import { BatteryPackSchematic } from "./lego-schematics"

interface BatteryPackGaugeProps {
  battery: HubBatterySnapshot
  hubType?: HubTypeCode
}

function getBatteryPackLabel(hubType?: HubTypeCode): string | null {
  switch (hubType) {
    case HUB_TYPE.PRIME_HUB:
    case HUB_TYPE.INVENTOR_HUB:
    case HUB_TYPE.ESSENTIAL_HUB:
      return "Li-ion pack"
    case HUB_TYPE.TECHNIC_HUB:
      return "6× AA"
    case HUB_TYPE.CITY_HUB:
    case HUB_TYPE.MOVE_HUB:
      return "6× AAA"
    default:
      return null
  }
}

export function BatteryPackGauge({
  battery,
  hubType = HUB_TYPE.TECHNIC_HUB,
}: BatteryPackGaugeProps) {
  const pct = Math.max(0, Math.min(100, battery.percentage))
  const packLabel = getBatteryPackLabel(hubType)
  const valueTone =
    pct <= 20
      ? "text-red-600 dark:text-red-400"
      : pct <= 45
        ? "text-amber-600 dark:text-amber-400"
        : "text-foreground"

  return (
    <div className="instrument-screen flex flex-col justify-between gap-2 rounded-md p-3">
      <Meter
        value={pct}
        min={0}
        max={100}
        getValueLabel={(v) => `${v}% battery, ${battery.voltageMv} millivolts`}
      >
        <div className="flex items-baseline justify-between gap-2">
          <MeterLabel className="text-xs font-medium tracking-wider text-foreground uppercase">
            Battery
          </MeterLabel>
          <MeterValue
            className={cn(
              "font-mono text-sm font-semibold tabular-nums",
              valueTone
            )}
          >
            {pct}%
          </MeterValue>
        </div>

        <div className="mb-1.5">
          <BatteryPackSchematic percentage={pct} hubType={hubType} />
        </div>
      </Meter>

      <div className="flex items-center justify-between font-mono text-xs text-foreground tabular-nums">
        <span>{(battery.voltageMv / 1000).toFixed(2)} V</span>
        {packLabel && <span>{packLabel}</span>}
      </div>
    </div>
  )
}
