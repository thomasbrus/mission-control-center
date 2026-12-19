import * as React from "react"
import {
  Progress as ProgressPrimitive,
  ProgressIndicator,
  ProgressTrack,
} from "@ui-sdk/react/progress"
import { cn } from "cn"

function Progress({
  className,
  value,
  ...props
}: React.ComponentProps<typeof ProgressPrimitive>) {
  return (
    <ProgressPrimitive
      value={value}
      className={cn("w-full", className)}
      {...props}
    >
      <ProgressTrack className="relative h-2 w-full overflow-hidden rounded-full bg-muted">
        <ProgressIndicator className="h-full rounded-full bg-primary transition-[width] duration-150" />
      </ProgressTrack>
    </ProgressPrimitive>
  )
}

export { Progress }
