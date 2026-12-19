import type * as React from "react"
import {
  Menu,
  MenuContent as MenuContentPrimitive,
  MenuItem as MenuItemPrimitive,
  MenuItemIcon,
  MenuSeparator as MenuSeparatorPrimitive,
  MenuTrigger,
} from "@ui-sdk/react/menu"
import { cn } from "cn"

function MenuContent({
  className,
  ...props
}: React.ComponentProps<typeof MenuContentPrimitive>) {
  return (
    <MenuContentPrimitive
      className={cn(
        "min-w-48 rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-lg outline-none",
        className
      )}
      {...props}
    />
  )
}

function MenuItem({
  className,
  ...props
}: React.ComponentProps<typeof MenuItemPrimitive>) {
  return (
    <MenuItemPrimitive
      className={cn(
        "flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-foreground outline-none select-none data-highlighted:bg-muted data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
        className
      )}
      {...props}
    />
  )
}

function MenuSeparator({
  className,
  ...props
}: React.ComponentProps<typeof MenuSeparatorPrimitive>) {
  return (
    <MenuSeparatorPrimitive
      className={cn("-mx-1 my-1 h-px bg-border", className)}
      {...props}
    />
  )
}

export { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger }
