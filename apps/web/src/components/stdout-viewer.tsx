import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { TerminalIcon, Trash2Icon } from "lucide-react"

interface StdoutViewerProps {
  lines: readonly string[]
  onClear: () => void
}

export function StdoutViewer({ lines, onClear }: StdoutViewerProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <CardTitle className="flex items-center gap-2">
              <TerminalIcon className="size-4" />
              Hub stdout
            </CardTitle>
            <CardDescription>
              Raw MicroPython print logs and tracebacks
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="xs"
            disabled={lines.length === 0}
            onClick={onClear}
          >
            <Trash2Icon data-icon="inline-start" />
            Clear
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        <pre className="max-h-56 min-h-28 overflow-auto rounded-xl border border-border bg-muted/50 p-3 font-mono text-xs leading-relaxed text-foreground">
          {lines.length === 0
            ? "No stdout output yet."
            : lines.join("\n")}
        </pre>
      </CardContent>
    </Card>
  )
}
