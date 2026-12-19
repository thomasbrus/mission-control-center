import { useEffect, useState } from "react"
import { createFileRoute } from "@tanstack/react-router"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@workspace/ui/components/segmented-control"
import { Separator } from "@workspace/ui/components/separator"
import { cn } from "@workspace/ui/lib/utils"
import {
  AlertCircleIcon,
  BatteryIcon,
  CpuIcon,
  Gamepad2Icon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PlayIcon,
  RefreshCwIcon,
  SlidersHorizontalIcon,
  SquareIcon,
  TerminalIcon,
  UnplugIcon,
  XIcon,
} from "lucide-react"

import {
  MotorsSection,
  SensorsSection,
  collectHubDevices,
} from "../components/device-grids"
import { HeaderActions } from "../components/header-actions"
import { GamepadPanel } from "../components/gamepad-panel"
import { HubCard } from "../components/hub-card"
import { HubConsolePanel } from "../components/hub-console-panel"
import { HubOnboarding } from "../components/hub-onboarding"
import {
  connectRealHub,
  connectSimulatedHub,
  disconnectHub,
  dismissHub,
  reconnectHub,
  startHubProgram,
  stopHubProgram,
  useHubRegistry,
} from "../lib/hub-registry"
import { useMultiHubTelemetryHistory } from "../lib/telemetry-history"

export const Route = createFileRoute("/")({ component: ControlCenterPage })

type SidebarSection = "controls" | "hubs" | "console" | "gamepad"
type DeviceFilter = "all" | "motors" | "sensors"

