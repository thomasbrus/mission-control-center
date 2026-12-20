import type * as React from "react"
import {
  Drawer,
  DrawerBackdrop as DrawerBackdropPrimitive,
  DrawerClose,
  DrawerContent as DrawerContentPrimitive,
  DrawerDescription as DrawerDescriptionPrimitive,
  DrawerTitle as DrawerTitlePrimitive,
  DrawerTrigger,
} from "@ui-sdk/react/drawer"
import { cn } from "cn"
import { textVariants } from "./text"

function DrawerBackdrop({
  className,
  ...props
}: React.ComponentProps<typeof DrawerBackdropPrimitive>) {
  return (
    <DrawerBackdropPrimitive
      className={cn("bg-black/50", className)}
      {...props}
    />
  )
}

function DrawerContent({
  className,
  ...props
}: React.ComponentProps<typeof DrawerContentPrimitive>) {
  return (
    <DrawerContentPrimitive
      className={cn(
        "flex h-full w-full max-w-md flex-col border-border bg-background text-foreground shadow-xl outline-none data-[side=left]:border-r data-[side=right]:border-l",
        className
      )}
      {...props}
    />
  )
}

function DrawerTitle({
  className,
  ...props
}: React.ComponentProps<typeof DrawerTitlePrimitive>) {
  return (
    <DrawerTitlePrimitive
      className={cn(textVariants({ variant: "title" }), className)}
      {...props}
    />
  )
}

function DrawerDescription({
  className,
  ...props
}: React.ComponentProps<typeof DrawerDescriptionPrimitive>) {
  return (
    <DrawerDescriptionPrimitive
      className={cn(textVariants({ variant: "muted" }), className)}
      {...props}
    />
  )
}

export {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
}
