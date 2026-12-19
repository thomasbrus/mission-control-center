import { useState } from "react"
import {
  HUB_TYPE,
  type Hub,
  type HubSnapshot,
  type HubTypeCode,
} from "@workspace/client"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@workspace/ui/components/alert-dialog"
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
  AlertTriangleIcon,
  BluetoothConnectedIcon,
  PowerIcon,
  ShieldCheckIcon,
  SquareIcon,
  UnplugIcon,
} from "lucide-react"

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
  hub: Hub
  snapshot: HubSnapshot
}

export function HubCard({ hub, snapshot }: HubCardProps) {
  const [shuttingDown, setShuttingDown] = useState(false)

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

  const isDisconnected = snapshot.connectionState === "disconnected"
  const controlsDisabled = isDisconnected || !snapshot.programRunning
  const hashHex = `0x${snapshot.runtimeHash.toString(16).padStart(8, "0")}`

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className={
                  isDisconnected
                    ? "size-2 rounded-full bg-destructive"
                    : "size-2 rounded-full bg-emerald-500"
                }
              />
              <CardTitle>{snapshot.name}</CardTitle>
            </div>
            <CardDescription className="font-mono text-[11px]">
              {HUB_TYPE_LABELS[snapshot.hubType] ?? "Pybricks Hub"} · Proto v
              {snapshot.protocolVersion} · {hashHex}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {snapshot.flashedOnConnect && (
              <Badge variant="secondary">Auto-Flashed</Badge>
            )}
            <Badge variant={isDisconnected ? "destructive" : "outline"}>
              {isDisconnected ? <UnplugIcon /> : <BluetoothConnectedIcon />}
              {isDisconnected ? "Disconnected" : "Connected"}
            </Badge>
            {!isDisconnected && !snapshot.programRunning && (
              <Badge variant="secondary">
                <SquareIcon />
                Program Stopped
              </Badge>
            )}
            {!isDisconnected && snapshot.programRunning && (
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
          </div>
        </div>
      </CardHeader>

      <CardContent>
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

        <div className="grid gap-4 xl:grid-cols-12">
          <div className="flex flex-col gap-3 xl:col-span-7">
            <div className="grid gap-3 sm:grid-cols-2">
              <BatteryPackGauge battery={snapshot.battery} />
              <ImuHorizon imu={snapshot.imu} />
            </div>

            <PortBayStrip snapshot={snapshot} />
          </div>

          <div className="flex flex-col gap-2 border-t border-border pt-4 xl:col-span-5 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-4">
            <span className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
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
        <span className="font-mono text-[11px] text-muted-foreground">
          BLE MTU write: {hub.capabilities.maxWriteSize} B
        </span>

        <AlertDialog>
          <AlertDialogTrigger
            render={
              <Button
                variant="destructive"
                size="sm"
                disabled={shuttingDown || controlsDisabled}
              />
            }
          >
            <PowerIcon data-icon="inline-start" />
            Shutdown Hub
          </AlertDialogTrigger>
          <AlertDialogBackdrop />
          <AlertDialogContent>
            <div className="flex flex-col gap-1.5">
              <AlertDialogTitle>Power off {snapshot.name}?</AlertDialogTitle>
              <AlertDialogDescription>
                This immediately cuts power to the hub and disconnects Web
                Bluetooth. You will need to press the physical hub button to
                turn it back on.
              </AlertDialogDescription>
            </div>
            <div className="flex justify-end gap-2">
              <AlertDialogClose render={<Button variant="outline" size="sm" />}>
                Cancel
              </AlertDialogClose>
              <AlertDialogClose
                value="confirm"
                render={
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => void handleShutdown()}
                  />
                }
              >
                <PowerIcon data-icon="inline-start" />
                Power Off
              </AlertDialogClose>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      </CardFooter>
    </Card>
  )
}