function ControlCenterPage() {
  const { hubs, connecting, connectingMode, flashProgress, error } =
    useHubRegistry()
  const histories = useMultiHubTelemetryHistory(hubs)
  const [darkMode, setDarkMode] = useState(true)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [section, setSection] = useState<SidebarSection>("controls")
  const [deviceFilter, setDeviceFilter] = useState<DeviceFilter>("all")
  const [selectedHubId, setSelectedHubId] = useState<string | "all">("all")

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode)
  }, [darkMode])

  const effectiveHubId =
    selectedHubId === "all" || hubs.some((h) => h.id === selectedHubId)
      ? selectedHubId
      : "all"

  const allDevices = collectHubDevices(hubs, "all")
  const filteredDevices = collectHubDevices(hubs, effectiveHubId)
  const allDeviceCount = allDevices.motors.length + allDevices.totalSensors
  const filteredDeviceCount =
    filteredDevices.motors.length + filteredDevices.totalSensors

  const selectedEntry =
    effectiveHubId === "all"
      ? undefined
      : hubs.find((h) => h.id === effectiveHubId)

  return (
    <main className="flex min-h-svh w-full flex-col gap-4 p-4 lg:p-5">
      <header className="chassis-panel flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border px-4 py-3">
        <div className="flex items-center gap-3">
          {hubs.length > 0 && (
            <Button
              variant="outline"
              size="icon-sm"
              aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
              onClick={() => setSidebarOpen((open) => !open)}
            >
              {sidebarOpen ? (
                <PanelLeftCloseIcon className="size-4" />
              ) : (
                <PanelLeftOpenIcon className="size-4" />
              )}
            </Button>
          )}
          <img
            src="/favicon.svg"
            alt=""
            aria-hidden="true"
            className="size-9 shrink-0"
          />
          <div className="flex flex-col gap-0.5">
            <h1 className="text-lg font-semibold tracking-tight">
              Pybricks Control Center
            </h1>
            <p className="text-sm text-muted-foreground">
              Control your Pybricks hubs, motors, and sensors over Bluetooth.
            </p>
          </div>
        </div>

        <HeaderActions
          hubs={hubs}
          connecting={connecting}
          darkMode={darkMode}
          onDarkModeChange={setDarkMode}
        />
      </header>

      {error && (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <div className="flex flex-col gap-0.5">
            <AlertTitle>Connection error</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </div>
        </Alert>
      )}

      {hubs.length === 0 && (
        <HubOnboarding
          connecting={connecting}
          isSimulated={connectingMode === "simulated"}
          flashProgress={flashProgress}
          onConnectReal={() => void connectRealHub()}
          onConnectSimulated={() => void connectSimulatedHub(true)}
        />
      )}

      {hubs.length > 0 && (
        <div
          className={cn(
            "grid flex-1 gap-4",
            sidebarOpen ? "lg:grid-cols-[270px_1fr]" : "grid-cols-1"
          )}
        >
          {sidebarOpen && (
            <aside
              aria-label="Workspace navigation and hub roster"
              className="chassis-panel flex h-fit flex-col gap-4 rounded-lg border border-border p-3 lg:sticky lg:top-4"
            >
              <nav aria-label="Sections" className="flex flex-col gap-1">
                <span className="px-2 pb-1 text-xs font-medium tracking-wider text-foreground uppercase">
                  Views
                </span>
                <button
                  type="button"
                  onClick={() => setSection("controls")}
                  aria-current={section === "controls" ? "page" : undefined}
                  className={cn(
                    "flex items-center justify-between rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                    section === "controls"
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                  )}
                >
                  <span className="flex items-center gap-2">
                    <SlidersHorizontalIcon className="size-4" />
                    Motors &amp; Sensors
                  </span>
                  <Badge variant="outline" className="font-mono">
                    {allDeviceCount}
                  </Badge>
                </button>

                <button
                  type="button"
                  onClick={() => setSection("hubs")}
                  aria-current={section === "hubs" ? "page" : undefined}
                  className={cn(
                    "flex items-center justify-between rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                    section === "hubs"
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                  )}
                >
                  <span className="flex items-center gap-2">
                    <CpuIcon className="size-4" />
                    Hubs
                  </span>
                  <Badge variant="outline" className="font-mono">
                    {hubs.length}
                  </Badge>
                </button>

                <button
                  type="button"
                  onClick={() => setSection("console")}
                  aria-current={section === "console" ? "page" : undefined}
                  className={cn(
                    "flex items-center justify-between rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                    section === "console"
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                  )}
                >
                  <span className="flex items-center gap-2">
                    <TerminalIcon className="size-4" />
                    Console
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSection("gamepad")}
                  aria-current={section === "gamepad" ? "page" : undefined}
                  className={cn(
                    "flex items-center justify-between rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                    section === "gamepad"
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Gamepad2Icon className="size-4" />
                    Gamepad
                  </span>
                  <Badge variant="secondary">Preview</Badge>
                </button>
              </nav>

              <Separator />

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-2">
                  <span className="text-xs font-medium tracking-wider text-foreground uppercase">
                    Hub Roster ({hubs.length})
                  </span>
                  {effectiveHubId !== "all" && (
                    <button
                      type="button"
                      onClick={() => setSelectedHubId("all")}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Show all
                    </button>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  {hubs.map((entry) => {
                    const isDisconnected =
                      entry.snapshot.connectionState === "disconnected"
                    const isRunning =
                      !isDisconnected && entry.snapshot.programRunning
                    const isSelected = effectiveHubId === entry.id

                    return (
                      <div
                        key={entry.id}
                        className={cn(
                          "flex flex-col gap-2 rounded-md border bg-card p-2.5 transition-colors",
                          isSelected ? "border-primary" : "border-border"
                        )}
                        style={{
                          borderLeftWidth: 3,
                          borderLeftColor: entry.color,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedHubId(isSelected ? "all" : entry.id)
                          }
                          className="flex items-center justify-between gap-2 text-left"
                        >
                          <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-foreground">
                            <span
                              aria-hidden="true"
                              className="size-2 shrink-0 rounded-full"
                              style={{
                                backgroundColor: isDisconnected
                                  ? "var(--destructive)"
                                  : entry.color,
                              }}
                            />
                            <span className="truncate">
                              {entry.displayName}
                            </span>
                          </span>
                          {!isDisconnected && (
                            <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs text-foreground">
                              <BatteryIcon className="size-3.5" />
                              {entry.snapshot.battery.percentage}%
                            </span>
                          )}
                        </button>

                        <div className="flex items-center justify-between gap-1.5">
                          <Badge
                            variant={
                              isDisconnected
                                ? "destructive"
                                : isRunning
                                  ? "outline"
                                  : "secondary"
                            }
                          >
                            {isDisconnected
                              ? "Disconnected"
                              : isRunning
                                ? "Running"
                                : "Stopped"}
                          </Badge>

                          <div className="flex items-center gap-1">
                            {!isDisconnected ? (
                              <>
                                {isRunning ? (
                                  <Button
                                    size="icon-xs"
                                    variant="secondary"
                                    aria-label={`Stop ${entry.displayName}`}
                                    disabled={entry.programBusy}
                                    onClick={() =>
                                      void stopHubProgram(entry.id)
                                    }
                                  >
                                    <SquareIcon className="size-3" />
                                  </Button>
                                ) : (
                                  <Button
                                    size="icon-xs"
                                    aria-label={`Start ${entry.displayName}`}
                                    disabled={entry.programBusy}
                                    onClick={() =>
                                      void startHubProgram(entry.id)
                                    }
                                  >
                                    <PlayIcon className="size-3" />
                                  </Button>
                                )}
                                <Button
                                  size="icon-xs"
                                  variant="ghost"
                                  aria-label={`Disconnect ${entry.displayName}`}
                                  disabled={entry.programBusy}
                                  onClick={() => void disconnectHub(entry.id)}
                                >
                                  <UnplugIcon className="size-3" />
                                </Button>
                              </>
                            ) : (
                              <>
                                <Button
                                  size="icon-xs"
                                  aria-label={`Reconnect ${entry.displayName}`}
                                  onClick={() => void reconnectHub(entry.id)}
                                >
                                  <RefreshCwIcon className="size-3" />
                                </Button>
                                <Button
                                  size="icon-xs"
                                  variant="ghost"
                                  aria-label={`Dismiss ${entry.displayName}`}
                                  onClick={() => dismissHub(entry.id)}
                                >
                                  <XIcon className="size-3" />
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </aside>
          )}

          <div className="flex min-w-0 flex-col gap-4">
            {section === "controls" && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-foreground">
                      {selectedEntry
                        ? `${selectedEntry.displayName} Devices`
                        : "All Motors & Sensors"}
                    </h2>
                    {selectedEntry && (
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => setSelectedHubId("all")}
                      >
                        Clear hub filter
                      </Button>
                    )}
                  </div>

                  <SegmentedControl
                    aria-label="Filter device type"
                    value={deviceFilter}
                    onValueChange={(value) => {
                      if (value) {
                        setDeviceFilter(value as DeviceFilter)
                      }
                    }}
                  >
                    <SegmentedControlIndicator />
                    <SegmentedControlItem value="all">
                      All ({filteredDeviceCount})
                    </SegmentedControlItem>
                    <SegmentedControlItem value="motors">
                      Motors ({filteredDevices.motors.length})
                    </SegmentedControlItem>
                    <SegmentedControlItem value="sensors">
                      Sensors ({filteredDevices.totalSensors})
                    </SegmentedControlItem>
                  </SegmentedControl>
                </div>

                {(deviceFilter === "all" || deviceFilter === "sensors") && (
                  <SensorsSection
                    devices={filteredDevices}
                    histories={histories}
                  />
                )}
                {(deviceFilter === "all" || deviceFilter === "motors") && (
                  <MotorsSection
                    devices={filteredDevices}
                    histories={histories}
                  />
                )}
                {filteredDeviceCount === 0 && (
                  <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                    No motors or sensors detected for the current selection.
                  </div>
                )}
              </>
            )}

            {section === "hubs" && (
              <div className="flex flex-col gap-4">
                {(selectedEntry ? [selectedEntry] : hubs).map((entry) => (
                  <HubCard key={entry.id} entry={entry} />
                ))}
              </div>
            )}

            {section === "console" && (
              <HubConsolePanel hubs={selectedEntry ? [selectedEntry] : hubs} />
            )}

            {section === "gamepad" && <GamepadPanel devices={allDevices} />}
          </div>
        </div>
      )}
    </main>
  )
}
