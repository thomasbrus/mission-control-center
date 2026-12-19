import * as React from "react"
import {
  Slider as SliderPrimitive,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from "@ui-sdk/react/slider"
import { cn } from "cn"

interface SliderProps
  extends Omit<
    React.ComponentProps<typeof SliderPrimitive>,
    "value" | "defaultValue" | "onValueChange"
  > {
  value?: number[]
  defaultValue?: number[]
  onValueChange?: (value: number[]) => void
  thumbLabel?: string
}

function Slider({
  className,
  value,
  defaultValue,
  onValueChange,
  thumbLabel = "Value",
  ...props
}: SliderProps) {
  const thumbCount = (value ?? defaultValue ?? [0]).length

  return (
    <SliderPrimitive
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => {
        if (onValueChange) {
          onValueChange(Array.isArray(next) ? next : [next])
        }
      }}
      className={cn("relative flex w-full touch-none items-center select-none", className)}
      {...props}
    >
      <SliderControl className="flex h-6 w-full cursor-pointer items-center">
        <SliderTrack className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-muted">
          <SliderIndicator className="absolute h-full rounded-full bg-primary" />
          {Array.from({ length: thumbCount }, (_, idx) => (
            <SliderThumb
              key={idx}
              index={idx}
              aria-label={thumbLabel}
              className="block size-4 rounded-full border-2 border-primary bg-background shadow-xs transition-transform hover:scale-110 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40"
            />
          ))}
        </SliderTrack>
      </SliderControl>
    </SliderPrimitive>
  )
}

export { Slider }
