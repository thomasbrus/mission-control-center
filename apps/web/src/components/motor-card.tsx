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

import { resolveMotorSpeedDegPerSec } from "../lib/gamepad/engine"
import { formatDisplaySpeed, normalizeDisplaySpeed } from "../lib/motor-display"
import type { MotorSample } from "../lib/telemetry-history"
import { m } from "../paraglide/messages"
import { HubBadge, type HubBadgeInfo } from "./hub-badge"
import { MotorSchematic } from "./lego-schematics"
import { MotorTelemetryChart, type MotorChartMetric } from "./telemetry-chart"

interface MotorCardProps {
  id?: string
  motor: Motor
  state: MotorSnapshot
  samples: readonly MotorSample[]
  disabled?: boolean
  hubBadge?: HubBadgeInfo
}

export function MotorCard({
  id,
  motor,
  state,
  samples,
  disabled = false,
  hubBadge,
}: MotorCardProps) {
  const [targetSpeed, setTargetSpeed] = useState(0)
  const [stickySpeed, setStickySpeed] = useState(true)
  const [runAngleSpeed, setRunAngleSpeed] = useState<number | null>(50)
  const [runAngleDeg, setRunAngleDeg] = useState<number | null>(90)
  const [chartMetric, setChartMetric] = useState<MotorChartMetric>("speed")
  const [rpcStatus, setRpcStatus] = useState<string | null>(null)

  const maxSpeed = state.limits?.speed ?? 1000
  const maxTorque = state.limits?.torque ?? 350
  const displaySpeed = normalizeDisplaySpeed(state.speed)
  const loadPct = Math.round((Math.abs(state.load) / maxTorque) * 100)
  const toDegPerSec = (percent: number) =>
    resolveMotorSpeedDegPerSec(percent, state.limits?.speed)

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
    motor.run(toDegPerSec(speed))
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
      setRpcStatus(m.motor_rpc_stopped({ mode }))
    } catch (err) {
      setRpcStatus(err instanceof Error ? err.message : String(err))
    }
  }

  const handleRunAngle = async () => {
    const speed = toDegPerSec(runAngleSpeed ?? 50)
    const angle = runAngleDeg ?? 90
    setRpcStatus(m.motor_rpc_running_angle({ angle, speed }))
    try {
      await motor.runAngle(speed, angle, "hold")
      setRpcStatus(m.motor_rpc_completed_angle({ angle }))
    } catch (err) {
      if (err instanceof HubCommandCancelledError) {
        setRpcStatus(m.motor_rpc_interrupted())
      } else {
        setRpcStatus(err instanceof Error ? err.message : String(err))
      }
    }
  }

  const handleResetAngle = async () => {
    try {
      await motor.resetAngle(0)
      setRpcStatus(m.motor_rpc_angle_reset())
    } catch (err) {
      setRpcStatus(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <Card
      id={id}
      tabIndex={id ? -1 : undefined}
      className="scroll-mt-6 focus:outline-none"
    >
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <CardTitle className="flex items-center gap-2">
              <span className="inline-flex size-6 items-center justify-center rounded-sm border border-border bg-secondary font-mono text-xs font-bold">
                {state.port}
              </span>
              {state.deviceName ?? m.motor_fallback_name()}
            </CardTitle>
            <CardDescription className="font-mono text-[11px]">
              {state.limits
                ? m.motor_limits_description({
                    speed: state.limits.speed,
                    acceleration: state.limits.acceleration,
                    torque: state.limits.torque,
                  })
                : m.motor_fallback_description()}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {hubBadge && <HubBadge {...hubBadge} />}
            {disabled ? (
              <Badge variant="outline">{m.motor_status_inactive()}</Badge>
            ) : (
              <>
                {state.busy && (
                  <Badge variant="default">{m.motor_status_busy()}</Badge>
                )}
                {state.stalled && (
                  <Badge variant="destructive">
                    {m.motor_status_stalled()}
                  </Badge>
                )}
                {!state.busy && !state.stalled && (
                  <Badge variant="secondary">{m.common_idle()}</Badge>
                )}
              </>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <div className="grid gap-3 sm:grid-cols-[7.5rem_1fr]">
          <div className="instrument-screen flex items-center justify-center rounded-md p-2.5">
            <MotorSchematic
              angleDeg={state.angle}
              stalled={state.stalled}
              deviceId={state.deviceId}
              className="size-24"
            />
          </div>

          <div className="flex flex-col justify-between gap-3">
            <div className="instrument-screen grid grid-cols-2 gap-2 rounded-md p-3 font-mono tabular-nums">
              <div className="flex flex-col">
                <span className="text-xs text-foreground">
                  {m.motor_metric_speed()}
                </span>
                <span
                  className={cn(
                    "text-base font-semibold",
                    displaySpeed !== 0 ? "text-primary" : "text-foreground"
                  )}
                >
                  {formatDisplaySpeed(state.speed)}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-xs text-foreground">
                  {m.motor_metric_angle()}
                </span>
                <span className="text-base font-semibold text-foreground">
                  {state.angle}°
                </span>
              </div>
            </div>

            <Meter
              value={Math.abs(state.load)}
              min={0}
              max={maxTorque}
              getValueLabel={(v) =>
                m.motor_load_value_aria({ value: v, maxTorque })
              }
            >
              <div className="flex items-center justify-between">
                <MeterLabel>{m.motor_load_label()}</MeterLabel>
                <MeterValue>
                  {state.load} mNm · {loadPct}%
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
              {m.motor_live_telemetry()}
            </span>
            <SegmentedControl
              aria-label={m.motor_chart_metric_aria({ port: state.port })}
              value={chartMetric}
              onValueChange={(next) => {
                if (next === "speed" || next === "angle" || next === "load") {
                  setChartMetric(next)
                }
              }}
            >
              <SegmentedControlIndicator />
              <SegmentedControlItem value="speed">
                {m.motor_chart_tab_speed()}
              </SegmentedControlItem>
              <SegmentedControlItem value="angle">
                {m.motor_chart_tab_angle()}
              </SegmentedControlItem>
              <SegmentedControlItem value="load">
                {m.motor_chart_tab_load()}
              </SegmentedControlItem>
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
              <span className="font-medium text-foreground">
                {m.motor_speed_label()}
              </span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {formatSigned(targetSpeed)}%
              </span>
              <span className="font-mono tabular-nums">
                {formatSigned(toDegPerSec(targetSpeed))}°/s
              </span>
            </div>
            <label className="flex cursor-pointer items-center gap-1.5 select-none">
              <span>{m.motor_spring_back()}</span>
              <Switch
                size="sm"
                checked={stickySpeed}
                disabled={disabled}
                onCheckedChange={handleStickyToggle}
                aria-label={m.motor_spring_back_aria({ port: state.port })}
              />
            </label>
          </div>

          <div className="flex flex-col gap-1">
            <Slider
              variant="fader"
              min={-100}
              max={100}
              step={5}
              value={[targetSpeed]}
              disabled={disabled}
              onValueChange={handleSpeedSlider}
              sticky={stickySpeed}
              stickyValue={0}
              origin={0}
              thumbLabel={m.motor_speed_slider_aria({ port: state.port })}
            />
            <div className="flex items-center justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
              <span>-100%</span>
              <span>-50%</span>
              <span className="font-semibold text-foreground">0</span>
              <span>+50%</span>
              <span>+100%</span>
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
              {m.common_coast()}
            </Button>
            <Button
              variant="secondary"
              size="xs"
              disabled={disabled}
              onClick={() => void handleStop("brake")}
            >
              <SquareIcon data-icon="inline-start" />
              {m.common_brake()}
            </Button>
            <Button
              variant="outline"
              size="xs"
              disabled={disabled}
              onClick={() => void handleStop("hold")}
            >
              <SquareIcon data-icon="inline-start" />
              {m.common_hold()}
            </Button>
            <Button
              variant="ghost"
              size="xs"
              disabled={disabled}
              onClick={() => void handleResetAngle()}
            >
              <RotateCcwIcon data-icon="inline-start" />
              {m.motor_zero_angle()}
            </Button>
          </div>
        </div>

        <Separator />

        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
            {m.motor_run_angle_heading()}
          </span>
          <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] text-muted-foreground">
                {m.motor_run_angle_speed_label()}
              </span>
              <NumberInput
                value={runAngleSpeed}
                onValueChange={setRunAngleSpeed}
                min={5}
                max={100}
                step={5}
                disabled={disabled}
              >
                <NumberInputGroup>
                  <Tooltip>
                    <TooltipTrigger
                      render={<NumberInputDecrement />}
                      aria-label={m.motor_run_angle_speed_dec_aria({
                        port: state.port,
                      })}
                    />
                    <TooltipContent>
                      {m.motor_run_angle_speed_dec_tooltip()}
                    </TooltipContent>
                  </Tooltip>
                  <NumberInputControl
                    aria-label={m.motor_run_angle_speed_aria({
                      port: state.port,
                    })}
                  />
                  <Tooltip>
                    <TooltipTrigger
                      render={<NumberInputIncrement />}
                      aria-label={m.motor_run_angle_speed_inc_aria({
                        port: state.port,
                      })}
                    />
                    <TooltipContent>
                      {m.motor_run_angle_speed_inc_tooltip()}
                    </TooltipContent>
                  </Tooltip>
                </NumberInputGroup>
              </NumberInput>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-[11px] text-muted-foreground">
                {m.motor_run_angle_degrees_label()}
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
                      aria-label={m.motor_run_angle_degrees_dec_aria({
                        port: state.port,
                      })}
                    />
                    <TooltipContent>
                      {m.motor_run_angle_degrees_dec_tooltip()}
                    </TooltipContent>
                  </Tooltip>
                  <NumberInputControl
                    aria-label={m.motor_run_angle_degrees_aria({
                      port: state.port,
                    })}
                  />
                  <Tooltip>
                    <TooltipTrigger
                      render={<NumberInputIncrement />}
                      aria-label={m.motor_run_angle_degrees_inc_aria({
                        port: state.port,
                      })}
                    />
                    <TooltipContent>
                      {m.motor_run_angle_degrees_inc_tooltip()}
                    </TooltipContent>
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
              {m.motor_run_button()}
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

function formatSigned(value: number): string {
  return value > 0 ? `+${value}` : String(value)
}
