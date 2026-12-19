import { Button } from "@workspace/ui/components/button"
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
} from "@workspace/ui/components/menu"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import {
  BluetoothIcon,
  ChevronDownIcon,
  Loader2Icon,
  MoonIcon,
  PlayIcon,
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
import { m } from "../paraglide/messages"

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
      <Button
        variant="outline"
        size="sm"
        onClick={() => onDarkModeChange(!darkMode)}
      >
        {darkMode ? (
          <SunIcon data-icon="inline-start" />
        ) : (
          <MoonIcon data-icon="inline-start" />
        )}
        {darkMode ? m.app_theme_light() : m.app_theme_dark()}
      </Button>

      {hasHubs && (
        <>
          <div className="inline-flex">
            <Button
              variant="outline"
              size="sm"
              className="rounded-r-none"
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
              {m.header_add_hub()}
            </Button>
            <Menu
              onAction={(value) => {
                if (value === "demo") void connectSimulatedHub(false)
              }}
            >
              <Tooltip>
                <TooltipTrigger
                  render={
                    <MenuTrigger
                      render={
                        <Button
                          variant="outline"
                          size="icon-sm"
                          className="-ml-px rounded-l-none"
                        />
                      }
                      disabled={connecting}
                    />
                  }
                  aria-label={m.header_more_add_hub_options_aria()}
                >
                  <ChevronDownIcon />
                </TooltipTrigger>
                <TooltipContent>{m.common_more_options()}</TooltipContent>
              </Tooltip>
              <MenuContent side="bottom" align="end">
                <MenuItem value="demo">{m.header_add_demo_hub()}</MenuItem>
              </MenuContent>
            </Menu>
          </div>

          {anyStopped && (
            <Button
              size="sm"
              disabled={anyBusy}
              onClick={() => void startAllPrograms()}
            >
              <PlayIcon data-icon="inline-start" />
              {isMulti ? m.header_start_all() : m.header_start_program()}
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
              {m.common_disconnect()}
            </Button>
          )}

          {anyRunning && (
            <Button
              variant="destructive"
              size="sm"
              disabled={anyBusy}
              onClick={() => void stopAllPrograms()}
            >
              <SquareIcon data-icon="inline-start" />
              {m.common_stop()}
            </Button>
          )}
        </>
      )}
    </div>
  )
}
