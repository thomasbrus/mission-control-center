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
        "recessed-well relative h-2.5 w-full overflow-hidden rounded-sm",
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
        "h-full rounded-[2px] bg-primary transition-[width] duration-100 ease-out",
        className
      )}
      {...props}
    />
  )
}

export { Meter, MeterIndicator, MeterLabel, MeterTrack, MeterValue }
