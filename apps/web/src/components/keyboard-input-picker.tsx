import { Button } from "@workspace/ui/components/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import { Text } from "@workspace/ui/components/text"
import { cn } from "@workspace/ui/lib/utils"
import { KeyboardIcon, XIcon } from "lucide-react"

import {
  formatKeyboardKey,
  type KeyboardKeyBinding,
} from "../lib/gamepad/types"
import { m } from "../paraglide/messages"

export interface KeyboardInputPickerProps {
  label: string
  value?: KeyboardKeyBinding
  capturing: boolean
  onStartCapture: () => void
  onCancelCapture: () => void
  onChange: (next: KeyboardKeyBinding | undefined) => void
}

export function KeyboardInputPicker({
  label,
  value,
  capturing,
  onStartCapture,
  onCancelCapture,
  onChange,
}: KeyboardInputPickerProps) {
  const formatted = formatKeyboardKey(value)

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Text variant="label">{label}</Text>
      <div className="flex flex-wrap items-center gap-1.5">
        {capturing ? (
          <div className="flex flex-1 items-center justify-between gap-2 rounded-md border border-primary bg-primary/10 px-2.5 py-1.5 text-sm font-medium text-foreground">
            <span className="flex items-center gap-2">
              <KeyboardIcon className="size-4 animate-pulse text-primary" />
              {m.controls_keyboard_listen()}
            </span>
            <Button
              type="button"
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
            <button
              type="button"
              aria-label={label}
              onClick={onStartCapture}
              className={cn(
                "flex h-9 min-w-36 flex-1 items-center justify-between rounded-md border px-3 text-sm font-medium transition-colors",
                value
                  ? "border-border bg-card text-foreground hover:bg-secondary/60"
                  : "border-dashed border-border bg-card text-foreground hover:bg-secondary/60"
              )}
            >
              <span className="font-mono">{formatted}</span>
            </button>

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onStartCapture}
                  />
                }
              >
                <KeyboardIcon className="size-3.5" />
                {m.gamepad_picker_bind()}
              </TooltipTrigger>
              <TooltipContent>
                {m.controls_keyboard_bind_tooltip()}
              </TooltipContent>
            </Tooltip>

            {value && (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      aria-label={m.controls_keyboard_clear_aria()}
                      onClick={() => onChange(undefined)}
                    />
                  }
                >
                  <XIcon className="size-3.5" />
                </TooltipTrigger>
                <TooltipContent>{m.common_clear()}</TooltipContent>
              </Tooltip>
            )}
          </>
        )}
      </div>
    </div>
  )
}
