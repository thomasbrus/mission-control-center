import type { HubEntry } from "../lib/hub-registry"
import { HubConsole } from "./hub-console"

export function HubConsolePanel({ hubs }: { hubs: readonly HubEntry[] }) {
  return (
    <div className="flex flex-col gap-3">
      {hubs.map((entry) => (
        <HubConsole
          key={entry.id}
          hubName={entry.displayName}
          lines={entry.snapshot.stdout}
          onClear={() => entry.hub.clearStdout()}
        />
      ))}
    </div>
  )
}
