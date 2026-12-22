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
import { Text } from "@workspace/ui/components/text"
import { ArrowLeftRightIcon, RadioIcon, XIcon } from "lucide-react"

import {
  getStandardAxes,
  getStandardButtons,
  type GamepadLayout,
} from "../lib/gamepad/labels"
import type { GamepadInputSource } from "../lib/gamepad/types"
import { m } from "../paraglide/messages"

export interface GamepadInputPickerProps {
  label: string
  value?: GamepadInputSource
  layout?: GamepadLayout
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
    ...(kind === "axis"
      ? { inverted: prev?.kind === "axis" ? prev.inverted : false }
      : {}),
  }
}

export function GamepadInputPicker({
  label,
  value,
  layout,
  allowedKinds,
  capturing,
  canCapture,
  onStartCapture,
  onCancelCapture,
  onChange,
}: GamepadInputPickerProps) {
  const options: Array<{ value: string; label: string }> = [
    { value: "none", label: m.gamepad_input_unassigned() },
    ...(allowedKinds.includes("axis")
      ? getStandardAxes().map((a) => ({
          value: `axis:${a.index}`,
          label: a.label,
        }))
      : []),
    ...(allowedKinds.includes("button")
      ? getStandardButtons(layout).map((b) => ({
          value: `button:${b.index}`,
          label: b.label,
        }))
      : []),
  ]

  const currentKey = encodeOption(value)
  if (value && !options.some((opt) => opt.value === currentKey)) {
    options.push({
      value: currentKey,
      label:
        value.kind === "axis"
          ? m.gamepad_input_axis_fallback({ index: value.index })
          : m.gamepad_input_button_fallback({ index: value.index }),
    })
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Text variant="label">{label}</Text>
      <div className="flex flex-wrap items-center gap-1.5">
        {capturing ? (
          <div className="flex flex-1 items-center justify-between gap-2 rounded-md border border-primary bg-primary/10 px-2.5 py-1.5 text-sm font-medium text-foreground">
            <span className="flex items-center gap-2">
              <RadioIcon className="size-4 animate-pulse text-primary" />
              {allowedKinds.includes("axis") && allowedKinds.includes("button")
                ? m.gamepad_picker_listen_any()
                : allowedKinds.includes("axis")
                  ? m.gamepad_picker_listen_axis()
                  : m.gamepad_picker_listen_button()}
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={onCancelCapture}
              className="h-6 px-2"
            >
              <XIcon className="size-3.5" />
              {m.common_cancel()}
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
                    variant="outline"
                    aria-disabled={!canCapture || undefined}
                    className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
                    onClick={() => {
                      if (canCapture) onStartCapture()
                    }}
                  />
                }
              >
                <RadioIcon className="size-3.5" />
                {m.gamepad_picker_bind()}
              </TooltipTrigger>
              <TooltipContent>
                {canCapture
                  ? m.gamepad_picker_bind_tooltip()
                  : m.gamepad_picker_bind_disabled_tooltip()}
              </TooltipContent>
            </Tooltip>

            {value?.kind === "axis" && (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      size="icon"
                      variant={value.inverted ? "default" : "outline"}
                      aria-label={m.gamepad_picker_invert_axis()}
                      aria-pressed={Boolean(value.inverted)}
                      onClick={() =>
                        onChange({ ...value, inverted: !value.inverted })
                      }
                    />
                  }
                >
                  <ArrowLeftRightIcon className="size-3.5" />
                </TooltipTrigger>
                <TooltipContent>
                  {m.gamepad_picker_invert_axis()}
                </TooltipContent>
              </Tooltip>
            )}
          </>
        )}
      </div>
    </div>
  )
}
