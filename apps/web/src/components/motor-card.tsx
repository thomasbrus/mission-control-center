import { useState, type ReactNode } from "react"
import {
  HubCommandCancelledError,
  type Motor,
  type MotorSnapshot,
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
import { PlayIcon, RotateCcwIcon, RotateCwIcon } from "lucide-react"

import { resolveMotorSpeedDegPerSec } from "../lib/gamepad/engine"
import {
  formatDisplaySpeed,
  normalizeDisplaySpeed,
  toMotorPosition,
} from "../lib/motor-display"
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
  const [runAngleStep, setRunAngleStep] = useState<number | null>(90)
  const [runTargetSpeed, setRunTargetSpeed] = useState<number | null>(50)
  const [stallSpeed, setStallSpeed] = useState<number | null>(30)
  const [targetAngle, setTargetAngle] = useState<number | null>(0)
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

  const runMove = async (
    startStatus: string,
    doneStatus: string,
    command: () => Promise<unknown>
  ) => {
    setTargetSpeed(0)
    setRpcStatus(startStatus)
    try {
      await command()
      setRpcStatus(doneStatus)
    } catch (err) {
      if (err instanceof HubCommandCancelledError) {
        setRpcStatus(m.motor_rpc_interrupted())
      } else {
        setRpcStatus(err instanceof Error ? err.message : String(err))
      }
    }
  }

  const handleRunTarget = () => {
    const angle = targetAngle ?? 0
    const speed = toDegPerSec(runTargetSpeed ?? 50)
    void runMove(
      m.motor_rpc_running_target({ angle, speed }),
      m.motor_rpc_reached_target({ angle }),
      () => motor.runTarget(speed, angle, "hold")
    )
  }

  const handleRunAngle = (direction: 1 | -1) => {
    const angle = direction * (runAngleStep ?? 90)
    const speed = toDegPerSec(runAngleSpeed ?? 50)
    void runMove(
      m.motor_rpc_running_angle({ angle, speed }),
      m.motor_rpc_completed_angle({ angle }),
      () => motor.runAngle(speed, angle, "hold")
    )
  }

  const handleRunUntilStalled = () => {
    const speed = toDegPerSec(stallSpeed ?? 30)
    void runMove(
      m.motor_rpc_running_until_stalled({ speed }),
      m.motor_rpc_stalled(),
      () => motor.runUntilStalled(speed, "coast")
    )
  }

  return (
    <Card
      id={id}
      tabIndex={id ? -1 : undefined}
      className="scroll-mt-4 focus:outline-none lg:scroll-mt-6"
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
            <div className="instrument-screen grid grid-cols-3 gap-2 rounded-md p-3 font-mono tabular-nums">
              <MotorReadout
                label={m.motor_metric_speed()}
                value={formatDisplaySpeed(state.speed)}
                highlighted={displaySpeed !== 0}
              />
              <MotorReadout
                label={m.motor_metric_position()}
                value={`${toMotorPosition(state.angle)}°`}
              />
              <MotorReadout
                label={m.motor_metric_angle()}
                value={`${state.angle}°`}
              />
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
                if (
                  next === "speed" ||
                  next === "position" ||
                  next === "load"
                ) {
                  setChartMetric(next)
                }
              }}
            >
              <SegmentedControlIndicator />
              <SegmentedControlItem value="speed">
                {m.motor_chart_tab_speed()}
              </SegmentedControlItem>
              <SegmentedControlItem value="position">
                {m.motor_chart_tab_position()}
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
          <div className="flex min-h-5 items-center justify-between gap-2 text-xs text-muted-foreground">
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
            <SliderScale labels={["-100%", "-50%", "0", "+50%", "+100%"]} />
          </div>
        </div>

        <Separator />

        <MotorCommandSection heading={m.motor_run_target_heading()}>
          <MotorNumberInput
            label={m.motor_speed_input_label()}
            value={runTargetSpeed}
            onValueChange={setRunTargetSpeed}
            min={5}
            max={100}
            step={5}
            disabled={disabled}
            ariaLabel={m.motor_run_target_speed_aria({ port: state.port })}
            decrementLabel={m.motor_run_target_speed_dec_aria({
              port: state.port,
            })}
            decrementTooltip={m.motor_speed_dec_tooltip()}
            incrementLabel={m.motor_run_target_speed_inc_aria({
              port: state.port,
            })}
            incrementTooltip={m.motor_speed_inc_tooltip()}
          />
          <MotorNumberInput
            label={m.motor_target_label()}
            value={targetAngle}
            onValueChange={setTargetAngle}
            min={-3600}
            max={3600}
            step={15}
            disabled={disabled}
            ariaLabel={m.motor_target_aria({ port: state.port })}
            decrementLabel={m.motor_target_dec_aria({ port: state.port })}
            decrementTooltip={m.motor_target_dec_tooltip()}
            incrementLabel={m.motor_target_inc_aria({ port: state.port })}
            incrementTooltip={m.motor_target_inc_tooltip()}
          />
          <RunButton
            disabled={disabled}
            ariaLabel={m.motor_run_target_aria({ port: state.port })}
            onClick={handleRunTarget}
          />
        </MotorCommandSection>

        <MotorCommandSection heading={m.motor_run_angle_heading()}>
          <MotorNumberInput
            label={m.motor_speed_input_label()}
            value={runAngleSpeed}
            onValueChange={setRunAngleSpeed}
            min={5}
            max={100}
            step={5}
            disabled={disabled}
            ariaLabel={m.motor_run_angle_speed_aria({ port: state.port })}
            decrementLabel={m.motor_run_angle_speed_dec_aria({
              port: state.port,
            })}
            decrementTooltip={m.motor_speed_dec_tooltip()}
            incrementLabel={m.motor_run_angle_speed_inc_aria({
              port: state.port,
            })}
            incrementTooltip={m.motor_speed_inc_tooltip()}
          />
          <MotorNumberInput
            label={m.motor_step_label()}
            value={runAngleStep}
            onValueChange={setRunAngleStep}
            min={1}
            max={3600}
            step={15}
            disabled={disabled}
            ariaLabel={m.motor_step_aria({ port: state.port })}
            decrementLabel={m.motor_step_dec_aria({ port: state.port })}
            decrementTooltip={m.motor_step_dec_tooltip()}
            incrementLabel={m.motor_step_inc_aria({ port: state.port })}
            incrementTooltip={m.motor_step_inc_tooltip()}
          />
          <div className="flex gap-1">
            <StepButton
              disabled={disabled || !runAngleStep}
              ariaLabel={m.motor_step_ccw_aria({
                port: state.port,
                angle: runAngleStep ?? 0,
              })}
              tooltip={m.motor_step_ccw_tooltip()}
              icon={<RotateCcwIcon />}
              onClick={() => handleRunAngle(-1)}
            />
            <StepButton
              disabled={disabled || !runAngleStep}
              ariaLabel={m.motor_step_cw_aria({
                port: state.port,
                angle: runAngleStep ?? 0,
              })}
              tooltip={m.motor_step_cw_tooltip()}
              icon={<RotateCwIcon />}
              onClick={() => handleRunAngle(1)}
            />
          </div>
        </MotorCommandSection>

        <MotorCommandSection heading={m.motor_run_until_stalled_heading()}>
          <MotorNumberInput
            className="col-span-2"
            label={m.motor_speed_input_label()}
            value={stallSpeed}
            onValueChange={setStallSpeed}
            min={-100}
            max={100}
            step={5}
            disabled={disabled}
            ariaLabel={m.motor_run_until_stalled_speed_aria({
              port: state.port,
            })}
            decrementLabel={m.motor_run_until_stalled_speed_dec_aria({
              port: state.port,
            })}
            decrementTooltip={m.motor_speed_dec_tooltip()}
            incrementLabel={m.motor_run_until_stalled_speed_inc_aria({
              port: state.port,
            })}
            incrementTooltip={m.motor_speed_inc_tooltip()}
          />
          <RunButton
            disabled={disabled || !stallSpeed}
            ariaLabel={m.motor_run_until_stalled_aria({ port: state.port })}
            onClick={handleRunUntilStalled}
          />
        </MotorCommandSection>

        {rpcStatus && (
          <span className="font-mono text-[11px] text-muted-foreground">
            {rpcStatus}
          </span>
        )}
      </CardContent>
    </Card>
  )
}

