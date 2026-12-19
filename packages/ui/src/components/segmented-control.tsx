import * as React from "react"
import {
  SegmentedControl as SegmentedControlRoot,
  SegmentedControlIndicator as SegmentedControlIndicatorPrimitive,
  SegmentedControlItem as SegmentedControlItemPrimitive,
} from "@ui-sdk/react/segmented-control"
import { cn } from "cn"

function SegmentedControl<T extends string = string>({
  className,
  ...props
}: React.ComponentProps<typeof SegmentedControlRoot<T>>) {
  return (
    <SegmentedControlRoot
      className={cn(
        "recessed-well relative isolate inline-flex items-center rounded-xl p-1 data-disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

function SegmentedControlIndicator({
  className,
  ...props
}: React.ComponentProps<typeof SegmentedControlIndicatorPrimitive>) {
  return (
    <SegmentedControlIndicatorPrimitive
      className={cn(
        "tactile-cap pointer-events-none absolute -z-10 rounded-lg border border-border/80 bg-card transition-[top,left,width,height] duration-150 ease-out not-data-visible:opacity-0 data-[activation-direction=none]:transition-none dark:bg-secondary",
        className
      )}
      style={{
        top: "var(--segmented-control-indicator-top)",
        left: "var(--segmented-control-indicator-left)",
        width: "var(--segmented-control-indicator-width)",
        height: "var(--segmented-control-indicator-height)",
      }}
      {...props}
    />
  )
}

function SegmentedControlItem({
  className,
  ...props
}: React.ComponentProps<typeof SegmentedControlItemPrimitive>) {
  return (
    <SegmentedControlItemPrimitive
      className={cn(
        "inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors outline-none select-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-checked:text-foreground data-disabled:pointer-events-none data-disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

export { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem }
