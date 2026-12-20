import * as React from "react"
import {
  createSliderController,
  SliderControl,
  SliderIndicator,
  Slider as SliderRoot,
  SliderThumb,
  SliderTrack,
} from "@ui-sdk/react/slider"
import { cn } from "cn"

type SliderRootProps = React.ComponentProps<typeof SliderRoot>

interface SliderProps extends Omit<
  SliderRootProps,
  "value" | "defaultValue" | "onValueChange" | "onValueCommit"
> {
  value?: number[]
  defaultValue?: number[]
  onValueChange?: (value: number[]) => void
  onValueCommit?: (value: number[]) => void
  thumbLabel?: string
  sticky?: boolean
  stickyValue?: number
  origin?: number
  variant?: "default" | "fader"
}

function clamp(val: number, min: number, max: number) {
  return Math.min(max, Math.max(min, val))
}

function toArray(
  val: number | number[] | undefined,
  fallback: number[]
): number[] {
  if (Array.isArray(val)) return val
  if (typeof val === "number") return [val]
  return fallback
}

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  orientation = "horizontal",
  onValueChange,
  onValueCommit,
  thumbLabel = "Value",
  sticky = false,
  stickyValue,
  origin,
  variant = "default",
  controller,
  ...props
}: SliderProps) {
  const [internalController] = React.useState(() =>
    createSliderController<number | number[]>()
  )
  const activeController = controller ?? internalController
  const [uncontrolledValue, setUncontrolledValue] = React.useState<number[]>(
    () => toArray(defaultValue, [min])
  )
  const startValueRef = React.useRef<number[] | null>(null)

  const currentValues = value ?? uncontrolledValue
  const thumbCount = currentValues.length

  const hasOrigin = origin !== undefined && thumbCount === 1 && max > min
  const range = max - min
  const originPercent = hasOrigin
    ? ((clamp(origin, min, max) - min) / range) * 100
    : 0
  const valuePercent = hasOrigin
    ? ((clamp(currentValues[0] ?? min, min, max) - min) / range) * 100
    : 0
  const fillStart = Math.min(originPercent, valuePercent)
  const fillSize = Math.abs(valuePercent - originPercent)

  const handleValueChange: SliderRootProps["onValueChange"] = (
    next,
    details
  ) => {
    const nextArray = toArray(next, [min])
    if (
      sticky &&
      startValueRef.current === null &&
      details.reason !== "imperative" &&
      details.reason !== "reset"
    ) {
      startValueRef.current = [...currentValues]
    }
    if (value === undefined) {
      setUncontrolledValue(nextArray)
    }
    onValueChange?.(nextArray)
  }

  const handleValueCommit: SliderRootProps["onValueCommit"] = (next) => {
    const nextArray = toArray(next, [min])
    if (sticky) {
      const target =
        stickyValue !== undefined
          ? nextArray.map(() => clamp(stickyValue, min, max))
          : (startValueRef.current ?? toArray(defaultValue, [min]))
      startValueRef.current = null
      if (value === undefined) {
        activeController.setValue(target)
      } else {
        onValueChange?.(target)
      }
      onValueCommit?.(target)
      return
    }
    startValueRef.current = null
    onValueCommit?.(nextArray)
  }

  return (
    <SliderRoot
      className={cn("data-horizontal:w-full data-vertical:h-full", className)}
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      orientation={orientation}
      thumbAlignment="edge"
      controller={activeController}
      onValueChange={handleValueChange}
      onValueCommit={handleValueCommit}
      {...props}
    >
      <SliderControl className="group/slider relative flex w-full cursor-pointer touch-none items-center py-2.5 select-none data-disabled:cursor-not-allowed data-disabled:opacity-50 data-vertical:h-full data-vertical:min-h-40 data-vertical:w-auto data-vertical:flex-col data-vertical:px-2 data-vertical:py-0">
        <SliderTrack
          className={cn(
            "relative grow overflow-hidden transition-shadow select-none group-hover/slider:ring-1 group-hover/slider:ring-primary/35",
            variant === "fader"
              ? "recessed-well rounded-sm data-horizontal:h-3 data-horizontal:w-full data-vertical:h-full data-vertical:w-3"
              : "rounded-full bg-input/90 data-horizontal:h-1.5 data-horizontal:w-full data-vertical:h-full data-vertical:w-1.5"
          )}
        >
          {hasOrigin ? (
            <>
              <span
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute bg-foreground/30",
                  orientation === "horizontal"
                    ? "inset-y-0 w-0.5 -translate-x-1/2"
                    : "inset-x-0 h-0.5 translate-y-1/2"
                )}
                style={
                  orientation === "horizontal"
                    ? { left: `${originPercent}%` }
                    : { bottom: `${originPercent}%` }
                }
              />
              <span
                aria-hidden="true"
                data-slot="slider-indicator"
                className={cn(
                  "pointer-events-none absolute bg-primary",
                  variant === "fader" ? "rounded-[2px]" : "rounded-full",
                  orientation === "horizontal" ? "inset-y-0" : "inset-x-0",
                  sticky &&
                    "group-not-data-[dragging]/slider:transition-[left,width,bottom,height] group-not-data-[dragging]/slider:duration-150 group-not-data-[dragging]/slider:ease-out"
                )}
                style={
                  orientation === "horizontal"
                    ? { left: `${fillStart}%`, width: `${fillSize}%` }
                    : { bottom: `${fillStart}%`, height: `${fillSize}%` }
                }
              />
            </>
          ) : (
            <SliderIndicator
              className={cn(
                "bg-primary select-none data-horizontal:h-full data-vertical:w-full",
                sticky &&
                  "group-not-data-[dragging]/slider:transition-[inset-inline-start,left,width,bottom,height] group-not-data-[dragging]/slider:duration-150 group-not-data-[dragging]/slider:ease-out"
              )}
            />
          )}
        </SliderTrack>
        {Array.from({ length: thumbCount }, (_, index) => (
          <SliderThumb
            key={index}
            index={index}
            aria-label={
              thumbCount === 1 ? thumbLabel : `${thumbLabel} ${index + 1}`
            }
            className={cn(
              variant === "fader"
                ? "tactile-cap flex h-6 w-5 shrink-0 items-center justify-center rounded-sm border border-border bg-card ring-ring/40 transition-[color,background-color,border-color,box-shadow] select-none group-hover/slider:border-primary/70 group-hover/slider:bg-muted/70 group-hover/slider:ring-2 group-hover/slider:ring-primary/25 focus-visible:ring-2 focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:outline-hidden data-[dragging]:border-primary data-[dragging]:ring-2 dark:bg-secondary dark:group-hover/slider:bg-secondary/90"
                : "block size-4 shrink-0 rounded-full border border-primary bg-white shadow-xs ring-ring/40 transition-[color,box-shadow,transform] select-none group-hover/slider:scale-105 group-hover/slider:ring-2 focus-visible:ring-2 focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:outline-hidden data-[dragging]:ring-2",
              sticky &&
                "not-data-[dragging]:transition-[inset-inline-start,left,bottom,color,background-color,border-color,box-shadow,transform] not-data-[dragging]:duration-150 not-data-[dragging]:ease-out"
            )}
          >
            {variant === "fader" && (
              <span aria-hidden="true" className="flex items-center gap-0.5">
                <span className="h-3 w-px rounded-full bg-foreground/35" />
                <span className="h-3.5 w-0.5 rounded-full bg-primary" />
                <span className="h-3 w-px rounded-full bg-foreground/35" />
              </span>
            )}
          </SliderThumb>
        ))}
      </SliderControl>
    </SliderRoot>
  )
}

export { Slider }
export type { SliderProps }
