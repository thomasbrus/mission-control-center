import type * as React from "react"
import {
  NumberInput as NumberInputRoot,
  NumberInputControl as NumberInputControlPrimitive,
  NumberInputDecrement as NumberInputDecrementPrimitive,
  NumberInputGroup as NumberInputGroupPrimitive,
  NumberInputIncrement as NumberInputIncrementPrimitive,
  NumberInputScrubArea,
  NumberInputScrubAreaCursor,
} from "@ui-sdk/react/number-input"
import { cn } from "cn"
import { MinusIcon, PlusIcon } from "lucide-react"

function NumberInput({
  className,
  ...props
}: React.ComponentProps<typeof NumberInputRoot>) {
  return (
    <NumberInputRoot
      className={cn("flex flex-col gap-1", className)}
      {...props}
    />
  )
}

function NumberInputGroup({
  className,
  ...props
}: React.ComponentProps<typeof NumberInputGroupPrimitive>) {
  return (
    <NumberInputGroupPrimitive
      className={cn(
        "recessed-well flex h-8 items-stretch overflow-hidden rounded-md border border-border/75 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/25 data-disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

function NumberInputControl({
  className,
  ...props
}: React.ComponentProps<typeof NumberInputControlPrimitive>) {
  return (
    <NumberInputControlPrimitive
      className={cn(
        "w-full min-w-0 bg-transparent px-2 text-center font-mono text-xs font-medium text-foreground tabular-nums outline-none placeholder:text-muted-foreground",
        className
      )}
      {...props}
    />
  )
}

function NumberInputDecrement({
  className,
  children,
  ...props
}: React.ComponentProps<typeof NumberInputDecrementPrimitive>) {
  return (
    <NumberInputDecrementPrimitive
      aria-label="Decrease"
      className={cn(
        "inline-flex w-7 shrink-0 items-center justify-center border-r border-border/70 bg-card/70 text-muted-foreground transition-colors hover:bg-card hover:text-foreground active:bg-muted disabled:pointer-events-none disabled:opacity-40",
        className
      )}
      {...props}
    >
      {children ?? <MinusIcon className="size-3" aria-hidden="true" />}
    </NumberInputDecrementPrimitive>
  )
}

function NumberInputIncrement({
  className,
  children,
  ...props
}: React.ComponentProps<typeof NumberInputIncrementPrimitive>) {
  return (
    <NumberInputIncrementPrimitive
      aria-label="Increase"
      className={cn(
        "inline-flex w-7 shrink-0 items-center justify-center border-l border-border/70 bg-card/70 text-muted-foreground transition-colors hover:bg-card hover:text-foreground active:bg-muted disabled:pointer-events-none disabled:opacity-40",
        className
      )}
      {...props}
    >
      {children ?? <PlusIcon className="size-3" aria-hidden="true" />}
    </NumberInputIncrementPrimitive>
  )
}

export {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
  NumberInputScrubArea,
  NumberInputScrubAreaCursor,
}
