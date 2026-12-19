import { Button } from "@workspace/ui/components/button"
import { Toggle } from "@workspace/ui/components/toggle"
import {
  BluetoothIcon,
  CpuIcon,
  Loader2Icon,
  MoonIcon,
  PlayIcon,
  PlusIcon,
  SquareIcon,
  SunIcon,
  UnplugIcon,
} from "lucide-react"

import {
  connectRealHub,
  connectSimulatedHub,
  disconnectAllHubs,
  startAllPrograms,
  stopAllPrograms,
  type HubEntry,
} from "../lib/hub-registry"

interface HeaderActionsProps {
  hubs: readonly HubEntry[]
  connecting: boolean
  darkMode: boolean
  onDarkModeChange: (dark: boolean) => void
}

export function HeaderActions({
  hubs,
  connecting,
  darkMode,
  onDarkModeChange,
}: HeaderActionsProps) {
  const connectedHubs = hubs.filter(
    (h) => h.snapshot.connectionState === "connected"
  )
  const anyRunning = connectedHubs.some((h) => h.snapshot.programRunning)
  const anyStopped = connectedHubs.some((h) => !h.snapshot.programRunning)
  const anyBusy = hubs.some((h) => h.programBusy)
  const hasHubs = hubs.length > 0
  const isMulti = hubs.length > 1

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Toggle
        aria-label="Toggle dark mode"
        pressed={darkMode}
        onPressedChange={onDarkModeChange}
        className="size-8 p-0"
      >
        {darkMode ? (
          <SunIcon className="size-4" />
        ) : (
          <MoonIcon className="size-4" />
        )}
      </Toggle>

      {hasHubs && (
        <>
          <Button
            variant="outline"
            size="sm"
            disabled={connecting}
            onClick={() => void connectRealHub()}
          >
            {connecting ? (
              <Loader2Icon
                data-icon="inline-start"
                className="animate-spin"
              />
            ) : (
              <BluetoothIcon data-icon="inline-start" />
            )}
            Add Hub
          </Button>

          <Button
            variant="outline"
            size="sm"
            disabled={connecting}
            onClick={() => void connectSimulatedHub(false)}
          >
            <PlusIcon data-icon="inline-start" />
            <CpuIcon className="size-3.5" />
            Add Demo Hub
          </Button>

          {anyRunning && (
            <Button
              variant="destructive"
              size="sm"
              disabled={anyBusy}
              onClick={() => void stopAllPrograms()}
            >
              <SquareIcon data-icon="inline-start" />
              {isMulti ? "Stop All" : "Stop Program"}
            </Button>
          )}

          {anyStopped && (
            <Button
              size="sm"
              disabled={anyBusy}
              onClick={() => void startAllPrograms()}
            >
              <PlayIcon data-icon="inline-start" />
              {isMulti ? "Start All" : "Start Program"}
            </Button>
          )}

          {connectedHubs.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              disabled={anyBusy}
              onClick={() => void disconnectAllHubs()}
            >
              <UnplugIcon data-icon="inline-start" />
              {isMulti ? "Disconnect All" : "Disconnect"}
            </Button>
          )}
        </>
      )}
    </div>
  )
}