function MotorCommandSection({
  heading,
  children,
}: {
  heading: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
        {heading}
      </span>
      <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
        {children}
      </div>
    </div>
  )
}

function RunButton({
  disabled,
  ariaLabel,
  onClick,
}: {
  disabled: boolean
  ariaLabel: string
  onClick: () => void
}) {
  return (
    <Button disabled={disabled} aria-label={ariaLabel} onClick={onClick}>
      <PlayIcon data-icon="inline-start" />
      {m.motor_run_button()}
    </Button>
  )
}

function StepButton({
  disabled,
  ariaLabel,
  tooltip,
  icon,
  onClick,
}: {
  disabled: boolean
  ariaLabel: string
  tooltip: string
  icon: ReactNode
  onClick: () => void
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="outline"
            size="icon"
            disabled={disabled}
            aria-label={ariaLabel}
            onClick={onClick}
          />
        }
      >
        {icon}
      </TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  )
}

function SliderScale({ labels }: { labels: readonly string[] }) {
  return (
    <div className="flex items-center justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
      {labels.map((label) => (
        <span
          key={label}
          className={cn(label === "0" && "font-semibold text-foreground")}
        >
          {label}
        </span>
      ))}
    </div>
  )
}

function MotorNumberInput({
  className,
  label,
  value,
  onValueChange,
  min,
  max,
  step,
  disabled,
  ariaLabel,
  decrementLabel,
  decrementTooltip,
  incrementLabel,
  incrementTooltip,
}: {
  className?: string
  label: string
  value: number | null
  onValueChange: (value: number | null) => void
  min: number
  max: number
  step: number
  disabled: boolean
  ariaLabel: string
  decrementLabel: string
  decrementTooltip: string
  incrementLabel: string
  incrementTooltip: string
}) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <span className="text-[11px] text-muted-foreground">{label}</span>
      <NumberInput
        value={value}
        onValueChange={onValueChange}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
      >
        <NumberInputGroup>
          <Tooltip>
            <TooltipTrigger
              render={<NumberInputDecrement />}
              aria-label={decrementLabel}
            />
            <TooltipContent>{decrementTooltip}</TooltipContent>
          </Tooltip>
          <NumberInputControl aria-label={ariaLabel} />
          <Tooltip>
            <TooltipTrigger
              render={<NumberInputIncrement />}
              aria-label={incrementLabel}
            />
            <TooltipContent>{incrementTooltip}</TooltipContent>
          </Tooltip>
        </NumberInputGroup>
      </NumberInput>
    </div>
  )
}

function formatSigned(value: number): string {
  return value > 0 ? `+${value}` : String(value)
}

function MotorReadout({
  label,
  value,
  highlighted = false,
}: {
  label: string
  value: string
  highlighted?: boolean
}) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="truncate text-xs text-foreground uppercase">
        {label}
      </span>
      <span
        className={cn(
          "truncate text-base font-semibold",
          highlighted ? "text-primary" : "text-foreground"
        )}
      >
        {value}
      </span>
    </div>
  )
}
