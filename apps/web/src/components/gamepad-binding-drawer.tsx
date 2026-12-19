import { useState } from "react"
import type { PortName, StopModeName } from "@workspace/client"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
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
import {
  ArrowLeftRightIcon,
  CheckIcon,
  ChevronDownIcon,
  CompassIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"

import { createMotorTarget } from "../lib/gamepad/db"
import { calibrateServoCenter } from "../lib/gamepad/engine"
import {
  BINDING_TYPE_META,
  type GamepadBinding,
  type MotorTarget,
} from "../lib/gamepad/types"
import type { HubEntry } from "../lib/hub-registry"
import type { CollectedDevices } from "./device-grids"
import type { CaptureRequest } from "./gamepad-binding-card"
import { GamepadInputPicker } from "./gamepad-input-picker"

const STEP_PRESETS = [45, 90, 180, 360] as const

export interface GamepadBindingDrawerProps {
  binding: GamepadBinding | null
  open: boolean
  onOpenChange: (open: boolean) => void
  hubs: readonly HubEntry[]
  devices: CollectedDevices
  activeCapture: CaptureRequest | null
  canCapture: boolean
  onRequestCapture: (req: CaptureRequest) => void
  onCancelCapture: () => void
  onUpdate: (next: GamepadBinding) => void
  onDelete: (id: string) => void
}

function MotorSelector({
  label,
  targets,
  hubs,
  devices,
  onChange,
}: {
  label: string
  targets: readonly MotorTarget[]
  hubs: readonly HubEntry[]
  devices: CollectedDevices
  onChange: (next: MotorTarget[]) => void
}) {
  const hubsById = new Map(hubs.map((h) => [h.id, h]))
  const offlineTargets = targets.filter((t) => {
    const hub = hubsById.get(t.hubId)
    return (
      !hub ||
      hub.snapshot.connectionState !== "connected" ||
      !hub.snapshot.motors[t.port]
    )
  })

  function toggleMotor(entry: HubEntry, port: PortName) {
    const existing = targets.find(
      (t) => t.hubId === entry.id && t.port === port
    )
    if (existing) {
      onChange(targets.filter((t) => t.id !== existing.id))
    } else {
      onChange([
        ...targets,
        createMotorTarget(entry.id, entry.displayName, port, false),
      ])
    }
  }

  function toggleInvert(targetId: string) {
    onChange(
      targets.map((t) =>
        t.id === targetId ? { ...t, inverted: !t.inverted } : t
      )
    )
  }

  // Group available connected motors by hub
  const motorsByHub = new Map<
    string,
    { entry: HubEntry; ports: PortName[] }
  >()
  for (const item of devices.motors) {
    const group = motorsByHub.get(item.entry.id) ?? {
      entry: item.entry,
      ports: [],
    }
    group.ports.push(item.port)
    motorsByHub.set(item.entry.id, group)
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-foreground">{label}</span>
        {targets.length > 0 && (
          <Badge variant="outline" className="font-mono text-xs text-foreground">
            {targets.length} selected
          </Badge>
        )}
      </div>

      {motorsByHub.size === 0 ? (
        <p className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">
          No motors detected on connected hubs.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {Array.from(motorsByHub.values()).map(({ entry, ports }) => (
            <div
              key={entry.id}
              className="recessed-well flex flex-col gap-2 rounded-md p-2.5"
            >
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: entry.color }}
                />
                <span className="truncate text-xs font-semibold text-foreground">
                  {entry.displayName}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ports.map((port) => {
                  const selected = targets.find(
                    (t) => t.hubId === entry.id && t.port === port
                  )
                  return (
                    <div key={port} className="inline-flex items-center">
                      <button
                        type="button"
                        onClick={() => toggleMotor(entry, port)}
                        className={cn(
                          "tactile-cap inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-sm font-medium transition-colors",
                          selected
                            ? "border-primary bg-primary/15 text-foreground"
                            : "border-border bg-card text-foreground hover:bg-secondary",
                          selected && "rounded-r-none border-r-0"
                        )}
                      >
                        <span className="inline-flex size-5 items-center justify-center rounded-sm border border-border bg-secondary font-mono text-xs font-bold text-foreground">
                          {port}
                        </span>
                        {selected && (
                          <CheckIcon className="size-3.5 text-primary" />
                        )}
                      </button>
                      {selected && (
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <button
                                type="button"
                                aria-label="Reverse direction"
                                aria-pressed={selected.inverted}
                                onClick={() => toggleInvert(selected.id)}
                                className={cn(
                                  "tactile-cap inline-flex h-8 items-center justify-center rounded-r-md border px-2 transition-colors",
                                  selected.inverted
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-primary bg-card text-foreground hover:bg-secondary"
                                )}
                              />
                            }
                          >
                            <ArrowLeftRightIcon className="size-3.5" />
                          </TooltipTrigger>
                          <TooltipContent>
                            {selected.inverted
                              ? "Reversed"
                              : "Reverse direction"}
                          </TooltipContent>
                        </Tooltip>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {offlineTargets.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {offlineTargets.map((target) => (
            <div
              key={target.id}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/50 px-2 py-1 text-sm text-foreground"
            >
              <span>
                {target.hubName} · Port {target.port}
              </span>
              <Badge variant="outline" className="text-xs text-foreground">
                Offline
              </Badge>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      className="size-5"
                      aria-label="Remove motor"
                      onClick={() =>
                        onChange(targets.filter((t) => t.id !== target.id))
                      }
                    />
                  }
                >
                  <XIcon className="size-3" />
                </TooltipTrigger>
                <TooltipContent>Remove</TooltipContent>
              </Tooltip>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function SliderField({
  label,
  value,
  min,
  max,
  step = 1,
  formatValue,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  formatValue: (v: number) => string
  onChange: (v: number) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-foreground">{label}</span>
        <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
          {formatValue(value)}
        </span>
      </div>
      <Slider
        aria-label={label}
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={(vals) => {
          const next = vals[0]
          if (next !== undefined) {
            onChange(next)
          }
        }}
      />
    </div>
  )
}

function AngleNumberField({
  label,
  value,
  min,
  max,
  step = 15,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-foreground">{label}</span>
      <NumberInput
        value={value}
        min={min}
        max={max}
        step={step}
        onValueChange={(next) => {
          if (next !== null && !Number.isNaN(next)) {
            onChange(Math.max(min, Math.min(max, next)))
          }
        }}
      >
        <NumberInputGroup>
          <NumberInputDecrement />
          <NumberInputControl aria-label={label} />
          <NumberInputIncrement />
        </NumberInputGroup>
      </NumberInput>
    </div>
  )
}

function StopModeControl({
  value,
  onChange,
}: {
  value: StopModeName
  onChange: (next: StopModeName) => void
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-foreground">
        When released
      </span>
      <SegmentedControl
        aria-label="When released"
        value={value}
        onValueChange={(val) => {
          if (val === "brake" || val === "coast" || val === "hold") {
            onChange(val)
          }
        }}
      >
        <SegmentedControlIndicator />
        <SegmentedControlItem value="brake">Brake</SegmentedControlItem>
        <SegmentedControlItem value="coast">Coast</SegmentedControlItem>
        <SegmentedControlItem value="hold">Hold</SegmentedControlItem>
      </SegmentedControl>
    </div>
  )
}

export function GamepadBindingDrawer({
  binding,
  open,
  onOpenChange,
  hubs,
  devices,
  activeCapture,
  canCapture,
  onRequestCapture,
  onCancelCapture,
  onUpdate,
  onDelete,
}: GamepadBindingDrawerProps) {
  const [fineTuningOpen, setFineTuningOpen] = useState(false)
  const [calibrating, setCalibrating] = useState(false)
  const [calibrationNote, setCalibrationNote] = useState<string | null>(null)

  const isCapturingSlot = (slot: string) =>
    binding !== null &&
    activeCapture?.bindingId === binding.id &&
    activeCapture.slot === slot

  async function handleCalibrateServo() {
    if (!binding || binding.type !== "servo" || binding.targets.length === 0) {
      return
    }
    const first = binding.targets[0]!
    const hubEntry = hubs.find(
      (h) => h.id === first.hubId && h.snapshot.connectionState === "connected"
    )
    if (!hubEntry) {
      setCalibrationNote("Connect the assigned hub to auto-center.")
      return
    }
    setCalibrating(true)
    setCalibrationNote(null)
    try {
      const { halfRange } = await calibrateServoCenter(
        hubEntry.hub.motor(first.port as PortName)
      )
      const suggested = Math.max(15, Math.min(180, halfRange - 5))
      onUpdate({
        ...binding,
        maxAngle: suggested,
        centerOffset: 0,
      })
      setCalibrationNote(
        `Centered at 0° (found ±${halfRange}° travel, set steering limit to ±${suggested}°).`
      )
    } catch {
      setCalibrationNote("Calibration interrupted.")
    } finally {
      setCalibrating(false)
    }
  }

  return (
    <Drawer
      side="right"
      open={open && binding !== null}
      onOpenChange={(next) => {
        if (!next) {
          onCancelCapture()
          setCalibrationNote(null)
        }
        onOpenChange(next)
      }}
    >
      <DrawerBackdrop />
      <DrawerContent>
        {binding && (
          <>
            <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex items-center gap-2">
                  <DrawerTitle className="truncate">
                    Configure control
                  </DrawerTitle>
                  <Badge variant="secondary">
                    {BINDING_TYPE_META[binding.type].label}
                  </Badge>
                </div>
                <DrawerDescription>
                  {BINDING_TYPE_META[binding.type].description}
                </DrawerDescription>
              </div>
              <DrawerClose
                render={
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Close"
                  />
                }
              >
                <XIcon className="size-4" />
              </DrawerClose>
            </div>

            <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-4">
              {/* Name + Enabled */}
              <div className="flex items-end justify-between gap-3">
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="text-sm font-medium text-foreground">
                    Name
                  </span>
                  <Input
                    aria-label="Control name"
                    value={binding.name}
                    onChange={(e) =>
                      onUpdate({ ...binding, name: e.target.value })
                    }
                  />
                </div>
                <label className="flex h-9 shrink-0 items-center gap-2 text-sm text-foreground">
                  <Switch
                    checked={binding.enabled}
                    onCheckedChange={(checked) =>
                      onUpdate({ ...binding, enabled: Boolean(checked) })
                    }
                  />
                  Active
                </label>
              </div>

              <Separator />

              {/* SPEED */}
              {binding.type === "speed" && (
                <>
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-sm font-medium text-foreground">
                        Control with
                      </span>
                      <SegmentedControl
                        aria-label="Control with"
                        value={binding.inputMode}
                        onValueChange={(val) => {
                          if (
                            val === "axis" ||
                            val === "triggers" ||
                            val === "buttons"
                          ) {
                            onUpdate({ ...binding, inputMode: val })
                          }
                        }}
                      >
                        <SegmentedControlIndicator />
                        <SegmentedControlItem value="triggers">
                          Triggers
                        </SegmentedControlItem>
                        <SegmentedControlItem value="axis">
                          Stick
                        </SegmentedControlItem>
                        <SegmentedControlItem value="buttons">
                          Buttons
                        </SegmentedControlItem>
                      </SegmentedControl>
                    </div>

                    {binding.inputMode === "axis" ? (
                      <GamepadInputPicker
                        label="Stick axis"
                        value={binding.axisInput}
                        allowedKinds={["axis"]}
                        capturing={isCapturingSlot("axisInput")}
                        canCapture={canCapture}
                        onStartCapture={() =>
                          onRequestCapture({
                            bindingId: binding.id,
                            slot: "axisInput",
                            allowedKinds: ["axis"],
                            onCaptured: (input) =>
                              onUpdate({ ...binding, axisInput: input }),
                          })
                        }
                        onCancelCapture={onCancelCapture}
                        onChange={(axisInput) =>
                          onUpdate({ ...binding, axisInput })
                        }
                      />
                    ) : (
                      <div className="flex flex-col gap-3">
                        <GamepadInputPicker
                          label="Forward"
                          value={binding.positiveInput}
                          allowedKinds={["button"]}
                          capturing={isCapturingSlot("positiveInput")}
                          canCapture={canCapture}
                          onStartCapture={() =>
                            onRequestCapture({
                              bindingId: binding.id,
                              slot: "positiveInput",
                              allowedKinds: ["button"],
                              onCaptured: (input) =>
                                onUpdate({ ...binding, positiveInput: input }),
                            })
                          }
                          onCancelCapture={onCancelCapture}
                          onChange={(positiveInput) =>
                            onUpdate({ ...binding, positiveInput })
                          }
                        />
                        <GamepadInputPicker
                          label="Reverse"
                          value={binding.negativeInput}
                          allowedKinds={["button"]}
                          capturing={isCapturingSlot("negativeInput")}
                          canCapture={canCapture}
                          onStartCapture={() =>
                            onRequestCapture({
                              bindingId: binding.id,
                              slot: "negativeInput",
                              allowedKinds: ["button"],
                              onCaptured: (input) =>
                                onUpdate({ ...binding, negativeInput: input }),
                            })
                          }
                          onCancelCapture={onCancelCapture}
                          onChange={(negativeInput) =>
                            onUpdate({ ...binding, negativeInput })
                          }
                        />
                      </div>
                    )}
                  </div>

                  <Separator />

                  <MotorSelector
                    label="Motors"
                    targets={binding.targets}
                    hubs={hubs}
                    devices={devices}
                    onChange={(targets) => onUpdate({ ...binding, targets })}
                  />

                  <Separator />

                  <SliderField
                    label={
                      binding.controlMode === "dc" ? "Max power" : "Max speed"
                    }
                    value={binding.maxSpeed}
                    min={binding.controlMode === "dc" ? 10 : 100}
                    max={binding.controlMode === "dc" ? 100 : 1100}
                    step={binding.controlMode === "dc" ? 5 : 50}
                    formatValue={(v) =>
                      binding.controlMode === "dc" ? `${v}%` : `${v}°/s`
                    }
                    onChange={(maxSpeed) => onUpdate({ ...binding, maxSpeed })}
                  />

                  <Collapsible
                    open={fineTuningOpen}
                    onOpenChange={setFineTuningOpen}
                  >
                    <CollapsibleTrigger className="flex w-full items-center justify-between rounded-md border border-border bg-secondary/50 px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary">
                      Fine-tuning
                      <ChevronDownIcon
                        className={cn(
                          "size-4 transition-transform",
                          fineTuningOpen && "rotate-180"
                        )}
                      />
                    </CollapsibleTrigger>
                    <CollapsiblePanel className="mt-3 flex flex-col gap-4 rounded-md border border-border p-3">
                      <SliderField
                        label="Deadzone"
                        value={Math.round(binding.deadzone * 100)}
                        min={0}
                        max={35}
                        step={1}
                        formatValue={(v) => `${v}%`}
                        onChange={(pct) =>
                          onUpdate({ ...binding, deadzone: pct / 100 })
                        }
                      />

                      <div className="flex flex-col gap-1.5">
                        <span className="text-sm font-medium text-foreground">
                          Response feel
                        </span>
                        <SegmentedControl
                          aria-label="Response feel"
                          value={binding.curve}
                          onValueChange={(val) => {
                            if (val === "linear" || val === "exponential") {
                              onUpdate({ ...binding, curve: val })
                            }
                          }}
                        >
                          <SegmentedControlIndicator />
                          <SegmentedControlItem value="linear">
                            Linear
                          </SegmentedControlItem>
                          <SegmentedControlItem value="exponential">
                            Smooth
                          </SegmentedControlItem>
                        </SegmentedControl>
                      </div>

                      <StopModeControl
                        value={binding.stopMode}
                        onChange={(stopMode) =>
                          onUpdate({ ...binding, stopMode })
                        }
                      />

                      <div className="flex flex-col gap-1.5">
                        <span className="text-sm font-medium text-foreground">
                          Motor control
                        </span>
                        <SegmentedControl
                          aria-label="Motor control"
                          value={binding.controlMode}
                          onValueChange={(val) => {
                            if (val === "speed" || val === "dc") {
                              onUpdate({
                                ...binding,
                                controlMode: val,
                                maxSpeed:
                                  val === "dc"
                                    ? Math.min(100, Math.max(10, binding.maxSpeed))
                                    : Math.max(100, binding.maxSpeed),
                              })
                            }
                          }}
                        >
                          <SegmentedControlIndicator />
                          <SegmentedControlItem value="speed">
                            Speed
                          </SegmentedControlItem>
                          <SegmentedControlItem value="dc">
                            Direct power
                          </SegmentedControlItem>
                        </SegmentedControl>
                        <p className="text-sm text-muted-foreground">
                          Use Direct power for Motors without rotation sensors
                          (DCMotor).
                        </p>
                      </div>
                    </CollapsiblePanel>
                  </Collapsible>
                </>
              )}

              {/* SERVO / STEERING */}
              {binding.type === "servo" && (
                <>
                  <GamepadInputPicker
                    label="Steering stick"
                    value={binding.axisInput}
                    allowedKinds={["axis"]}
                    capturing={isCapturingSlot("axisInput")}
                    canCapture={canCapture}
                    onStartCapture={() =>
                      onRequestCapture({
                        bindingId: binding.id,
                        slot: "axisInput",
                        allowedKinds: ["axis"],
                        onCaptured: (input) =>
                          onUpdate({ ...binding, axisInput: input }),
                      })
                    }
                    onCancelCapture={onCancelCapture}
                    onChange={(axisInput) =>
                      onUpdate({ ...binding, axisInput })
                    }
                  />

                  <Separator />

                  <MotorSelector
                    label="Motors with rotation sensors"
                    targets={binding.targets}
                    hubs={hubs}
                    devices={devices}
                    onChange={(targets) => onUpdate({ ...binding, targets })}
                  />

                  <Separator />

                  <SliderField
                    label="Steering range"
                    value={binding.maxAngle}
                    min={15}
                    max={180}
                    step={5}
                    formatValue={(v) => `±${v}°`}
                    onChange={(maxAngle) => onUpdate({ ...binding, maxAngle })}
                  />

                  <div className="flex flex-col gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={calibrating || binding.targets.length === 0}
                      onClick={() => void handleCalibrateServo()}
                    >
                      <CompassIcon className="size-4" />
                      {calibrating
                        ? "Finding physical limits…"
                        : "Auto-center steering"}
                    </Button>
                    {calibrationNote && (
                      <p className="text-sm text-muted-foreground">
                        {calibrationNote}
                      </p>
                    )}
                  </div>

                  <Collapsible
                    open={fineTuningOpen}
                    onOpenChange={setFineTuningOpen}
                  >
                    <CollapsibleTrigger className="flex w-full items-center justify-between rounded-md border border-border bg-secondary/50 px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary">
                      Fine-tuning
                      <ChevronDownIcon
                        className={cn(
                          "size-4 transition-transform",
                          fineTuningOpen && "rotate-180"
                        )}
                      />
                    </CollapsibleTrigger>
                    <CollapsiblePanel className="mt-3 flex flex-col gap-4 rounded-md border border-border p-3">
                      <SliderField
                        label="Center trim"
                        value={binding.centerOffset}
                        min={-45}
                        max={45}
                        step={1}
                        formatValue={(v) => `${v > 0 ? "+" : ""}${v}°`}
                        onChange={(centerOffset) =>
                          onUpdate({ ...binding, centerOffset })
                        }
                      />
                      <SliderField
                        label="Deadzone"
                        value={Math.round(binding.deadzone * 100)}
                        min={0}
                        max={35}
                        step={1}
                        formatValue={(v) => `${v}%`}
                        onChange={(pct) =>
                          onUpdate({ ...binding, deadzone: pct / 100 })
                        }
                      />
                    </CollapsiblePanel>
                  </Collapsible>
                </>
              )}

              {/* DIFFERENTIAL / TANK */}
              {binding.type === "differential" && (
                <>
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-sm font-medium text-foreground">
                        Steering style
                      </span>
                      <SegmentedControl
                        aria-label="Steering style"
                        value={binding.driveStyle}
                        onValueChange={(val) => {
                          if (val === "arcade" || val === "tank") {
                            onUpdate({ ...binding, driveStyle: val })
                          }
                        }}
                      >
                        <SegmentedControlIndicator />
                        <SegmentedControlItem value="arcade">
                          Arcade (1 stick)
                        </SegmentedControlItem>
                        <SegmentedControlItem value="tank">
                          Tank (left &amp; right)
                        </SegmentedControlItem>
                      </SegmentedControl>
                    </div>

                    {binding.driveStyle === "arcade" ? (
                      <>
                        <GamepadInputPicker
                          label="Forward / reverse"
                          value={binding.throttleInput}
                          allowedKinds={["axis", "button"]}
                          capturing={isCapturingSlot("throttleInput")}
                          canCapture={canCapture}
                          onStartCapture={() =>
                            onRequestCapture({
                              bindingId: binding.id,
                              slot: "throttleInput",
                              allowedKinds: ["axis", "button"],
                              onCaptured: (input) =>
                                onUpdate({ ...binding, throttleInput: input }),
                            })
                          }
                          onCancelCapture={onCancelCapture}
                          onChange={(throttleInput) =>
                            onUpdate({ ...binding, throttleInput })
                          }
                        />
                        <GamepadInputPicker
                          label="Turn left / right"
                          value={binding.turnInput}
                          allowedKinds={["axis"]}
                          capturing={isCapturingSlot("turnInput")}
                          canCapture={canCapture}
                          onStartCapture={() =>
                            onRequestCapture({
                              bindingId: binding.id,
                              slot: "turnInput",
                              allowedKinds: ["axis"],
                              onCaptured: (input) =>
                                onUpdate({ ...binding, turnInput: input }),
                            })
                          }
                          onCancelCapture={onCancelCapture}
                          onChange={(turnInput) =>
                            onUpdate({ ...binding, turnInput })
                          }
                        />
                      </>
                    ) : (
                      <>
                        <GamepadInputPicker
                          label="Left side input"
                          value={binding.leftInput}
                          allowedKinds={["axis", "button"]}
                          capturing={isCapturingSlot("leftInput")}
                          canCapture={canCapture}
                          onStartCapture={() =>
                            onRequestCapture({
                              bindingId: binding.id,
                              slot: "leftInput",
                              allowedKinds: ["axis", "button"],
                              onCaptured: (input) =>
                                onUpdate({ ...binding, leftInput: input }),
                            })
                          }
                          onCancelCapture={onCancelCapture}
                          onChange={(leftInput) =>
                            onUpdate({ ...binding, leftInput })
                          }
                        />
                        <GamepadInputPicker
                          label="Right side input"
                          value={binding.rightInput}
                          allowedKinds={["axis", "button"]}
                          capturing={isCapturingSlot("rightInput")}
                          canCapture={canCapture}
                          onStartCapture={() =>
                            onRequestCapture({
                              bindingId: binding.id,
                              slot: "rightInput",
                              allowedKinds: ["axis", "button"],
                              onCaptured: (input) =>
                                onUpdate({ ...binding, rightInput: input }),
                            })
                          }
                          onCancelCapture={onCancelCapture}
                          onChange={(rightInput) =>
                            onUpdate({ ...binding, rightInput })
                          }
                        />
                      </>
                    )}
                  </div>

                  <Separator />

                  <MotorSelector
                    label="Left motors"
                    targets={binding.leftTargets}
                    hubs={hubs}
                    devices={devices}
                    onChange={(leftTargets) =>
                      onUpdate({ ...binding, leftTargets })
                    }
                  />

                  <MotorSelector
                    label="Right motors"
                    targets={binding.rightTargets}
                    hubs={hubs}
                    devices={devices}
                    onChange={(rightTargets) =>
                      onUpdate({ ...binding, rightTargets })
                    }
                  />

                  <Separator />

                  <SliderField
                    label="Max speed"
                    value={binding.maxSpeed}
                    min={100}
                    max={1100}
                    step={50}
                    formatValue={(v) => `${v}°/s`}
                    onChange={(maxSpeed) => onUpdate({ ...binding, maxSpeed })}
                  />

                  <Collapsible
                    open={fineTuningOpen}
                    onOpenChange={setFineTuningOpen}
                  >
                    <CollapsibleTrigger className="flex w-full items-center justify-between rounded-md border border-border bg-secondary/50 px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary">
                      Fine-tuning
                      <ChevronDownIcon
                        className={cn(
                          "size-4 transition-transform",
                          fineTuningOpen && "rotate-180"
                        )}
                      />
                    </CollapsibleTrigger>
                    <CollapsiblePanel className="mt-3 flex flex-col gap-4 rounded-md border border-border p-3">
                      {binding.driveStyle === "arcade" && (
                        <SliderField
                          label="Turn sensitivity"
                          value={Math.round(binding.turnRate * 100)}
                          min={20}
                          max={150}
                          step={5}
                          formatValue={(v) => `${v}%`}
                          onChange={(pct) =>
                            onUpdate({ ...binding, turnRate: pct / 100 })
                          }
                        />
                      )}
                      <SliderField
                        label="Deadzone"
                        value={Math.round(binding.deadzone * 100)}
                        min={0}
                        max={35}
                        step={1}
                        formatValue={(v) => `${v}%`}
                        onChange={(pct) =>
                          onUpdate({ ...binding, deadzone: pct / 100 })
                        }
                      />
                      <StopModeControl
                        value={binding.stopMode}
                        onChange={(stopMode) =>
                          onUpdate({ ...binding, stopMode })
                        }
                      />
                    </CollapsiblePanel>
                  </Collapsible>
                </>
              )}

              {/* TOGGLE / TWO-POSITION */}
              {binding.type === "toggle" && (
                <>
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-sm font-medium text-foreground">
                        Trigger with
                      </span>
                      <SegmentedControl
                        aria-label="Trigger with"
                        value={binding.inputMode}
                        onValueChange={(val) => {
                          if (
                            val === "single-button" ||
                            val === "two-buttons" ||
                            val === "axis"
                          ) {
                            onUpdate({ ...binding, inputMode: val })
                          }
                        }}
                      >
                        <SegmentedControlIndicator />
                        <SegmentedControlItem value="single-button">
                          1 button
                        </SegmentedControlItem>
                        <SegmentedControlItem value="two-buttons">
                          2 buttons
                        </SegmentedControlItem>
                        <SegmentedControlItem value="axis">
                          Stick
                        </SegmentedControlItem>
                      </SegmentedControl>
                    </div>

                    {binding.inputMode === "single-button" && (
                      <GamepadInputPicker
                        label="Toggle button"
                        value={binding.toggleInput}
                        allowedKinds={["button"]}
                        capturing={isCapturingSlot("toggleInput")}
                        canCapture={canCapture}
                        onStartCapture={() =>
                          onRequestCapture({
                            bindingId: binding.id,
                            slot: "toggleInput",
                            allowedKinds: ["button"],
                            onCaptured: (input) =>
                              onUpdate({ ...binding, toggleInput: input }),
                          })
                        }
                        onCancelCapture={onCancelCapture}
                        onChange={(toggleInput) =>
                          onUpdate({ ...binding, toggleInput })
                        }
                      />
                    )}

                    {binding.inputMode === "two-buttons" && (
                      <>
                        <GamepadInputPicker
                          label="Extend"
                          value={binding.extendedInput}
                          allowedKinds={["button"]}
                          capturing={isCapturingSlot("extendedInput")}
                          canCapture={canCapture}
                          onStartCapture={() =>
                            onRequestCapture({
                              bindingId: binding.id,
                              slot: "extendedInput",
                              allowedKinds: ["button"],
                              onCaptured: (input) =>
                                onUpdate({ ...binding, extendedInput: input }),
                            })
                          }
                          onCancelCapture={onCancelCapture}
                          onChange={(extendedInput) =>
                            onUpdate({ ...binding, extendedInput })
                          }
                        />
                        <GamepadInputPicker
                          label="Collapse"
                          value={binding.collapsedInput}
                          allowedKinds={["button"]}
                          capturing={isCapturingSlot("collapsedInput")}
                          canCapture={canCapture}
                          onStartCapture={() =>
                            onRequestCapture({
                              bindingId: binding.id,
                              slot: "collapsedInput",
                              allowedKinds: ["button"],
                              onCaptured: (input) =>
                                onUpdate({ ...binding, collapsedInput: input }),
                            })
                          }
                          onCancelCapture={onCancelCapture}
                          onChange={(collapsedInput) =>
                            onUpdate({ ...binding, collapsedInput })
                          }
                        />
                      </>
                    )}

                    {binding.inputMode === "axis" && (
                      <GamepadInputPicker
                        label="Stick axis (up = extend, down = collapse)"
                        value={binding.axisInput}
                        allowedKinds={["axis"]}
                        capturing={isCapturingSlot("axisInput")}
                        canCapture={canCapture}
                        onStartCapture={() =>
                          onRequestCapture({
                            bindingId: binding.id,
                            slot: "axisInput",
                            allowedKinds: ["axis"],
                            onCaptured: (input) =>
                              onUpdate({ ...binding, axisInput: input }),
                          })
                        }
                        onCancelCapture={onCancelCapture}
                        onChange={(axisInput) =>
                          onUpdate({ ...binding, axisInput })
                        }
                      />
                    )}
                  </div>

                  <Separator />

                  <MotorSelector
                    label="Motors with rotation sensors"
                    targets={binding.targets}
                    hubs={hubs}
                    devices={devices}
                    onChange={(targets) => onUpdate({ ...binding, targets })}
                  />

                  <Separator />

                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-sm font-medium text-foreground">
                        Stop positions
                      </span>
                      <SegmentedControl
                        aria-label="Stop positions"
                        value={binding.mode}
                        onValueChange={(val) => {
                          if (val === "angle" || val === "stall") {
                            onUpdate({ ...binding, mode: val })
                          }
                        }}
                      >
                        <SegmentedControlIndicator />
                        <SegmentedControlItem value="angle">
                          Exact angles
                        </SegmentedControlItem>
                        <SegmentedControlItem value="stall">
                          Physical stops
                        </SegmentedControlItem>
                      </SegmentedControl>
                    </div>

                    {binding.mode === "angle" && (
                      <div className="grid grid-cols-2 gap-3">
                        <AngleNumberField
                          label="Extended (°)"
                          value={binding.extendedAngle}
                          min={-3600}
                          max={3600}
                          onChange={(extendedAngle) =>
                            onUpdate({ ...binding, extendedAngle })
                          }
                        />
                        <AngleNumberField
                          label="Collapsed (°)"
                          value={binding.collapsedAngle}
                          min={-3600}
                          max={3600}
                          onChange={(collapsedAngle) =>
                            onUpdate({ ...binding, collapsedAngle })
                          }
                        />
                      </div>
                    )}

                    <SliderField
                      label="Speed"
                      value={binding.speed}
                      min={100}
                      max={1100}
                      step={50}
                      formatValue={(v) => `${v}°/s`}
                      onChange={(speed) => onUpdate({ ...binding, speed })}
                    />

                    <StopModeControl
                      value={binding.stopMode}
                      onChange={(stopMode) =>
                        onUpdate({ ...binding, stopMode })
                      }
                    />
                  </div>
                </>
              )}

              {/* STEPPER / GEARBOX */}
              {binding.type === "stepper" && (
                <>
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-sm font-medium text-foreground">
                        Trigger with
                      </span>
                      <SegmentedControl
                        aria-label="Trigger with"
                        value={binding.inputMode}
                        onValueChange={(val) => {
                          if (
                            val === "single-button" ||
                            val === "two-buttons"
                          ) {
                            onUpdate({ ...binding, inputMode: val })
                          }
                        }}
                      >
                        <SegmentedControlIndicator />
                        <SegmentedControlItem value="two-buttons">
                          2 buttons (+ / −)
                        </SegmentedControlItem>
                        <SegmentedControlItem value="single-button">
                          1 button (cycle)
                        </SegmentedControlItem>
                      </SegmentedControl>
                    </div>

                    <GamepadInputPicker
                      label="Step forward"
                      value={binding.stepUpInput}
                      allowedKinds={["button"]}
                      capturing={isCapturingSlot("stepUpInput")}
                      canCapture={canCapture}
                      onStartCapture={() =>
                        onRequestCapture({
                          bindingId: binding.id,
                          slot: "stepUpInput",
                          allowedKinds: ["button"],
                          onCaptured: (input) =>
                            onUpdate({ ...binding, stepUpInput: input }),
                        })
                      }
                      onCancelCapture={onCancelCapture}
                      onChange={(stepUpInput) =>
                        onUpdate({ ...binding, stepUpInput })
                      }
                    />

                    {binding.inputMode === "two-buttons" && (
                      <GamepadInputPicker
                        label="Step backward"
                        value={binding.stepDownInput}
                        allowedKinds={["button"]}
                        capturing={isCapturingSlot("stepDownInput")}
                        canCapture={canCapture}
                        onStartCapture={() =>
                          onRequestCapture({
                            bindingId: binding.id,
                            slot: "stepDownInput",
                            allowedKinds: ["button"],
                            onCaptured: (input) =>
                              onUpdate({ ...binding, stepDownInput: input }),
                          })
                        }
                        onCancelCapture={onCancelCapture}
                        onChange={(stepDownInput) =>
                          onUpdate({ ...binding, stepDownInput })
                        }
                      />
                    )}
                  </div>

                  <Separator />

                  <MotorSelector
                    label="Motors with rotation sensors"
                    targets={binding.targets}
                    hubs={hubs}
                    devices={devices}
                    onChange={(targets) => onUpdate({ ...binding, targets })}
                  />

                  <Separator />

                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-2">
                      <span className="text-sm font-medium text-foreground">
                        Step size
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {STEP_PRESETS.map((deg) => (
                          <Button
                            key={deg}
                            type="button"
                            size="sm"
                            variant={
                              binding.stepAngle === deg ? "default" : "outline"
                            }
                            onClick={() =>
                              onUpdate({ ...binding, stepAngle: deg })
                            }
                          >
                            {deg}°
                          </Button>
                        ))}
                      </div>
                      <AngleNumberField
                        label="Custom angle (°)"
                        value={binding.stepAngle}
                        min={5}
                        max={720}
                        step={5}
                        onChange={(stepAngle) =>
                          onUpdate({ ...binding, stepAngle })
                        }
                      />
                    </div>

                    <SliderField
                      label="Speed"
                      value={binding.speed}
                      min={100}
                      max={1100}
                      step={50}
                      formatValue={(v) => `${v}°/s`}
                      onChange={(speed) => onUpdate({ ...binding, speed })}
                    />

                    <StopModeControl
                      value={binding.stopMode}
                      onChange={(stopMode) =>
                        onUpdate({ ...binding, stopMode })
                      }
                    />
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-border px-5 py-3">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => {
                  onDelete(binding.id)
                  onOpenChange(false)
                }}
              >
                <Trash2Icon className="size-4" />
                Delete
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => onOpenChange(false)}
              >
                Done
              </Button>
            </div>
          </>
        )}
      </DrawerContent>
    </Drawer>
  )
}
