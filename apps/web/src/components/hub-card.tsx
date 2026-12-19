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
import { BatteryPackGauge } from "./battery-pack-gauge"
import { ImuHorizon } from "./imu-horizon"
import { PortBayStrip } from "./port-bay-strip"
import { StatusLightBulb } from "./status-light-bulb"

const HUB_TYPE_LABELS: Record<HubTypeCode, string> = {
  [HUB_TYPE.UNKNOWN]: "Unknown Hub",
  [HUB_TYPE.CITY_HUB]: "City Hub",
  [HUB_TYPE.TECHNIC_HUB]: "Technic Hub",
  [HUB_TYPE.MOVE_HUB]: "Move Hub",
  [HUB_TYPE.PRIME_HUB]: "SPIKE Prime Hub",
  [HUB_TYPE.INVENTOR_HUB]: "Robot Inventor Hub",
  [HUB_TYPE.ESSENTIAL_HUB]: "Essential Hub",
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
      Disconnected
    </Badge>
  ) : snapshot.watchdogTripped ? (
    <Badge variant="destructive">
      <AlertTriangleIcon />
      Auto-stopped
    </Badge>
  ) : !isProgramRunning ? (
    <Badge variant="secondary">
      <SquareIcon />
      Stopped
    </Badge>
  ) : (
    <Badge variant="outline">
      <BluetoothConnectedIcon />
      Connected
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
              aria-label={`Toggle ${entry.displayName} details`}
            >
              <ChevronDownIcon
                className={cn(
                  "size-4 transition-transform duration-150",
                  !open && "-rotate-90"
                )}
              />
            </TooltipTrigger>
            <TooltipContent>{open ? "Collapse" : "Expand"}</TooltipContent>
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
            {entry.isSimulated && <Badge variant="secondary">Demo</Badge>}
            {collapsible && !open && !isDisconnected && (
              <Badge variant="outline" className="gap-1 font-mono">
                <BatteryIcon className="size-3.5" />
                {snapshot.battery.percentage}%
              </Badge>
            )}
          </div>

          <CardDescription>
            {HUB_TYPE_LABELS[snapshot.hubType] ?? "Pybricks Hub"}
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
              Stop
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={entry.programBusy}
              onClick={() => void startHubProgram(entry.id)}
            >
              <PlayIcon data-icon="inline-start" />
              Start
            </Button>
          )
        ) : (
          <Button size="sm" onClick={() => void reconnectHub(entry.id)}>
            <RefreshCwIcon data-icon="inline-start" />
            Reconnect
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
              aria-label={`More actions for ${entry.displayName}`}
            >
              <EllipsisVerticalIcon />
            </TooltipTrigger>
            <TooltipContent>More</TooltipContent>
          </Tooltip>
          <MenuContent side="bottom" align="end">
            <MenuItem value="rename">
              <PencilIcon />
              Rename
            </MenuItem>
            {!isDisconnected ? (
              <>
                <MenuItem value="disconnect" disabled={entry.programBusy}>
                  <UnplugIcon />
                  Disconnect
                </MenuItem>
                <MenuSeparator />
                <MenuItem
                  value="shutdown"
                  disabled={shuttingDown || controlsDisabled}
                  className="text-destructive"
                >
                  <PowerIcon />
                  Shut down
                </MenuItem>
              </>
            ) : (
              <>
                <MenuSeparator />
                <MenuItem value="dismiss">
                  <XIcon />
                  Dismiss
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
          <DrawerTitle>Rename hub</DrawerTitle>
          <DrawerDescription>
            Choose a display name for {snapshot.name}. Leave it blank to use the
            hub name.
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
              Display name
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
              Cancel
            </DrawerClose>
            <Button type="submit" size="lg" className="flex-1">
              Save name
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
          <div className="flex flex-col gap-0.5">
            <AlertTitle>Hub error</AlertTitle>
            <AlertDescription>{entry.error}</AlertDescription>
          </div>
        </Alert>
      )}

      {isDisconnected && (
        <Alert variant="destructive">
          <UnplugIcon />
          <div className="flex flex-col gap-0.5">
            <AlertTitle>Connection lost</AlertTitle>
            <AlertDescription>
              This hub disconnected over Bluetooth. Other connected hubs
              continue running normally.
            </AlertDescription>
          </div>
        </Alert>
      )}

      {!isDisconnected && !isProgramRunning && (
        <Alert>
          <SquareIcon />
          <div className="flex flex-col gap-0.5">
            <AlertTitle>Program stopped</AlertTitle>
            <AlertDescription>
              The hub is still connected over Bluetooth, but the program is
              stopped. Start it to resume controls.
            </AlertDescription>
          </div>
        </Alert>
      )}

      {snapshot.watchdogTripped && (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <div className="flex flex-col gap-0.5">
            <AlertTitle>Motors auto-stopped</AlertTitle>
            <AlertDescription>
              The hub stopped all motors because the connection paused. Send any
              command to resume.
            </AlertDescription>
          </div>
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
              ? "flex flex-col gap-3"
              : "flex flex-col gap-3 xl:col-span-7"
          }
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <BatteryPackGauge
              battery={snapshot.battery}
              hubType={snapshot.hubType}
            />
            <ImuHorizon imu={snapshot.imu} />
          </div>

          <PortBayStrip hubId={entry.id} snapshot={snapshot} />
        </div>

        <div
          className={
            compactLayout
              ? "flex flex-col gap-2 border-t border-border pt-4"
              : "flex flex-col gap-2 border-t border-border pt-4 xl:col-span-5 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-4"
          }
        >
          <span className="text-xs font-medium tracking-wider text-foreground uppercase">
            Status Light
          </span>
          <StatusLightBulb
            hub={hub}
            light={snapshot.light}
            disabled={controlsDisabled}
          />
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
