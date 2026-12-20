import type * as React from "react"
import {
  Meter as MeterRoot,
  MeterIndicator as MeterIndicatorPrimitive,
  MeterLabel as MeterLabelPrimitive,
  MeterTrack as MeterTrackPrimitive,
  MeterValue as MeterValuePrimitive,
} from "@ui-sdk/react/meter"
import { cn } from "cn"

function Meter({
  className,
  ...props
}: React.ComponentProps<typeof MeterRoot>) {
  return (
    <MeterRoot
      className={cn("flex w-full flex-col gap-1.5", className)}
      {...props}
    />
  )
}

function MeterLabel({
  className,
  ...props
}: React.ComponentProps<typeof MeterLabelPrimitive>) {
  return (
    <MeterLabelPrimitive
      className={cn("text-xs font-medium text-muted-foreground", className)}
      {...props}
    />
  )
}

function MeterValue({
  className,
  ...props
}: React.ComponentProps<typeof MeterValuePrimitive>) {
  return (
    <MeterValuePrimitive
      className={cn(
        "font-mono text-xs text-foreground tabular-nums",
        className
      )}
      {...props}
    />
  )
}

function MeterTrack({
  className,
  ...props
}: React.ComponentProps<typeof MeterTrackPrimitive>) {
  return (
    <MeterTrackPrimitive
      className={cn(
        "relative h-1.5 w-full overflow-hidden rounded-full bg-gradient-to-b from-foreground/[0.08] to-foreground/[0.04] shadow-[inset_0_1px_1.5px_oklch(0_0_0/7%)] dark:from-white/[0.12] dark:to-white/[0.07] dark:shadow-[inset_0_1px_2px_oklch(0_0_0/45%)]",
        className
      )}
      {...props}
    />
  )
}

function MeterIndicator({
  className,
  ...props
}: React.ComponentProps<typeof MeterIndicatorPrimitive>) {
  return (
    <MeterIndicatorPrimitive
      className={cn(
        "h-full rounded-full bg-primary transition-[width] duration-100 ease-out",
        className
      )}
      {...props}
    />
  )
}

export { Meter, MeterIndicator, MeterLabel, MeterTrack, MeterValue }
