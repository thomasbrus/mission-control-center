import { useState } from "react"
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
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible"
import { Input } from "@workspace/ui/components/input"
import { cn } from "@workspace/ui/lib/utils"
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  BatteryIcon,
  BluetoothConnectedIcon,
  CheckIcon,
  ChevronDownIcon,
  PencilIcon,
  PlayIcon,
  PowerIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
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

  const startEditing = () => {
    setDraftName(entry.alias ?? snapshot.name)
    setEditingName(true)
  }

  const saveName = () => {
    renameHub(entry.id, draftName)
    setEditingName(false)
  }

  const cancelEditing = () => {
    setEditingName(false)
  }

  const isDisconnected = snapshot.connectionState === "disconnected"
  const isProgramRunning = !isDisconnected && snapshot.programRunning
  const controlsDisabled = isDisconnected || !snapshot.programRunning
  const hashHex = `0x${snapshot.runtimeHash.toString(16).padStart(8, "0")}`

  const headerContent = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2">
        {collapsible && (
          <CollapsibleTrigger
            aria-label={`Toggle ${entry.displayName} details`}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-secondary/50 text-foreground outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronDownIcon
              className={cn(
                "size-4 transition-transform duration-150",
                !open && "-rotate-90"
              )}
            />
          </CollapsibleTrigger>
        )}

        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0 rounded-full"
              style={{
                backgroundColor: isDisconnected ? "var(--destructive)" : entry.color,
              }}
            />

            {editingName ? (
              <form
                className="flex items-center gap-1"
                onSubmit={(e) => {
                  e.preventDefault()
                  saveName()
                }}
              >
                <Input
                  aria-label="Hub display name"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      cancelEditing()
                    }
                  }}
                  placeholder={snapshot.name}
                  className="h-7 w-44 text-sm"
                  autoFocus
                />
                <Button
                  type="submit"
                  size="icon-xs"
                  variant="secondary"
                  aria-label="Save hub name"
                >
                  <CheckIcon />
                </Button>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Cancel rename"
                  onClick={cancelEditing}
                >
                  <XIcon />
                </Button>
              </form>
            ) : (
              <>
                <CardTitle className="truncate">{entry.displayName}</CardTitle>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label={`Rename ${entry.displayName}`}
                  onClick={startEditing}
                >
                  <PencilIcon className="size-3.5" />
                </Button>
              </>
            )}

            {entry.isSimulated && <Badge variant="secondary">Demo</Badge>}
          </div>

          <CardDescription className="font-mono text-xs text-foreground/80">
            {HUB_TYPE_LABELS[snapshot.hubType] ?? "Pybricks Hub"}
            {entry.alias ? ` · ${snapshot.name}` : ""}
            {collapsible && !open
              ? ` · ${snapshot.battery.percentage}% battery`
              : ` · Proto v${snapshot.protocolVersion} · ${hashHex}`}
          </CardDescription>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {collapsible && !open && !isDisconnected && (
          <Badge variant="outline" className="gap-1 font-mono">
            <BatteryIcon className="size-3.5" />
            {snapshot.battery.percentage}%
          </Badge>
        )}
        {snapshot.flashedOnConnect && (
          <Badge variant="secondary">Auto-Flashed</Badge>
        )}
        <Badge variant={isDisconnected ? "destructive" : "outline"}>
          {isDisconnected ? <UnplugIcon /> : <BluetoothConnectedIcon />}
          {isDisconnected ? "Disconnected" : "Connected"}
        </Badge>
        {!isDisconnected && !isProgramRunning && (
          <Badge variant="secondary">
            <SquareIcon />
            Program Stopped
          </Badge>
        )}
        {!isDisconnected && isProgramRunning && (
          <Badge
            variant={snapshot.watchdogTripped ? "destructive" : "outline"}
          >
            {snapshot.watchdogTripped ? (
              <AlertTriangleIcon />
            ) : (
              <ShieldCheckIcon />
            )}
            {snapshot.watchdogTripped ? "Auto-Stopped" : "Program Running"}
          </Badge>
        )}

        {!isDisconnected ? (
          <>
            {isProgramRunning ? (
              <Button
                variant="secondary"
                size="xs"
                disabled={entry.programBusy}
                onClick={() => void stopHubProgram(entry.id)}
              >
                <SquareIcon data-icon="inline-start" />
                Stop
              </Button>
            ) : (
              <Button
                size="xs"
                disabled={entry.programBusy}
                onClick={() => void startHubProgram(entry.id)}
              >
                <PlayIcon data-icon="inline-start" />
                Start
              </Button>
            )}
            <Button
              variant="outline"
              size="xs"
              disabled={entry.programBusy}
              onClick={() => void disconnectHub(entry.id)}
            >
              <UnplugIcon data-icon="inline-start" />
              Disconnect
            </Button>
          </>
        ) : (
          <>
            <Button
              size="xs"
              onClick={() => void reconnectHub(entry.id)}
            >
              <RefreshCwIcon data-icon="inline-start" />
              Reconnect
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={() => dismissHub(entry.id)}
            >
              <XIcon data-icon="inline-start" />
              Dismiss
            </Button>
          </>
        )}
      </div>
    </div>
  )

  const bodyContent = (
    <>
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
            <div className="flex flex-1 flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col gap-0.5">
                <AlertTitle>Program stopped</AlertTitle>
                <AlertDescription>
                  The hub is still connected over Bluetooth, but the control
                  runtime is stopped. Start the program to resume commands.
                </AlertDescription>
              </div>
              <Button
                size="xs"
                disabled={entry.programBusy}
                onClick={() => void startHubProgram(entry.id)}
              >
                <PlayIcon data-icon="inline-start" />
                Start Program
              </Button>
            </div>
          </Alert>
        )}

        {snapshot.watchdogTripped && (
          <Alert variant="destructive">
            <AlertTriangleIcon />
            <div className="flex flex-col gap-0.5">
              <AlertTitle>Motors auto-stopped</AlertTitle>
              <AlertDescription>
                The hub stopped all motors because the connection paused. Send
                any command to resume.
              </AlertDescription>
            </div>
          </Alert>
        )}

        <div
          className={
            compactLayout
              ? "flex flex-col gap-4"
              : "grid gap-4 xl:grid-cols-12"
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
              <BatteryPackGauge battery={snapshot.battery} />
              <ImuHorizon imu={snapshot.imu} />
            </div>

            <PortBayStrip snapshot={snapshot} />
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

      <CardFooter className="justify-between border-t border-border pt-3">
        <span className="font-mono text-xs text-foreground">
          BLE MTU write: {hub.capabilities.maxWriteSize} B
        </span>

        <Button
          variant="destructive"
          size="sm"
          disabled={shuttingDown || controlsDisabled}
          onClick={() => void handleShutdown()}
        >
          <PowerIcon data-icon="inline-start" />
          Shutdown Hub
        </Button>
      </CardFooter>
    </>
  )

  if (collapsible) {
    return (
      <Card
        className="overflow-hidden"
        style={{ borderLeftWidth: 3, borderLeftColor: entry.color }}
      >
        <Collapsible open={open} onOpenChange={setOpen}>
          <CardHeader>{headerContent}</CardHeader>
          <CollapsiblePanel>{bodyContent}</CollapsiblePanel>
        </Collapsible>
      </Card>
    )
  }

  return (
    <Card
      className="overflow-hidden"
      style={{ borderLeftWidth: 3, borderLeftColor: entry.color }}
    >
      <CardHeader>{headerContent}</CardHeader>
      {bodyContent}
    </Card>
  )
}
