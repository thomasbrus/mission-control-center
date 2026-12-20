import type * as React from "react"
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
        "recessed-well relative isolate inline-flex max-w-full items-center overflow-x-auto rounded-md p-0.5 data-disabled:opacity-50",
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
        "tactile-cap pointer-events-none absolute -z-10 rounded-sm border border-border bg-card transition-[top,left,width,height] duration-150 ease-out not-data-visible:opacity-0 data-[activation-direction=none]:transition-none dark:bg-secondary",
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
        "inline-flex h-6 flex-1 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-sm px-2.5 text-xs font-medium whitespace-nowrap text-foreground transition-colors outline-none select-none hover:bg-foreground/6 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed dark:hover:bg-foreground/10 data-checked:hover:bg-transparent dark:data-checked:hover:bg-transparent data-disabled:pointer-events-none data-disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

export { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem }
