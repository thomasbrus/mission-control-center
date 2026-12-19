import { useState } from "react"
import {
  HUB_TYPE,
  type Hub,
  type HubSnapshot,
  type HubTypeCode,
} from "@workspace/client"
import { Alert, AlertDescription, AlertTitle } from "@workspace/ui/components/alert"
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
import { Progress } from "@workspace/ui/components/progress"
import { Separator } from "@workspace/ui/components/separator"
import { Slider } from "@workspace/ui/components/slider"
import {
  AlertTriangleIcon,
  BatteryChargingIcon,
  CompassIcon,
  LightbulbIcon,
  LightbulbOffIcon,
  PowerIcon,
  ShieldCheckIcon,
} from "lucide-react"

const HUB_TYPE_LABELS: Record<HubTypeCode, string> = {
  [HUB_TYPE.UNKNOWN]: "Unknown Hub",
  [HUB_TYPE.CITY_HUB]: "City Hub",
  [HUB_TYPE.TECHNIC_HUB]: "Technic Hub",
  [HUB_TYPE.MOVE_HUB]: "Move Hub",
  [HUB_TYPE.PRIME_HUB]: "SPIKE Prime Hub",
  [HUB_TYPE.INVENTOR_HUB]: "Robot Inventor Hub",
  [HUB_TYPE.ESSENTIAL_HUB]: "Essential Hub",
}

const LIGHT_PRESETS = [
  { label: "Cyan", h: 195, s: 100, v: 100 },
  { label: "Green", h: 120, s: 100, v: 100 },
  { label: "Amber", h: 38, s: 100, v: 100 },
  { label: "Red", h: 0, s: 100, v: 100 },
  { label: "Magenta", h: 300, s: 100, v: 100 },
  { label: "White", h: 0, s: 0, v: 100 },
] as const

interface HubCardProps {
  hub: Hub
  snapshot: HubSnapshot
}

export function HubCard({ hub, snapshot }: HubCardProps) {
  const [hue, setHue] = useState(snapshot.light.h)
  const [brightness, setBrightness] = useState(snapshot.light.v)
  const [shuttingDown, setShuttingDown] = useState(false)

  const handleHueChange = (values: number[]) => {
    const nextHue = values[0] ?? 0
    setHue(nextHue)
    hub.light.on({ h: nextHue, s: 100, v: brightness })
  }

  const handleBrightnessChange = (values: number[]) => {
    const nextV = values[0] ?? 100
    setBrightness(nextV)
    hub.light.on({ h: hue, s: 100, v: nextV })
  }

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

  const hashHex = `0x${snapshot.runtimeHash.toString(16).padStart(8, "0")}`

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <CardTitle>{snapshot.name}</CardTitle>
            <CardDescription>
              {HUB_TYPE_LABELS[snapshot.hubType] ?? "Pybricks Hub"} · Protocol v
              {snapshot.protocolVersion} · Runtime {hashHex}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {snapshot.flashedOnConnect && (
              <Badge variant="secondary">Auto-Flashed</Badge>
            )}
            <Badge
              variant={snapshot.watchdogTripped ? "destructive" : "outline"}
            >
              {snapshot.watchdogTripped ? (
                <AlertTriangleIcon />
              ) : (
                <ShieldCheckIcon />
              )}
              {snapshot.watchdogTripped ? "Watchdog Tripped" : "Watchdog OK"}
            </Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        {snapshot.watchdogTripped && (
          <Alert variant="destructive">
            <AlertTriangleIcon />
            <div className="flex flex-col gap-0.5">
              <AlertTitle>Dead-man&apos;s switch tripped</AlertTitle>
              <AlertDescription>
                Hub braked all motors after host heartbeat timeout. Send any
                command to resume.
              </AlertDescription>
            </div>
          </Alert>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2 rounded-xl border border-border p-3.5">
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <BatteryChargingIcon className="size-3.5" />
                Battery
              </span>
              <span className="font-mono text-foreground">
                {snapshot.battery.percentage}% ({snapshot.battery.voltageMv} mV)
              </span>
            </div>
            <Progress value={snapshot.battery.percentage} />
          </div>

          <div className="flex flex-col gap-2 rounded-xl border border-border p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <CompassIcon className="size-3.5" />
              IMU Orientation
            </div>
            <div className="grid grid-cols-3 gap-2 font-mono text-xs">
              <div className="flex flex-col">
                <span className="text-muted-foreground">Pitch</span>
                <span className="text-sm font-semibold text-foreground">
                  {snapshot.imu.pitch}°
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-muted-foreground">Roll</span>
                <span className="text-sm font-semibold text-foreground">
                  {snapshot.imu.roll}°
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-muted-foreground">Heading</span>
                <span className="text-sm font-semibold text-foreground">
                  {snapshot.imu.heading}°
                </span>
              </div>
            </div>
          </div>
        </div>

        <Separator />

        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-sm font-medium">
              <LightbulbIcon className="size-4" />
              Status Light
            </span>
            <Button
              variant="outline"
              size="xs"
              onClick={() => hub.light.off()}
            >
              <LightbulbOffIcon data-icon="inline-start" />
              Off
            </Button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {LIGHT_PRESETS.map((preset) => (
              <Button
                key={preset.label}
                variant="secondary"
                size="xs"
                onClick={() => {
                  setHue(preset.h)
                  setBrightness(preset.v)
                  void hub.light.on(
                    { h: preset.h, s: preset.s, v: preset.v },
                    { delivery: "queued" }
                  )
                }}
              >
                {preset.label}
              </Button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Hue</span>
                <span className="font-mono">{hue}°</span>
              </div>
              <Slider
                min={0}
                max={360}
                step={5}
                value={[hue]}
                onValueChange={handleHueChange}
                thumbLabel="Light hue"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Brightness</span>
                <span className="font-mono">{brightness}%</span>
              </div>
              <Slider
                min={0}
                max={100}
                step={5}
                value={[brightness]}
                onValueChange={handleBrightnessChange}
                thumbLabel="Light brightness"
              />
            </div>
          </div>
        </div>
      </CardContent>

      <CardFooter className="justify-between border-t border-border pt-3">
        <span className="text-xs text-muted-foreground">
          Max BLE write: {hub.capabilities.maxWriteSize} B
        </span>
        <Button
          variant="destructive"
          size="sm"
          disabled={shuttingDown}
          onClick={handleShutdown}
        >
          <PowerIcon data-icon="inline-start" />
          Shutdown Hub
        </Button>
      </CardFooter>
    </Card>
  )
}
