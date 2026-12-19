import { useState } from "react"
import {
  HubCommandCancelledError,
  type Motor,
  type MotorSnapshot,
  type StopModeName,
} from "@workspace/client"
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
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from "@workspace/ui/components/meter"
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@workspace/ui/components/number-input"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@workspace/ui/components/segmented-control"
import { Separator } from "@workspace/ui/components/separator"
import { Slider } from "@workspace/ui/components/slider"
import { Switch } from "@workspace/ui/components/switch"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import { cn } from "@workspace/ui/lib/utils"
import { PlayIcon, RotateCcwIcon, SquareIcon } from "lucide-react"

import { getDeviceCardClassName } from "../lib/device-anchor"
import { normalizeDisplaySpeed } from "../lib/motor-display"
import type { MotorSample } from "../lib/telemetry-history"
import { HubBadge, type HubBadgeInfo } from "./hub-badge"
import { MotorSchematic } from "./lego-schematics"
import { MotorTelemetryChart } from "./telemetry-chart"

interface MotorCardProps {
  id?: string
  highlighted?: boolean
  motor: Motor
  state: MotorSnapshot
  samples: readonly MotorSample[]
  disabled?: boolean
  hubBadge?: HubBadgeInfo
}

export function MotorCard({
  id,
  highlighted = false,
  motor,
  state,
  samples,
  disabled = false,
  hubBadge,
}: MotorCardProps) {
  const [targetSpeed, setTargetSpeed] = useState(0)
  const [stickySpeed, setStickySpeed] = useState(true)
  const [runAngleSpeed, setRunAngleSpeed] = useState<number | null>(500)
  const [runAngleDeg, setRunAngleDeg] = useState<number | null>(90)
  const [chartMetric, setChartMetric] = useState<"speed" | "load">("speed")
  const [rpcStatus, setRpcStatus] = useState<string | null>(null)

  const maxSpeed = state.limits?.speed ?? 1000
  const maxTorque = state.limits?.torque ?? 350
  const displaySpeed = normalizeDisplaySpeed(state.speed)

  const handleSpeedSlider = (values: number[]) => {
    const speed = values[0] ?? 0
    if (speed === 0) {
      if (targetSpeed !== 0) {
        setTargetSpeed(0)
        void motor.stop("brake").catch(() => {})
      }
      return
    }
    setTargetSpeed(speed)
    motor.run(speed)
  }

  const handleStickyToggle = (checked: boolean) => {
    setStickySpeed(checked)
    if (checked && targetSpeed !== 0) {
      setTargetSpeed(0)
      void motor.stop("brake").catch(() => {})
    }
  }

  const handleStop = async (mode: StopModeName) => {
    setTargetSpeed(0)
    try {
      await motor.stop(mode)
      setRpcStatus(`Stopped (${mode})`)
    } catch (err) {
      setRpcStatus(err instanceof Error ? err.message : String(err))
    }
  }

  const handleRunAngle = async () => {
    const speed = runAngleSpeed ?? 500
    const angle = runAngleDeg ?? 90
    setRpcStatus(`Running ${angle}° @ ${speed}°/s…`)
    try {
      await motor.runAngle(speed, angle, "hold")
      setRpcStatus(`Completed ${angle}° move`)
    } catch (err) {
      if (err instanceof HubCommandCancelledError) {
        setRpcStatus("Move interrupted")
      } else {
        setRpcStatus(err instanceof Error ? err.message : String(err))
      }
    }
  }

  const handleResetAngle = async () => {
    try {
      await motor.resetAngle(0)
      setRpcStatus("Angle reset to 0°")
    } catch (err) {
      setRpcStatus(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <Card
      id={id}
      tabIndex={id ? -1 : undefined}
      data-highlighted={highlighted ? "true" : undefined}
      className={getDeviceCardClassName(highlighted)}
    >
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <CardTitle className="flex items-center gap-2">
              <span className="inline-flex size-6 items-center justify-center rounded-sm border border-border bg-secondary font-mono text-xs font-bold">
                {state.port}
              </span>
              {state.deviceName ?? "Powered Up Motor"}
            </CardTitle>
            <CardDescription className="font-mono text-[11px]">
              {state.limits
                ? `Max ${state.limits.speed}°/s · ${state.limits.acceleration}°/s² · ${state.limits.torque} mNm`
                : "Motor"}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {hubBadge && <HubBadge {...hubBadge} />}
            {disabled ? (
              <Badge variant="outline">Inactive</Badge>
            ) : (
              <>
                {state.busy && <Badge variant="default">Busy</Badge>}
                {state.stalled && <Badge variant="destructive">Stalled</Badge>}
                {!state.busy && !state.stalled && (
                  <Badge variant="secondary">Idle</Badge>
                )}
              </>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <div className="grid gap-3 sm:grid-cols-[7.5rem_1fr]">
          <div className="instrument-screen flex flex-col items-center justify-center gap-2 rounded-md p-2.5">
            <MotorSchematic
              angleDeg={state.angle}
              stalled={state.stalled}
              deviceId={state.deviceId}
              className="size-24"
            />

            <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
              {state.angle}°
            </span>
          </div>

          <div className="flex flex-col justify-between gap-3">
            <div className="instrument-screen grid grid-cols-2 gap-2 rounded-md p-3 font-mono tabular-nums">
              <div className="flex flex-col">
                <span className="text-[10px] text-muted-foreground">SPEED</span>
                <span
                  className={cn(
                    "text-base font-semibold",
                    displaySpeed !== 0 ? "text-primary" : "text-foreground"
                  )}
                >
                  {displaySpeed > 0 ? `+${displaySpeed}` : displaySpeed}°/s
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-muted-foreground">
                  TORQUE
                </span>
                <span className="text-base font-semibold text-foreground">
                  {state.load} mNm
                </span>
              </div>
            </div>

            <Meter
              value={Math.abs(state.load)}
              min={0}
              max={maxTorque}
              getValueLabel={(v) => `${v} of ${maxTorque} millinewton meters`}
            >
              <div className="flex items-center justify-between">
                <MeterLabel>Motor Load</MeterLabel>
                <MeterValue>
                  {Math.round((Math.abs(state.load) / maxTorque) * 100)}%
                </MeterValue>
              </div>
              <MeterTrack>
                <MeterIndicator
                  className={cn(
                    Math.abs(state.load) > maxTorque * 0.75
                      ? "bg-red-500"
                      : "bg-amber-500"
                  )}
                />
              </MeterTrack>
            </Meter>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              Live Telemetry
            </span>
            <SegmentedControl
              aria-label={`Motor ${state.port} chart metric`}
              value={chartMetric}
              onValueChange={(next) => {
                if (next === "speed" || next === "load") {
                  setChartMetric(next)
                }
              }}
            >
              <SegmentedControlIndicator />
              <SegmentedControlItem value="speed">Speed</SegmentedControlItem>
              <SegmentedControlItem value="load">Load</SegmentedControlItem>
            </SegmentedControl>
          </div>

          <MotorTelemetryChart
            samples={samples}
            metric={chartMetric}
            maxSpeed={maxSpeed}
            maxTorque={maxTorque}
            port={state.port}
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <span className="font-medium text-foreground">Speed</span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {targetSpeed > 0 ? `+${targetSpeed}` : targetSpeed}°/s
              </span>
            </div>
            <label className="flex cursor-pointer items-center gap-1.5 select-none">
              <span>Spring back</span>
              <Switch
                size="sm"
                checked={stickySpeed}
                disabled={disabled}
                onCheckedChange={handleStickyToggle}
                aria-label={`Motor ${state.port} spring back to zero`}
              />
            </label>
          </div>

          <div className="flex flex-col gap-1">
            <Slider
              variant="fader"
              min={-maxSpeed}
              max={maxSpeed}
              step={25}
              value={[targetSpeed]}
              disabled={disabled}
              onValueChange={handleSpeedSlider}
              sticky={stickySpeed}
              stickyValue={0}
              origin={0}
              thumbLabel={`Motor ${state.port} speed`}
            />
            <div className="flex items-center justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
              <span>-{maxSpeed}</span>
              <span>-{Math.round(maxSpeed / 2)}</span>
              <span className="font-semibold text-foreground">0</span>
              <span>+{Math.round(maxSpeed / 2)}</span>
              <span>+{maxSpeed}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <Button
              variant="outline"
              size="xs"
              disabled={disabled}
              onClick={() => void handleStop("coast")}
            >
              <SquareIcon data-icon="inline-start" />
              Coast
            </Button>
            <Button
              variant="secondary"
              size="xs"
              disabled={disabled}
              onClick={() => void handleStop("brake")}
            >
              <SquareIcon data-icon="inline-start" />
              Brake
            </Button>
            <Button
              variant="outline"
              size="xs"
              disabled={disabled}
              onClick={() => void handleStop("hold")}
            >
              <SquareIcon data-icon="inline-start" />
              Hold
            </Button>
            <Button
              variant="ghost"
              size="xs"
              disabled={disabled}
              onClick={() => void handleResetAngle()}
            >
              <RotateCcwIcon data-icon="inline-start" />
              Zero Angle
            </Button>
          </div>
        </div>

        <Separator />

        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
            Run Angle
          </span>
          <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] text-muted-foreground">
                Speed (°/s)
              </span>
              <NumberInput
                value={runAngleSpeed}
                onValueChange={setRunAngleSpeed}
                min={50}
                max={maxSpeed}
                step={50}
                disabled={disabled}
              >
                <NumberInputGroup>
                  <Tooltip>
                    <TooltipTrigger
                      render={<NumberInputDecrement />}
                      aria-label={`Decrease motor ${state.port} runAngle speed`}
                    />
                    <TooltipContent>Decrease speed</TooltipContent>
                  </Tooltip>
                  <NumberInputControl
                    aria-label={`Motor ${state.port} runAngle speed`}
                  />
                  <Tooltip>
                    <TooltipTrigger
                      render={<NumberInputIncrement />}
                      aria-label={`Increase motor ${state.port} runAngle speed`}
                    />
                    <TooltipContent>Increase speed</TooltipContent>
                  </Tooltip>
                </NumberInputGroup>
              </NumberInput>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-[11px] text-muted-foreground">
                Angle (°)
              </span>
              <NumberInput
                value={runAngleDeg}
                onValueChange={setRunAngleDeg}
                min={-3600}
                max={3600}
                step={15}
                disabled={disabled}
              >
                <NumberInputGroup>
                  <Tooltip>
                    <TooltipTrigger
                      render={<NumberInputDecrement />}
                      aria-label={`Decrease motor ${state.port} runAngle degrees`}
                    />
                    <TooltipContent>Decrease angle</TooltipContent>
                  </Tooltip>
                  <NumberInputControl
                    aria-label={`Motor ${state.port} runAngle degrees`}
                  />
                  <Tooltip>
                    <TooltipTrigger
                      render={<NumberInputIncrement />}
                      aria-label={`Increase motor ${state.port} runAngle degrees`}
                    />
                    <TooltipContent>Increase angle</TooltipContent>
                  </Tooltip>
                </NumberInputGroup>
              </NumberInput>
            </div>

            <Button
              size="default"
              disabled={disabled}
              onClick={() => void handleRunAngle()}
            >
              <PlayIcon data-icon="inline-start" />
              Run
            </Button>
          </div>
          {rpcStatus && (
            <span className="font-mono text-[11px] text-muted-foreground">
              {rpcStatus}
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
