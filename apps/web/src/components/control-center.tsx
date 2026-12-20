import { Link, Outlet, useLocation, useRouter } from "@tanstack/react-router"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@workspace/ui/components/segmented-control"
import { Text } from "@workspace/ui/components/text"
import {
  AlertCircleIcon,
  CpuIcon,
  Gamepad2Icon,
  SlidersHorizontalIcon,
  TerminalIcon,
} from "lucide-react"
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
} from "react"

import {
  MotorsSection,
  SensorsSection,
  DeviceGrid,
  collectHubDevices,
  findDeviceCategoryByAnchorId,
} from "../components/device-grids"
import {
  GamepadDriveProvider,
  useGamepadDrive,
} from "../components/gamepad-drive-provider"
import { GamepadPanel } from "../components/gamepad-panel"
import { HeaderActions } from "../components/header-actions"
import { HubCard } from "../components/hub-card"
import { HubConsolePanel } from "../components/hub-console-panel"
import { snapshotGamepads } from "../lib/gamepad/engine"
import { useHubRegistry } from "../lib/hub-registry"
import { useMultiHubTelemetryHistory } from "../lib/telemetry-history"
import { saveDarkMode } from "../lib/theme"
import { m } from "../paraglide/messages"

type DeviceFilter = "all" | "motors" | "sensors"

type WorkspaceContext = {
  hubs: ReturnType<typeof useHubRegistry>["hubs"]
  histories: ReturnType<typeof useMultiHubTelemetryHistory>
  allDevices: ReturnType<typeof collectHubDevices>
  deviceFilter: DeviceFilter
  setDeviceFilter: (filter: DeviceFilter) => void
}

const WorkspaceContext = createContext<WorkspaceContext | null>(null)

function useWorkspace() {
  const context = useContext(WorkspaceContext)
  if (!context) {
    throw new Error("Workspace views must be rendered inside ControlCenterPage")
  }
  return context
}

function WorkspaceHeaderActions(
  props: Omit<ComponentProps<typeof HeaderActions>, "driving" | "onStopDriving">
) {
  const { mode, stopDriving } = useGamepadDrive()
  return (
    <HeaderActions
      {...props}
      driving={mode === "drive"}
      onStopDriving={() => stopDriving()}
    />
  )
}

