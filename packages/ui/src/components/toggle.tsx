import type * as React from "react"
import {
  Toggle as ToggleRoot,
  ToggleGroup as ToggleGroupRoot,
  ToggleIcon,
} from "@ui-sdk/react/toggle"
import { cn } from "cn"

function Toggle({
  className,
  ...props
}: React.ComponentProps<typeof ToggleRoot>) {
  return (
    <ToggleRoot
      className={cn(
        "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors outline-none select-none hover:border-primary/50 hover:bg-muted focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 disabled:pointer-events-none disabled:opacity-50 data-pressed:border-primary/70 data-pressed:bg-primary/12 data-pressed:text-primary data-pressed:hover:border-primary data-pressed:hover:bg-primary/18",
        className
      )}
      {...props}
    />
  )
}

function ToggleGroup<T extends string = string>({
  className,
  ...props
}: React.ComponentProps<typeof ToggleGroupRoot<T>>) {
  return (
    <ToggleGroupRoot
      className={cn("inline-flex items-center gap-1", className)}
      {...props}
    />
  )
}

export { Toggle, ToggleGroup, ToggleIcon }
