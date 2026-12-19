import { Button } from "@workspace/ui/components/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import { ArrowLeftRightIcon, RadioIcon, XIcon } from "lucide-react"

import {
  STANDARD_AXES,
  STANDARD_BUTTONS,
  type GamepadInputSource,
} from "../lib/gamepad/types"

export interface GamepadInputPickerProps {
  label: string
  value?: GamepadInputSource
  allowedKinds: readonly ("axis" | "button")[]
  capturing: boolean
  canCapture: boolean
  onStartCapture: () => void
  onCancelCapture: () => void
  onChange: (next: GamepadInputSource | undefined) => void
}

function encodeOption(input?: GamepadInputSource): string {
  if (!input) {
    return "none"
  }
  return `${input.kind}:${input.index}`
}

function decodeOption(
  raw: string,
  prev?: GamepadInputSource
): GamepadInputSource | undefined {
  if (raw === "none") {
    return undefined
  }
  const [kind, idxStr] = raw.split(":")
  const index = Number(idxStr)
  if ((kind !== "axis" && kind !== "button") || Number.isNaN(index)) {
    return undefined
  }
  return {
    kind,
    index,
    ...(kind === "axis" ? { inverted: prev?.kind === "axis" ? prev.inverted : false } : {}),
  }
}

export function GamepadInputPicker({
  label,
  value,
  allowedKinds,
  capturing,
  canCapture,
  onStartCapture,
  onCancelCapture,
  onChange,
}: GamepadInputPickerProps) {
  const options: Array<{ value: string; label: string }> = [
    { value: "none", label: "Unassigned" },
    ...(allowedKinds.includes("axis")
      ? STANDARD_AXES.map((a) => ({
          value: `axis:${a.index}`,
          label: a.label,
        }))
      : []),
    ...(allowedKinds.includes("button")
      ? STANDARD_BUTTONS.map((b) => ({
          value: `button:${b.index}`,
          label: b.label,
        }))
      : []),
  ]

  const currentKey = encodeOption(value)
  if (
    value &&
    !options.some((opt) => opt.value === currentKey)
  ) {
    options.push({
      value: currentKey,
      label:
        value.kind === "axis"
          ? `Axis ${value.index}`
          : `Button ${value.index}`,
    })
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-sm font-medium text-foreground">{label}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {capturing ? (
          <div className="flex flex-1 items-center justify-between gap-2 rounded-md border border-primary bg-primary/10 px-2.5 py-1.5 text-sm font-medium text-foreground">
            <span className="flex items-center gap-2">
              <RadioIcon className="size-4 animate-pulse text-primary" />
              {allowedKinds.includes("axis") && allowedKinds.includes("button")
                ? "Press a button or move a stick…"
                : allowedKinds.includes("axis")
                  ? "Move a stick…"
                  : "Press a button or trigger…"}
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={onCancelCapture}
              className="h-6 px-2"
            >
              <XIcon className="size-3.5" />
              Cancel
            </Button>
          </div>
        ) : (
          <>
            <div className="min-w-40 flex-1">
              <Select
                items={options}
                value={currentKey}
                onValueChange={(next) => {
                  if (next) {
                    onChange(decodeOption(next, value))
                  }
                }}
              >
                <SelectTrigger aria-label={label}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {options.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!canCapture}
                    onClick={onStartCapture}
                  />
                }
              >
                <RadioIcon className="size-3.5" />
                Bind
              </TooltipTrigger>
              <TooltipContent>
                {canCapture
                  ? "Listen for next controller input"
                  : "Connect a gamepad to capture"}
              </TooltipContent>
            </Tooltip>

            {value?.kind === "axis" && (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      size="icon-sm"
                      variant={value.inverted ? "default" : "outline"}
                      aria-label="Invert axis"
                      aria-pressed={Boolean(value.inverted)}
                      onClick={() =>
                        onChange({ ...value, inverted: !value.inverted })
                      }
                    />
                  }
                >
                  <ArrowLeftRightIcon className="size-3.5" />
                </TooltipTrigger>
                <TooltipContent>Invert axis</TooltipContent>
              </Tooltip>
            )}
          </>
        )}
      </div>
    </div>
  )
}
