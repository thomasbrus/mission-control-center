import { useId, useState } from "react"
import { HUB_TYPE, type HubTypeCode } from "@workspace/client"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible"
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@workspace/ui/components/drawer"
import { Input } from "@workspace/ui/components/input"
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@workspace/ui/components/menu"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import { cn } from "@workspace/ui/lib/utils"
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  BatteryIcon,
  BluetoothConnectedIcon,
  ChevronDownIcon,
  EllipsisVerticalIcon,
  PencilIcon,
  PlayIcon,
  PowerIcon,
  RefreshCwIcon,
  SquareIcon,
  UnplugIcon,
  XIcon,
} from "lucide-react"

import {
  disconnectHub,
  dismissHub,
  reconnectHub,
  renameHub,
  startHubProgram,
  stopHubProgram,
  type HubEntry,
} from "../lib/hub-registry"
import { m } from "../paraglide/messages"
import { BatteryPackGauge } from "./battery-pack-gauge"
import { ImuHorizon } from "./imu-horizon"
import { HubPorts } from "./hub-ports"
import { StatusLight } from "./status-light"

function getHubTypeLabel(hubType: HubTypeCode): string {
  switch (hubType) {
    case HUB_TYPE.UNKNOWN:
      return m.hub_type_unknown()
    case HUB_TYPE.CITY_HUB:
      return m.hub_type_city()
    case HUB_TYPE.TECHNIC_HUB:
      return m.hub_type_technic()
    case HUB_TYPE.MOVE_HUB:
      return m.hub_type_move()
    case HUB_TYPE.PRIME_HUB:
      return m.hub_type_prime()
    case HUB_TYPE.INVENTOR_HUB:
      return m.hub_type_inventor()
    case HUB_TYPE.ESSENTIAL_HUB:
      return m.hub_type_essential()
    default:
      return m.hub_type_fallback()
  }
}

interface HubCardProps {
  entry: HubEntry
  collapsible?: boolean
  defaultOpen?: boolean
  compactLayout?: boolean
}

