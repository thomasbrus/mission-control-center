import * as React from "react"
import {
  ColorPicker as ColorPickerRoot,
  ColorPickerArea as ColorPickerAreaPrimitive,
  ColorPickerAreaThumb as ColorPickerAreaThumbPrimitive,
  ColorPickerInput as ColorPickerInputPrimitive,
  ColorPickerSlider as ColorPickerSliderPrimitive,
  ColorPickerSliderThumb as ColorPickerSliderThumbPrimitive,
  ColorPickerSwatch as ColorPickerSwatchPrimitive,
  ColorPickerSwatches as ColorPickerSwatchesPrimitive,
  ColorPickerSwatchItem as ColorPickerSwatchItemPrimitive,
} from "@ui-sdk/react/color-picker"
import { cn } from "cn"

function ColorPicker({
  className,
  ...props
}: React.ComponentProps<typeof ColorPickerRoot>) {
  return (
    <ColorPickerRoot
      className={cn("flex flex-col gap-3", className)}
      {...props}
    />
  )
}

function ColorPickerArea({
  className,
  style,
  ...props
}: React.ComponentProps<typeof ColorPickerAreaPrimitive>) {
  return (
    <ColorPickerAreaPrimitive
      className={cn(
        "relative h-28 w-full cursor-crosshair rounded-xl border border-border/80 shadow-inner select-none data-disabled:pointer-events-none data-disabled:opacity-50",
        className
      )}
      style={{
        background: "var(--color-area-background)",
        ...style,
      }}
      {...props}
    />
  )
}

function ColorPickerAreaThumb({
  className,
  style,
  ...props
}: React.ComponentProps<typeof ColorPickerAreaThumbPrimitive>) {
  return (
    <ColorPickerAreaThumbPrimitive
      className={cn(
        "block size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45),0_2px_6px_rgba(0,0,0,0.4)] outline-none focus-visible:ring-3 focus-visible:ring-ring",
        className
      )}
      style={{
        background: "var(--color-picker-color)",
        ...style,
      }}
      {...props}
    />
  )
}

function ColorPickerSlider({
  className,
  style,
  ...props
}: React.ComponentProps<typeof ColorPickerSliderPrimitive>) {
  return (
    <ColorPickerSliderPrimitive
      className={cn(
        "relative flex h-3.5 w-full cursor-pointer items-center rounded-full border border-black/15 shadow-inner select-none data-disabled:pointer-events-none data-disabled:opacity-50",
        className
      )}
      style={{
        background: "var(--color-slider-background)",
        ...style,
      }}
      {...props}
    />
  )
}

function ColorPickerSliderThumb({
  className,
  ...props
}: React.ComponentProps<typeof ColorPickerSliderThumbPrimitive>) {
  return (
    <ColorPickerSliderThumbPrimitive
      className={cn(
        "tactile-cap block size-4 -translate-x-1/2 rounded-full border-2 border-white bg-card shadow-md outline-none focus-visible:ring-3 focus-visible:ring-ring",
        className
      )}
      {...props}
    />
  )
}

function ColorPickerSwatches({
  className,
  ...props
}: React.ComponentProps<typeof ColorPickerSwatchesPrimitive>) {
  return (
    <ColorPickerSwatchesPrimitive
      className={cn("flex flex-wrap items-center gap-1.5", className)}
      {...props}
    />
  )
}

function ColorPickerSwatchItem({
  className,
  style,
  ...props
}: React.ComponentProps<typeof ColorPickerSwatchItemPrimitive>) {
  return (
    <ColorPickerSwatchItemPrimitive
      className={cn(
        "tactile-cap size-6 rounded-full border border-white/25 transition-transform outline-none hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card data-selected:ring-2 data-selected:ring-foreground data-selected:ring-offset-2 data-selected:ring-offset-card data-disabled:pointer-events-none data-disabled:opacity-40",
        className
      )}
      style={{
        background: "var(--color-picker-color)",
        ...style,
      }}
      {...props}
    />
  )
}

function ColorPickerSwatch({
  className,
  style,
  ...props
}: React.ComponentProps<typeof ColorPickerSwatchPrimitive>) {
  return (
    <ColorPickerSwatchPrimitive
      className={cn(
        "size-6 shrink-0 rounded-lg border border-black/15 shadow-inner",
        className
      )}
      style={{
        background: "var(--color-picker-color)",
        ...style,
      }}
      {...props}
    />
  )
}

function ColorPickerInput({
  className,
  ...props
}: React.ComponentProps<typeof ColorPickerInputPrimitive>) {
  return (
    <ColorPickerInputPrimitive
      className={cn(
        "recessed-well h-7 w-24 rounded-lg border border-border/80 px-2 font-mono text-xs text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25",
        className
      )}
      {...props}
    />
  )
}

export {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaThumb,
  ColorPickerInput,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatch,
  ColorPickerSwatches,
  ColorPickerSwatchItem,
}
