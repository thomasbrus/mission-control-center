import { useState } from "react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible"
import { cn } from "@workspace/ui/lib/utils"
import { ChevronDownIcon, TerminalIcon, Trash2Icon } from "lucide-react"

import { m } from "../paraglide/messages"

interface HubConsoleProps {
  lines: readonly string[]
  onClear: () => void
  hubName?: string
}

export function HubConsole({ lines, onClear, hubName }: HubConsoleProps) {
  const [open, setOpen] = useState(true)

  return (
    <Card className="py-3">
      <Collapsible open={open} onOpenChange={setOpen}>
        <CardHeader className="py-0">
          <div className="flex items-center justify-between gap-2">
            <CollapsibleTrigger className="flex flex-1 items-center gap-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <ChevronDownIcon
                className={cn(
                  "size-4 text-muted-foreground transition-transform duration-150",
                  !open && "-rotate-90"
                )}
              />
              <CardTitle className="flex items-center gap-2 text-sm">
                <TerminalIcon className="size-4 text-muted-foreground" />
                {hubName
                  ? m.console_title_hub({ hubName })
                  : m.console_title_default()}
              </CardTitle>
              <Badge variant="secondary" className="font-mono text-[10px]">
                {m.console_lines_count({ count: lines.length })}
              </Badge>
            </CollapsibleTrigger>

            <Button
              variant="outline"
              size="xs"
              disabled={lines.length === 0}
              onClick={onClear}
            >
              <Trash2Icon data-icon="inline-start" />
              {m.common_clear()}
            </Button>
          </div>
        </CardHeader>

        <CollapsiblePanel>
          <CardContent className="pt-3">
            <pre className="instrument-screen max-h-56 min-h-24 overflow-auto rounded-md p-3 font-mono text-xs leading-relaxed text-foreground">
              {lines.length === 0
                ? m.console_waiting_output()
                : lines.join("\n")}
            </pre>
          </CardContent>
        </CollapsiblePanel>
      </Collapsible>
    </Card>
  )
}