export function ControlCenterPage() {
  const { hubs, connecting, error } = useHubRegistry()
  const router = useRouter()
  const pathname = useLocation({ select: (location) => location.pathname })
  const histories = useMultiHubTelemetryHistory(hubs)
  const [darkMode, setDarkMode] = useState(true)
  const [deviceFilter, setDeviceFilter] = useState<DeviceFilter>("all")
  const [connectedGamepadCount, setConnectedGamepadCount] = useState(0)

  useEffect(() => {
    setDarkMode(document.documentElement.classList.contains("dark"))
  }, [])

  useEffect(() => {
    const syncGamepads = () => {
      const count = snapshotGamepads().length
      setConnectedGamepadCount((prev) => (prev === count ? prev : count))
    }
    syncGamepads()
    window.addEventListener("gamepadconnected", syncGamepads)
    window.addEventListener("gamepaddisconnected", syncGamepads)
    const intervalId = window.setInterval(syncGamepads, 1000)
    return () => {
      window.removeEventListener("gamepadconnected", syncGamepads)
      window.removeEventListener("gamepaddisconnected", syncGamepads)
      window.clearInterval(intervalId)
    }
  }, [])

  useEffect(() => {
    void router.invalidate()
  }, [router, hubs.length > 0])

  const allDevices = collectHubDevices(hubs, "all")
  const allDeviceCount = allDevices.motors.length + allDevices.totalSensors

  return (
    <GamepadDriveProvider hubs={hubs} keyboardActive={pathname === "/controls"}>
      <div className="flex min-h-svh w-full flex-col lg:flex-row">
        <aside
          aria-label={m.nav_workspace_aria()}
          className="flex shrink-0 flex-col border-b border-sidebar-border bg-sidebar text-sidebar-foreground lg:sticky lg:top-0 lg:h-svh lg:w-64 lg:border-r lg:border-b-0"
        >
          <Link
            to="/"
            className="flex items-center gap-3 px-4 py-4 text-sm font-semibold tracking-tight"
          >
            <img
              src="/favicon.svg"
              alt=""
              aria-hidden="true"
              className="size-9 shrink-0"
            />
            <span>{m.app_name()}</span>
          </Link>

          {hubs.length > 0 && (
            <nav
              aria-label={m.nav_sections_aria()}
              className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-x-visible"
            >
              <Text
                variant="eyebrow"
                className="hidden px-2 pt-2 pb-1 lg:block"
              >
                {m.nav_views_heading()}
              </Text>
              <Link
                to="/hubs"
                activeOptions={{ exact: true }}
                activeProps={{ className: "bg-secondary text-foreground" }}
                inactiveProps={{
                  className:
                    "text-muted-foreground hover:bg-secondary/50 hover:text-foreground",
                }}
                className="flex shrink-0 items-center justify-between gap-3 rounded-md px-2.5 py-2 text-sm font-medium transition-colors"
              >
                <span className="flex items-center gap-2">
                  <CpuIcon className="size-4" />
                  {m.nav_hubs()}
                </span>
                <Badge variant="outline" className="font-mono">
                  {hubs.length}
                </Badge>
              </Link>

              <Link
                to="/motors-sensors"
                activeOptions={{ exact: true }}
                activeProps={{ className: "bg-secondary text-foreground" }}
                inactiveProps={{
                  className:
                    "text-muted-foreground hover:bg-secondary/50 hover:text-foreground",
                }}
                className="flex shrink-0 items-center justify-between gap-3 rounded-md px-2.5 py-2 text-sm font-medium transition-colors"
              >
                <span className="flex items-center gap-2">
                  <SlidersHorizontalIcon className="size-4" />
                  {m.nav_motors_sensors()}
                </span>
                <Badge variant="outline" className="font-mono">
                  {allDeviceCount}
                </Badge>
              </Link>

              <Link
                to="/controls"
                activeOptions={{ exact: true }}
                activeProps={{ className: "bg-secondary text-foreground" }}
                inactiveProps={{
                  className:
                    "text-muted-foreground hover:bg-secondary/50 hover:text-foreground",
                }}
                className="flex shrink-0 items-center justify-between gap-3 rounded-md px-2.5 py-2 text-sm font-medium transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Gamepad2Icon className="size-4" />
                  {m.nav_controls()}
                </span>
                {connectedGamepadCount > 0 && (
                  <Badge variant="outline" className="font-mono">
                    {connectedGamepadCount}
                  </Badge>
                )}
              </Link>

              <Link
                to="/console"
                activeOptions={{ exact: true }}
                activeProps={{ className: "bg-secondary text-foreground" }}
                inactiveProps={{
                  className:
                    "text-muted-foreground hover:bg-secondary/50 hover:text-foreground",
                }}
                className="flex shrink-0 items-center justify-between gap-3 rounded-md px-2.5 py-2 text-sm font-medium transition-colors"
              >
                <span className="flex items-center gap-2">
                  <TerminalIcon className="size-4" />
                  {m.nav_console()}
                </span>
              </Link>
            </nav>
          )}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 lg:px-6">
            <Text as="h1" variant="title">
              {hubs.length > 0
                ? m.nav_header_workspace()
                : m.nav_header_get_started()}
            </Text>
            <WorkspaceHeaderActions
              hubs={hubs}
              connecting={connecting}
              darkMode={darkMode}
              onDarkModeChange={(dark) => {
                setDarkMode(dark)
                saveDarkMode(dark)
              }}
            />
          </header>

          <main className="flex min-w-0 flex-1 flex-col gap-4 p-4 lg:p-6">
            {error && (
              <Alert variant="destructive">
                <AlertCircleIcon />
                <AlertTitle>{m.app_connection_error_title()}</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <WorkspaceContext.Provider
              value={{
                hubs,
                histories,
                allDevices,
                deviceFilter,
                setDeviceFilter,
              }}
            >
              <Outlet />
            </WorkspaceContext.Provider>
          </main>
        </div>
      </div>
    </GamepadDriveProvider>
  )
}

export function MotorsSensorsPage() {
  const { allDevices, histories, deviceFilter, setDeviceFilter } =
    useWorkspace()
  const location = useLocation()
  const handledNavKeyRef = useRef<string | null>(null)

  const targetDeviceId = location.hash.replace(/^#/, "")
  const navigationKey = `${location.state.__TSR_key ?? location.state.key ?? ""}:${targetDeviceId}`
  const targetCategory = findDeviceCategoryByAnchorId(
    allDevices,
    targetDeviceId
  )
  const isTargetVisible =
    (targetCategory === "motor" &&
      (deviceFilter === "all" || deviceFilter === "motors")) ||
    (targetCategory === "sensor" &&
      (deviceFilter === "all" || deviceFilter === "sensors"))

  useEffect(() => {
    if (
      !targetDeviceId ||
      !targetCategory ||
      handledNavKeyRef.current === navigationKey
    ) {
      return
    }
    if (!isTargetVisible) {
      setDeviceFilter("all")
      return
    }

    handledNavKeyRef.current = navigationKey
    const element = document.getElementById(targetDeviceId)
    if (element) {
      const prefersReducedMotion =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      element.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "start",
      })
      element.focus({ preventScroll: true })
    }
  }, [
    navigationKey,
    targetDeviceId,
    targetCategory,
    isTargetVisible,
    setDeviceFilter,
  ])

  const allDeviceCount = allDevices.motors.length + allDevices.totalSensors

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Text variant="title">{m.devices_heading_all()}</Text>
        </div>

        <SegmentedControl
          aria-label={m.devices_filter_aria()}
          className="border border-border/75"
          value={deviceFilter}
          onValueChange={(value) => {
            if (value) {
              setDeviceFilter(value)
            }
          }}
        >
          <SegmentedControlIndicator />
          <SegmentedControlItem value="all">
            {m.devices_filter_all({ count: allDeviceCount })}
          </SegmentedControlItem>
          <SegmentedControlItem value="motors">
            {m.devices_filter_motors({ count: allDevices.motors.length })}
          </SegmentedControlItem>
          <SegmentedControlItem value="sensors">
            {m.devices_filter_sensors({ count: allDevices.totalSensors })}
          </SegmentedControlItem>
        </SegmentedControl>
      </div>

      {deviceFilter === "all" && allDeviceCount > 0 && (
        <DeviceGrid devices={allDevices} histories={histories} />
      )}
      {deviceFilter === "sensors" && (
        <SensorsSection devices={allDevices} histories={histories} />
      )}
      {deviceFilter === "motors" && (
        <MotorsSection devices={allDevices} histories={histories} />
      )}
      {allDeviceCount === 0 && (
        <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {m.devices_empty()}
        </div>
      )}
    </>
  )
}

export function HubsPage() {
  const { hubs } = useWorkspace()
  return (
    <div className="flex flex-col gap-4">
      {hubs.map((entry) => (
        <HubCard key={entry.id} entry={entry} />
      ))}
    </div>
  )
}

export function ConsolePage() {
  const { hubs } = useWorkspace()
  return <HubConsolePanel hubs={hubs} />
}

export function ControlsPage() {
  const { hubs, allDevices } = useWorkspace()
  return <GamepadPanel hubs={hubs} devices={allDevices} />
}
