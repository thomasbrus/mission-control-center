import { useState } from "react"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@workspace/ui/components/segmented-control"

import type { HubEntry } from "../lib/hub-registry"
import { StdoutViewer } from "./stdout-viewer"

interface HubConsolePanelProps {
  hubs: readonly HubEntry[]
  selectedHubId?: string
  onSelectHubId?: (id: string) => void
}

export function HubConsolePanel({
  hubs,
  selectedHubId,
  onSelectHubId,
}: HubConsolePanelProps) {
  const [internalId, setInternalId] = useState<string>(hubs[0]?.id ?? "")
  const effectiveId =
    selectedHubId && hubs.some((h) => h.id === selectedHubId)
      ? selectedHubId
      : hubs.some((h) => h.id === internalId)
        ? internalId
        : (hubs[0]?.id ?? "")

  const activeEntry = hubs.find((h) => h.id === effectiveId) ?? hubs[0]

  if (!activeEntry) {
    return null
  }

  const handleSelect = (nextId: string) => {
    setInternalId(nextId)
    onSelectHubId?.(nextId)
  }

  return (
    <div className="flex flex-col gap-3">
      {hubs.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium tracking-wider text-foreground uppercase">
            Console Hub
          </span>
          <SegmentedControl
            aria-label="Select hub console"
            value={activeEntry.id}
            onValueChange={(value) => {
              if (value) {
                handleSelect(value)
              }
            }}
          >
            <SegmentedControlIndicator />
            {hubs.map((entry) => (
              <SegmentedControlItem key={entry.id} value={entry.id}>
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: entry.color }}
                />
                {entry.displayName}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        </div>
      )}

      <StdoutViewer
        lines={activeEntry.snapshot.stdout}
        onClear={() => activeEntry.hub.clearStdout()}
      />
    </div>
  )
}
