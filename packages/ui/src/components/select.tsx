import type * as React from "react"
import {
  Select,
  SelectContent as SelectContentPrimitive,
  SelectItem as SelectItemPrimitive,
  SelectItemIndicator,
  SelectItemText,
  SelectTrigger as SelectTriggerPrimitive,
  SelectValue,
} from "@ui-sdk/react/select"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { CheckIcon, ChevronsUpDownIcon } from "lucide-react"

import { controlHeight } from "@workspace/ui/lib/control-size"

const selectTriggerVariants = cva(
  "tactile-cap inline-flex w-full min-w-0 items-center justify-between gap-2 rounded-md border border-border bg-card text-left text-sm text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/30 data-placeholder:text-muted-foreground dark:bg-secondary/60 data-disabled:pointer-events-none data-disabled:opacity-50",
  {
    variants: {
      size: {
        sm: `${controlHeight.sm} px-2`,
        default: `${controlHeight.default} px-2.5`,
        lg: `${controlHeight.lg} px-3`,
      },
    },
    defaultVariants: {
      size: "default",
    },
  }
)

function SelectTrigger({
  className,
  size = "default",
  children,
  ...props
}: Omit<React.ComponentProps<typeof SelectTriggerPrimitive>, "children"> &
  VariantProps<typeof selectTriggerVariants> & {
    children?: React.ReactNode
  }) {
  return (
    <SelectTriggerPrimitive
      className={cn(selectTriggerVariants({ size, className }))}
      {...props}
    >
      {children}
      <ChevronsUpDownIcon
        aria-hidden="true"
        className="size-3.5 shrink-0 text-foreground/70"
      />
    </SelectTriggerPrimitive>
  )
}

function SelectContent({
  className,
  side = "bottom",
  align = "start",
  ...props
}: React.ComponentProps<typeof SelectContentPrimitive>) {
  return (
    <SelectContentPrimitive
      side={side}
      align={align}
      className={cn(
        "max-h-(--available-height) min-w-(--anchor-width) overflow-y-auto rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-lg outline-none",
        className
      )}
      {...props}
    />
  )
}

function SelectItem({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof SelectItemPrimitive>, "children"> & {
  children?: React.ReactNode
}) {
  return (
    <SelectItemPrimitive
      className={cn(
        "flex cursor-default items-center gap-2 rounded-sm py-1.5 pr-2 pl-2 text-sm text-foreground outline-none select-none data-highlighted:bg-muted data-disabled:pointer-events-none data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      <SelectItemText className="flex min-w-0 flex-1 items-center gap-2">
        {children}
      </SelectItemText>
      <SelectItemIndicator>
        <CheckIcon aria-hidden="true" className="size-3.5" />
      </SelectItemIndicator>
    </SelectItemPrimitive>
  )
}

export {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  selectTriggerVariants,
  SelectValue,
}