export function HubCard({
  entry,
  collapsible = false,
  defaultOpen = true,
  compactLayout = false,
}: HubCardProps) {
  const { hub, snapshot } = entry
  const [shuttingDown, setShuttingDown] = useState(false)
  const [open, setOpen] = useState(defaultOpen)
  const [editingName, setEditingName] = useState(false)
  const [draftName, setDraftName] = useState(entry.displayName)
  const nameInputId = useId()

  const handleShutdown = async () => {
    setShuttingDown(true)
    try {
      await hub.shutdown()
    } catch {
      // Hub disconnects during shutdown
    } finally {
      setShuttingDown(false)
    }
  }

  const openRenameDrawer = () => {
    setDraftName(entry.alias ?? snapshot.name)
    setEditingName(true)
  }

  const saveName = () => {
    renameHub(entry.id, draftName)
    setEditingName(false)
  }

  const isDisconnected = snapshot.connectionState === "disconnected"
  const isProgramRunning = !isDisconnected && snapshot.programRunning
  const controlsDisabled = isDisconnected || !snapshot.programRunning

  const handleMenuAction = (value: string) => {
    if (value === "rename") {
      openRenameDrawer()
    } else if (value === "disconnect") {
      void disconnectHub(entry.id)
    } else if (value === "shutdown") {
      void handleShutdown()
    } else if (value === "dismiss") {
      dismissHub(entry.id)
    }
  }

  const statusBadge = isDisconnected ? (
    <Badge variant="destructive">
      <UnplugIcon />
      {m.common_disconnected()}
    </Badge>
  ) : snapshot.watchdogTripped ? (
    <Badge variant="destructive">
      <AlertTriangleIcon />
      {m.hub_status_auto_stopped()}
    </Badge>
  ) : !isProgramRunning ? (
    <Badge variant="secondary">
      <SquareIcon />
      {m.hub_status_stopped()}
    </Badge>
  ) : (
    <Badge variant="outline">
      <BluetoothConnectedIcon />
      {m.common_connected()}
    </Badge>
  )

  const headerContent = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        {collapsible && (
          <Tooltip>
            <TooltipTrigger
              render={
                <CollapsibleTrigger className="inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-secondary/50 text-foreground outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring" />
              }
              aria-label={m.hub_toggle_details_aria({
                name: entry.displayName,
              })}
            >
              <ChevronDownIcon
                className={cn(
                  "size-4 transition-transform duration-150",
                  !open && "-rotate-90"
                )}
              />
            </TooltipTrigger>
            <TooltipContent>
              {open ? m.hub_collapse_tooltip() : m.hub_expand_tooltip()}
            </TooltipContent>
          </Tooltip>
        )}

        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0 rounded-full"
              style={{
                backgroundColor: isDisconnected
                  ? "var(--destructive)"
                  : entry.color,
              }}
            />

            <CardTitle className="truncate">{entry.displayName}</CardTitle>
            {statusBadge}
            {entry.isSimulated && (
              <Badge variant="secondary">{m.common_demo()}</Badge>
            )}
            {collapsible && !open && !isDisconnected && (
              <Badge variant="outline" className="gap-1 font-mono">
                <BatteryIcon className="size-3.5" />
                {snapshot.battery.percentage}%
              </Badge>
            )}
          </div>

          <CardDescription>
            {getHubTypeLabel(snapshot.hubType)}
            {entry.alias ? ` · ${snapshot.name}` : ""}
          </CardDescription>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {!isDisconnected ? (
          isProgramRunning ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={entry.programBusy}
              onClick={() => void stopHubProgram(entry.id)}
            >
              <SquareIcon data-icon="inline-start" />
              {m.common_stop()}
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={entry.programBusy}
              onClick={() => void startHubProgram(entry.id)}
            >
              <PlayIcon data-icon="inline-start" />
              {m.common_start()}
            </Button>
          )
        ) : (
          <Button size="sm" onClick={() => void reconnectHub(entry.id)}>
            <RefreshCwIcon data-icon="inline-start" />
            {m.hub_reconnect()}
          </Button>
        )}

        <Menu onAction={handleMenuAction}>
          <Tooltip>
            <TooltipTrigger
              render={
                <MenuTrigger
                  render={
                    <Button type="button" variant="outline" size="icon-sm" />
                  }
                />
              }
              aria-label={m.hub_more_actions_aria({ name: entry.displayName })}
            >
              <EllipsisVerticalIcon />
            </TooltipTrigger>
            <TooltipContent>{m.common_more()}</TooltipContent>
          </Tooltip>
          <MenuContent side="bottom" align="end">
            <MenuItem value="rename">
              <PencilIcon />
              {m.common_rename()}
            </MenuItem>
            {!isDisconnected ? (
              <>
                <MenuItem value="disconnect" disabled={entry.programBusy}>
                  <UnplugIcon />
                  {m.common_disconnect()}
                </MenuItem>
                <MenuSeparator />
                <MenuItem
                  value="shutdown"
                  disabled={shuttingDown || controlsDisabled}
                  className="text-destructive"
                >
                  <PowerIcon />
                  {m.hub_shut_down()}
                </MenuItem>
              </>
            ) : (
              <>
                <MenuSeparator />
                <MenuItem value="dismiss">
                  <XIcon />
                  {m.hub_dismiss()}
                </MenuItem>
              </>
            )}
          </MenuContent>
        </Menu>
      </div>
    </div>
  )

  const renameDrawer = (
    <Drawer
      side="right"
      open={editingName}
      onOpenChange={(next) => {
        if (next) setDraftName(entry.alias ?? snapshot.name)
        setEditingName(next)
      }}
    >
      <DrawerBackdrop />
      <DrawerContent className="gap-5 p-5">
        <div className="flex flex-col gap-1">
          <DrawerTitle>{m.hub_rename_drawer_title()}</DrawerTitle>
          <DrawerDescription>
            {m.hub_rename_drawer_description({ name: snapshot.name })}
          </DrawerDescription>
        </div>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            saveName()
          }}
        >
          <div className="flex flex-col gap-2">
            <label htmlFor={nameInputId} className="text-sm font-medium">
              {m.hub_display_name_label()}
            </label>
            <Input
              id={nameInputId}
              value={draftName}
              onChange={(event) => setDraftName(event.target.value)}
              placeholder={snapshot.name}
            />
          </div>
          <div className="flex gap-3">
            <DrawerClose
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="flex-1"
                />
              }
            >
              {m.common_cancel()}
            </DrawerClose>
            <Button type="submit" size="lg" className="flex-1">
              {m.hub_save_name_button()}
            </Button>
          </div>
        </form>
      </DrawerContent>
    </Drawer>
  )

  const bodyContent = (
    <CardContent className="flex flex-col gap-3">
      {entry.error && (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertTitle>{m.hub_error_title()}</AlertTitle>
          <AlertDescription>{entry.error}</AlertDescription>
        </Alert>
      )}

      {isDisconnected && (
        <Alert variant="destructive">
          <UnplugIcon />
          <AlertTitle>{m.hub_connection_lost_title()}</AlertTitle>
          <AlertDescription>
            {m.hub_connection_lost_description()}
          </AlertDescription>
        </Alert>
      )}

      {!isDisconnected && !isProgramRunning && (
        <Alert>
          <SquareIcon />
          <AlertTitle>{m.hub_program_stopped_title()}</AlertTitle>
          <AlertDescription>
            {m.hub_program_stopped_description()}
          </AlertDescription>
        </Alert>
      )}

      {snapshot.watchdogTripped && (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>{m.hub_watchdog_title()}</AlertTitle>
          <AlertDescription>{m.hub_watchdog_description()}</AlertDescription>
        </Alert>
      )}

      <div
        className={
          compactLayout ? "flex flex-col gap-4" : "grid gap-4 xl:grid-cols-12"
        }
      >
        <div
          className={
            compactLayout
              ? "flex flex-col gap-4"
              : "flex flex-col gap-4 xl:col-span-7"
          }
        >
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium tracking-wider text-foreground uppercase">
              {m.hub_section_telemetry()}
            </span>
            <div className="grid gap-3 sm:grid-cols-2">
              <BatteryPackGauge
                battery={snapshot.battery}
                hubType={snapshot.hubType}
              />
              <ImuHorizon imu={snapshot.imu} />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium tracking-wider text-foreground uppercase">
              {m.hub_section_status_light()}
            </span>
            <StatusLight
              hub={hub}
              light={snapshot.light}
              disabled={controlsDisabled}
            />
          </div>
        </div>

        <div
          className={
            compactLayout
              ? "flex flex-col gap-2"
              : "flex flex-col gap-2 xl:col-span-5"
          }
        >
          <HubPorts hubId={entry.id} snapshot={snapshot} />
        </div>
      </div>
    </CardContent>
  )

  if (collapsible) {
    return (
      <>
        <Card className="overflow-hidden">
          <Collapsible open={open} onOpenChange={setOpen}>
            <CardHeader>{headerContent}</CardHeader>
            <CollapsiblePanel>{bodyContent}</CollapsiblePanel>
          </Collapsible>
        </Card>
        {renameDrawer}
      </>
    )
  }

  return (
    <>
      <Card className="overflow-hidden">
        <CardHeader>{headerContent}</CardHeader>
        {bodyContent}
      </Card>
      {renameDrawer}
    </>
  )
}
