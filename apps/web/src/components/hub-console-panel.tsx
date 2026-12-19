import type { HubEntry } from "../lib/hub-registry"
import { StdoutViewer } from "./stdout-viewer"

export function HubConsolePanel({ hubs }: { hubs: readonly HubEntry[] }) {
  return (
    <div className="flex flex-col gap-3">
      {hubs.map((entry) => (
        <StdoutViewer
          key={entry.id}
          hubName={entry.displayName}
          lines={entry.snapshot.stdout}
          onClear={() => entry.hub.clearStdout()}
        />
      ))}
    </div>
  )
}
