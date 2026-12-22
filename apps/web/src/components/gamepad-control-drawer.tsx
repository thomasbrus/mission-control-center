import { useEffect, useRef, useState } from "react"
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
import { Text } from "@workspace/ui/components/text"
import { cn } from "@workspace/ui/lib/utils"
import {
  AlertTriangleIcon,
  ArrowLeftRightIcon,
  CheckIcon,
  ChevronDownIcon,
  CompassIcon,
  Gamepad2Icon,
  KeyboardIcon,
  PointerIcon,
  XIcon,
} from "lucide-react"

import { createMotorTarget } from "../lib/gamepad/db"
import {
  calibrateServoCenter,
  resolveMotorSpeedDegPerSec,
} from "../lib/gamepad/engine"
import {
  CONTROL_TYPE_META,
  getControlInputSource,
  getControlTargets,
  getMotorTargetKey,
  type ControlInputSource,
  type GamepadControl,
  type MotorTarget,
} from "../lib/gamepad/types"
import { m } from "../paraglide/messages"
import type { GamepadLayout } from "../lib/gamepad/labels"
import type { HubEntry } from "../lib/hub-registry"
import type { CollectedDevices } from "./device-grids"
import type { CaptureRequest } from "./gamepad-drive-provider"
import { GamepadInputPicker } from "./gamepad-input-picker"
import { KeyboardInputPicker } from "./keyboard-input-picker"

const STEP_PRESETS = [45, 90, 180, 360] as const

export interface GamepadControlDrawerProps {
  control: GamepadControl | null
  allControls: readonly GamepadControl[]
  open: boolean
  onOpenChange: (open: boolean) => void
  hubs: readonly HubEntry[]
  devices: CollectedDevices
  activeCapture: CaptureRequest | null
  canCapture: boolean
  gamepadLayout?: GamepadLayout
  onRequestCapture: (req: CaptureRequest) => void
  onCancelCapture: () => void
  onUpdate: (next: GamepadControl) => void
}

function buildUsedMotorsMap(
  allControls: readonly GamepadControl[],
  currentControlId: string,
  oppositeSideTargets?: readonly MotorTarget[]
): Map<string, string[]> {
  const used = new Map<string, string[]>()
  const add = (key: string, label: string) => {
    const list = used.get(key) ?? []
    if (!list.includes(label)) {
      list.push(label)
      used.set(key, list)
    }
  }
  for (const other of allControls) {
    if (other.id === currentControlId || !other.enabled) continue
    const label = other.name || CONTROL_TYPE_META[other.type].label
    for (const target of getControlTargets(other)) {
      add(getMotorTargetKey(target), label)
    }
  }
  if (oppositeSideTargets) {
    for (const target of oppositeSideTargets) {
      add(getMotorTargetKey(target), m.controls_drawer_opposite_side())
    }
  }
  return used
}

function MotorSelector({
  label,
  targets,
  hubs,
  devices,
  usedByOthers,
  controlEnabled = true,
  onChange,
}: {
  label: string
  targets: readonly MotorTarget[]
  hubs: readonly HubEntry[]
  devices: CollectedDevices
  usedByOthers?: ReadonlyMap<string, readonly string[]>
  controlEnabled?: boolean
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
  const motorsByHub = new Map<string, { entry: HubEntry; ports: PortName[] }>()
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
        <Text variant="label">{label}</Text>
        {targets.length > 0 && (
          <Badge
            variant="outline"
            className="font-mono text-xs text-foreground"
          >
            {m.gamepad_drawer_motors_selected({ count: targets.length })}
          </Badge>
        )}
      </div>

      {motorsByHub.size === 0 ? (
        <p className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">
          {m.gamepad_drawer_no_motors()}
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
                <Text
                  variant="label"
                  weight="semibold"
                  className="truncate text-xs"
                >
                  {entry.displayName}
                </Text>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ports.map((port) => {
                  const selected = targets.find(
                    (t) => t.hubId === entry.id && t.port === port
                  )
                  const usedBy = usedByOthers?.get(`${entry.id}:${port}`)
                  const conflicted = Boolean(
                    selected && usedBy && controlEnabled
                  )
                  const motorButton = (
                    <button
                      type="button"
                      onClick={() => toggleMotor(entry, port)}
                      className={cn(
                        "tactile-cap inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-sm font-medium transition-colors",
                        conflicted
                          ? "border-destructive bg-destructive/10 text-foreground"
                          : selected
                            ? "border-primary bg-primary/15 text-foreground"
                            : "border-border bg-card text-foreground hover:bg-secondary",
                        selected && "rounded-r-none border-r-0"
                      )}
                    >
                      <span className="inline-flex size-5 items-center justify-center rounded-sm border border-border bg-secondary font-mono text-xs font-bold text-foreground">
                        {port}
                      </span>
                      {conflicted ? (
                        <AlertTriangleIcon className="size-3.5 text-destructive" />
                      ) : selected ? (
                        <CheckIcon className="size-3.5 text-primary" />
                      ) : usedBy ? (
                        <span
                          aria-hidden="true"
                          className="size-1.5 rounded-full bg-amber-500"
                        />
                      ) : null}
                    </button>
                  )
                  return (
                    <div key={port} className="inline-flex items-center">
                      {usedBy && !selected ? (
                        <Tooltip>
                          <TooltipTrigger render={motorButton} />
                          <TooltipContent side="bottom" align="start">
                            {m.controls_drawer_motor_in_use_tooltip({
                              controls: usedBy.join(", "),
                            })}
                          </TooltipContent>
                        </Tooltip>
                      ) : (
                        motorButton
                      )}
                      {selected && (
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <button
                                type="button"
                                aria-label={m.gamepad_drawer_reverse_direction()}
                                aria-pressed={selected.inverted}
                                onClick={() => toggleInvert(selected.id)}
                                className={cn(
                                  "tactile-cap inline-flex h-8 items-center justify-center rounded-r-md border px-2 transition-colors",
                                  selected.inverted
                                    ? conflicted
                                      ? "text-destructive-foreground border-destructive bg-destructive"
                                      : "border-primary bg-primary text-primary-foreground"
                                    : conflicted
                                      ? "border-destructive bg-card text-foreground hover:bg-secondary"
                                      : "border-primary bg-card text-foreground hover:bg-secondary"
                                )}
                              />
                            }
                          >
                            <ArrowLeftRightIcon className="size-3.5" />
                          </TooltipTrigger>
                          <TooltipContent side="bottom" align="end">
                            {selected.inverted
                              ? m.gamepad_drawer_reversed()
                              : m.gamepad_drawer_reverse_direction()}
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

      {controlEnabled &&
        usedByOthers &&
        targets
          .filter((t) => usedByOthers.has(getMotorTargetKey(t)))
          .map((t) => (
            <Text key={t.id} variant="body" tone="destructive">
              {m.controls_drawer_motor_conflict_hint({
                port: t.port,
                controls: usedByOthers.get(getMotorTargetKey(t))!.join(", "),
              })}
            </Text>
          ))}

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
                {m.common_offline()}
              </Badge>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      className="size-5"
                      aria-label={m.gamepad_drawer_remove_motor_aria()}
                      onClick={() =>
                        onChange(targets.filter((t) => t.id !== target.id))
                      }
                    />
                  }
                >
                  <XIcon className="size-3" />
                </TooltipTrigger>
                <TooltipContent>{m.common_remove()}</TooltipContent>
              </Tooltip>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function formatResolvedSpeedHint(
  percent: number,
  targets: readonly MotorTarget[],
  hubs: readonly HubEntry[]
): string | undefined {
  const hubsById = new Map(hubs.map((h) => [h.id, h]))
  const resolved: {
    hubId: string
    hubName: string
    port: PortName
    degPerSec: number
  }[] = []
  const seen = new Set<string>()

  for (const target of targets) {
    const key = `${target.hubId}:${target.port}`
    if (seen.has(key)) continue
    seen.add(key)
    const hub = hubsById.get(target.hubId)
    if (!hub || hub.snapshot.connectionState !== "connected") continue
    const limits = hub.snapshot.motors[target.port]?.limits
    if (!limits?.speed) continue
    resolved.push({
      hubId: target.hubId,
      hubName: hub.displayName,
      port: target.port,
      degPerSec: resolveMotorSpeedDegPerSec(percent, limits.speed),
    })
  }

  if (resolved.length === 0) return undefined

  const uniqueSpeeds = new Set(resolved.map((r) => r.degPerSec))
  if (uniqueSpeeds.size === 1) {
    return `${resolved[0]!.degPerSec}°/s`
  }

  const multiHub = new Set(resolved.map((r) => r.hubId)).size > 1
  return resolved
    .map((r) =>
      multiHub
        ? `${r.hubName} ${r.port}: ${r.degPerSec}°/s`
        : `${m.common_port({ port: r.port })}: ${r.degPerSec}°/s`
    )
    .join(" · ")
}

function SliderField({
  label,
  value,
  min,
  max,
  step = 1,
  formatValue,
  description,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  formatValue: (v: number) => string
  description?: string
  onChange: (v: number) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <Text variant="label">{label}</Text>
        <Text variant="mono" weight="semibold">
          {formatValue(value)}
        </Text>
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
      {description && (
        <Text tone="muted" className="tabular-nums">
          {description}
        </Text>
      )}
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
      <Text variant="label">{label}</Text>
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
      <Text variant="label">{m.gamepad_drawer_when_released()}</Text>
      <SegmentedControl
        aria-label={m.gamepad_drawer_when_released()}
        value={value}
        onValueChange={(val) => {
          if (val === "brake" || val === "coast" || val === "hold") {
            onChange(val)
          }
        }}
      >
        <SegmentedControlIndicator />
        <SegmentedControlItem value="brake">
          {m.common_brake()}
        </SegmentedControlItem>
        <SegmentedControlItem value="coast">
          {m.common_coast()}
        </SegmentedControlItem>
        <SegmentedControlItem value="hold">
          {m.common_hold()}
        </SegmentedControlItem>
      </SegmentedControl>
    </div>
  )
}

export function GamepadControlDrawer({
  control,
  allControls,
  open,
  onOpenChange,
  hubs,
  devices,
  activeCapture,
  canCapture,
  gamepadLayout,
  onRequestCapture,
  onCancelCapture,
  onUpdate,
}: GamepadControlDrawerProps) {
  const [fineTuningOpen, setFineTuningOpen] = useState(false)
  const [calibrating, setCalibrating] = useState(false)
  const [calibrationNote, setCalibrationNote] = useState<string | null>(null)
  const [draft, setDraft] = useState<GamepadControl | null>(null)
  const snapshotKeyRef = useRef<string | null>(null)

  useEffect(() => {
    if (!open || !control) {
      setDraft(null)
      snapshotKeyRef.current = null
      return
    }
    if (snapshotKeyRef.current !== control.id) {
      setDraft(structuredClone(control))
      snapshotKeyRef.current = control.id
    }
  }, [open, control])

  const activeDraft =
    draft && control && draft.id === control.id ? draft : control

  function updateDraft(updater: (prev: GamepadControl) => GamepadControl) {
    setDraft((prev) => {
      const base = prev ?? (control ? structuredClone(control) : null)
      return base ? updater(base) : null
    })
  }

  function handleCancel() {
    onCancelCapture()
    setCalibrationNote(null)
    setDraft(null)
    snapshotKeyRef.current = null
    onOpenChange(false)
  }

  function handleSave() {
    if (activeDraft) {
      onUpdate(activeDraft)
    }
    onCancelCapture()
    setCalibrationNote(null)
    setDraft(null)
    snapshotKeyRef.current = null
    onOpenChange(false)
  }

  function switchInputSource(nextSource: ControlInputSource) {
    onCancelCapture()
    updateDraft((prev) => {
      if (nextSource === "keyboard") {
        switch (prev.type) {
          case "speed":
            return {
              ...prev,
              inputSource: nextSource,
              curve: "exponential",
              stopMode: "coast",
              keyboardPositive: prev.keyboardPositive ?? { code: "KeyW" },
              keyboardNegative: prev.keyboardNegative ?? { code: "KeyS" },
            }
          case "servo":
            return {
              ...prev,
              inputSource: nextSource,
              keyboardNegative: prev.keyboardNegative ?? { code: "KeyA" },
              keyboardPositive: prev.keyboardPositive ?? { code: "KeyD" },
            }
          case "differential":
            return {
              ...prev,
              inputSource: nextSource,
              curve: "exponential",
              stopMode: "coast",
              keyboardForward: prev.keyboardForward ?? { code: "KeyW" },
              keyboardBackward: prev.keyboardBackward ?? { code: "KeyS" },
              keyboardTurnLeft: prev.keyboardTurnLeft ?? { code: "KeyA" },
              keyboardTurnRight: prev.keyboardTurnRight ?? { code: "KeyD" },
              keyboardLeftForward: prev.keyboardLeftForward ?? { code: "KeyW" },
              keyboardLeftBackward: prev.keyboardLeftBackward ?? {
                code: "KeyS",
              },
              keyboardRightForward: prev.keyboardRightForward ?? {
                code: "ArrowUp",
              },
              keyboardRightBackward: prev.keyboardRightBackward ?? {
                code: "ArrowDown",
              },
            }
          case "two-position":
            return {
              ...prev,
              inputSource: nextSource,
              inputMode:
                prev.inputMode === "axis" ? "single-button" : prev.inputMode,
              keyboardToggle: prev.keyboardToggle ?? { code: "Space" },
              keyboardExtended: prev.keyboardExtended ?? { code: "KeyE" },
              keyboardCollapsed: prev.keyboardCollapsed ?? { code: "KeyQ" },
            }
          case "stepper":
            return {
              ...prev,
              inputSource: nextSource,
              keyboardStepUp: prev.keyboardStepUp ?? { code: "KeyE" },
              keyboardStepDown: prev.keyboardStepDown ?? { code: "KeyQ" },
            }
        }
      }
      if (
        nextSource === "on-screen" &&
        prev.type === "two-position" &&
        prev.inputMode === "axis"
      ) {
        return {
          ...prev,
          inputSource: nextSource,
          inputMode: "single-button",
        }
      }
      return { ...prev, inputSource: nextSource }
    })
  }

  const activeInputSource = activeDraft
    ? getControlInputSource(activeDraft)
    : "gamepad"

  const isCapturingSlot = (slot: string) =>
    activeDraft !== null &&
    activeCapture?.controlId === activeDraft.id &&
    activeCapture.slot === slot

  async function handleCalibrateServo() {
    if (
      !activeDraft ||
      activeDraft.type !== "servo" ||
      activeDraft.targets.length === 0
    ) {
      return
    }
    const first = activeDraft.targets[0]!
    const hubEntry = hubs.find(
      (h) => h.id === first.hubId && h.snapshot.connectionState === "connected"
    )
    if (!hubEntry) {
      setCalibrationNote(m.gamepad_drawer_calibrate_offline())
      return
    }
    setCalibrating(true)
    setCalibrationNote(null)
    try {
      const { halfRange } = await calibrateServoCenter(
        hubEntry.hub.motor(first.port)
      )
      const suggested = Math.max(15, Math.min(180, halfRange - 5))
      updateDraft((prev) =>
        prev.type === "servo"
          ? {
              ...prev,
              maxAngle: suggested,
              centerOffset: 0,
            }
          : prev
      )
      setCalibrationNote(
        m.gamepad_drawer_calibrate_success({ halfRange, suggested })
      )
    } catch {
      setCalibrationNote(m.gamepad_drawer_calibrate_interrupted())
    } finally {
      setCalibrating(false)
    }
  }

  return (
    <Drawer
      side="right"
      open={open && activeDraft !== null}
      onOpenChange={(next) => {
        if (!next) {
          handleCancel()
        } else {
          onOpenChange(true)
        }
      }}
    >
      <DrawerBackdrop />
      <DrawerContent>
        {activeDraft && (
          <>
            <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex items-center gap-2">
                  <DrawerTitle className="truncate">
                    {m.gamepad_drawer_title()}
                  </DrawerTitle>
                  <Badge variant="secondary">
                    {CONTROL_TYPE_META[activeDraft.type].label}
                  </Badge>
                </div>
                <DrawerDescription>
                  {CONTROL_TYPE_META[activeDraft.type].description}
                </DrawerDescription>
              </div>
              <DrawerClose
                render={
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={m.common_close()}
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
                  <Text variant="label">{m.gamepad_drawer_name_label()}</Text>
                  <Input
                    aria-label={m.gamepad_drawer_name_aria()}
                    value={activeDraft.name}
                    onChange={(e) =>
                      setDraft({ ...activeDraft, name: e.target.value })
                    }
                  />
                </div>
                <label className="flex h-9 shrink-0 items-center gap-2 text-sm text-foreground">
                  <Switch
                    checked={activeDraft.enabled}
                    onCheckedChange={(checked) =>
                      setDraft({ ...activeDraft, enabled: Boolean(checked) })
                    }
                  />
                  {m.gamepad_drawer_active_label()}
                </label>
              </div>

              <Separator />

              {/* Input source selector */}
              <div className="flex flex-col gap-1.5">
                <Text variant="label">{m.controls_source_label()}</Text>
                <SegmentedControl
                  aria-label={m.controls_source_label()}
                  value={activeInputSource}
                  onValueChange={(val) => {
                    if (
                      val === "gamepad" ||
                      val === "keyboard" ||
                      val === "on-screen"
                    ) {
                      switchInputSource(val)
                    }
                  }}
                >
                  <SegmentedControlIndicator />
                  <SegmentedControlItem value="gamepad">
                    <Gamepad2Icon className="size-3.5" />
                    {m.controls_source_gamepad()}
                  </SegmentedControlItem>
                  <SegmentedControlItem value="keyboard">
                    <KeyboardIcon className="size-3.5" />
                    {m.controls_source_keyboard()}
                  </SegmentedControlItem>
                  <SegmentedControlItem value="on-screen">
                    <PointerIcon className="size-3.5" />
                    {m.controls_source_on_screen()}
                  </SegmentedControlItem>
                </SegmentedControl>
              </div>

              {/* SPEED */}
              {activeDraft.type === "speed" && (
                <>
                  {activeInputSource === "gamepad" && (
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-col gap-1.5">
                        <Text variant="label">
                          {m.gamepad_drawer_control_with()}
                        </Text>
                        <SegmentedControl
                          aria-label={m.gamepad_drawer_control_with()}
                          value={activeDraft.inputMode}
                          onValueChange={(val) => {
                            if (
                              val === "axis" ||
                              val === "triggers" ||
                              val === "buttons"
                            ) {
                              setDraft({ ...activeDraft, inputMode: val })
                            }
                          }}
                        >
                          <SegmentedControlIndicator />
                          <SegmentedControlItem value="triggers">
                            {m.gamepad_drawer_triggers()}
                          </SegmentedControlItem>
                          <SegmentedControlItem value="axis">
                            {m.gamepad_drawer_stick()}
                          </SegmentedControlItem>
                          <SegmentedControlItem value="buttons">
                            {m.gamepad_drawer_buttons()}
                          </SegmentedControlItem>
                        </SegmentedControl>
                      </div>

                      {activeDraft.inputMode === "axis" ? (
                        <GamepadInputPicker
                          layout={gamepadLayout}
                          label={m.gamepad_drawer_stick_axis()}
                          value={activeDraft.axisInput}
                          allowedKinds={["axis"]}
                          capturing={isCapturingSlot("axisInput")}
                          canCapture={canCapture}
                          onStartCapture={() =>
                            onRequestCapture({
                              source: "gamepad",
                              controlId: activeDraft.id,
                              slot: "axisInput",
                              allowedKinds: ["axis"],
                              onCaptured: (input) =>
                                updateDraft((prev) =>
                                  prev.type === "speed"
                                    ? { ...prev, axisInput: input }
                                    : prev
                                ),
                            })
                          }
                          onCancelCapture={onCancelCapture}
                          onChange={(axisInput) =>
                            setDraft({ ...activeDraft, axisInput })
                          }
                        />
                      ) : (
                        <div className="flex flex-col gap-3">
                          <GamepadInputPicker
                            layout={gamepadLayout}
                            label={m.gamepad_drawer_forward()}
                            value={activeDraft.positiveInput}
                            allowedKinds={["button"]}
                            capturing={isCapturingSlot("positiveInput")}
                            canCapture={canCapture}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "gamepad",
                                controlId: activeDraft.id,
                                slot: "positiveInput",
                                allowedKinds: ["button"],
                                onCaptured: (input) =>
                                  updateDraft((prev) =>
                                    prev.type === "speed"
                                      ? { ...prev, positiveInput: input }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(positiveInput) =>
                              setDraft({ ...activeDraft, positiveInput })
                            }
                          />
                          <GamepadInputPicker
                            layout={gamepadLayout}
                            label={m.gamepad_drawer_reverse()}
                            value={activeDraft.negativeInput}
                            allowedKinds={["button"]}
                            capturing={isCapturingSlot("negativeInput")}
                            canCapture={canCapture}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "gamepad",
                                controlId: activeDraft.id,
                                slot: "negativeInput",
                                allowedKinds: ["button"],
                                onCaptured: (input) =>
                                  updateDraft((prev) =>
                                    prev.type === "speed"
                                      ? { ...prev, negativeInput: input }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(negativeInput) =>
                              setDraft({ ...activeDraft, negativeInput })
                            }
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {activeInputSource === "keyboard" && (
                    <div className="flex flex-col gap-3">
                      <KeyboardInputPicker
                        label={m.gamepad_drawer_forward()}
                        value={activeDraft.keyboardPositive}
                        capturing={isCapturingSlot("keyboardPositive")}
                        onStartCapture={() =>
                          onRequestCapture({
                            source: "keyboard",
                            controlId: activeDraft.id,
                            slot: "keyboardPositive",
                            onCaptured: (binding) =>
                              updateDraft((prev) =>
                                prev.type === "speed"
                                  ? { ...prev, keyboardPositive: binding }
                                  : prev
                              ),
                          })
                        }
                        onCancelCapture={onCancelCapture}
                        onChange={(keyboardPositive) =>
                          setDraft({ ...activeDraft, keyboardPositive })
                        }
                      />
                      <KeyboardInputPicker
                        label={m.gamepad_drawer_reverse()}
                        value={activeDraft.keyboardNegative}
                        capturing={isCapturingSlot("keyboardNegative")}
                        onStartCapture={() =>
                          onRequestCapture({
                            source: "keyboard",
                            controlId: activeDraft.id,
                            slot: "keyboardNegative",
                            onCaptured: (binding) =>
                              updateDraft((prev) =>
                                prev.type === "speed"
                                  ? { ...prev, keyboardNegative: binding }
                                  : prev
                              ),
                          })
                        }
                        onCancelCapture={onCancelCapture}
                        onChange={(keyboardNegative) =>
                          setDraft({ ...activeDraft, keyboardNegative })
                        }
                      />
                    </div>
                  )}

                  {activeInputSource === "on-screen" && (
                    <Text tone="muted">
                      {m.controls_on_screen_speed_hint()}
                    </Text>
                  )}

                  <Separator />

                  <MotorSelector
                    label={m.gamepad_drawer_motors()}
                    targets={activeDraft.targets}
                    hubs={hubs}
                    devices={devices}
                    usedByOthers={buildUsedMotorsMap(
                      allControls,
                      activeDraft.id
                    )}
                    controlEnabled={activeDraft.enabled}
                    onChange={(targets) =>
                      setDraft({ ...activeDraft, targets })
                    }
                  />

                  <Separator />

                  <SliderField
                    label={
                      activeDraft.controlMode === "dc"
                        ? m.gamepad_drawer_max_power()
                        : m.gamepad_drawer_max_speed()
                    }
                    value={activeDraft.maxSpeed}
                    min={10}
                    max={100}
                    step={5}
                    formatValue={(v) => `${v}%`}
                    description={
                      activeDraft.controlMode === "speed"
                        ? formatResolvedSpeedHint(
                            activeDraft.maxSpeed,
                            activeDraft.targets,
                            hubs
                          )
                        : undefined
                    }
                    onChange={(maxSpeed) =>
                      setDraft({ ...activeDraft, maxSpeed })
                    }
                  />

                  <Collapsible
                    open={fineTuningOpen}
                    onOpenChange={setFineTuningOpen}
                  >
                    <CollapsibleTrigger className="flex w-full items-center justify-between rounded-md bg-secondary/50 px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary">
                      {m.gamepad_drawer_fine_tuning()}
                      <ChevronDownIcon
                        className={cn(
                          "size-4 transition-transform",
                          fineTuningOpen && "rotate-180"
                        )}
                      />
                    </CollapsibleTrigger>
                    <CollapsiblePanel className="mt-3 flex flex-col gap-4 rounded-md border border-border p-3">
                      {activeInputSource === "gamepad" && (
                        <SliderField
                          label={m.gamepad_drawer_deadzone()}
                          value={Math.round(activeDraft.deadzone * 100)}
                          min={0}
                          max={35}
                          step={1}
                          formatValue={(v) => `${v}%`}
                          onChange={(pct) =>
                            setDraft({ ...activeDraft, deadzone: pct / 100 })
                          }
                        />
                      )}

                      <div className="flex flex-col gap-1.5">
                        <Text variant="label">
                          {m.gamepad_drawer_response_feel()}
                        </Text>
                        <SegmentedControl
                          aria-label={m.gamepad_drawer_response_feel()}
                          value={activeDraft.curve}
                          onValueChange={(val) => {
                            if (val === "linear" || val === "exponential") {
                              setDraft({ ...activeDraft, curve: val })
                            }
                          }}
                        >
                          <SegmentedControlIndicator />
                          <SegmentedControlItem value="linear">
                            {m.gamepad_drawer_response_linear()}
                          </SegmentedControlItem>
                          <SegmentedControlItem value="exponential">
                            {m.gamepad_drawer_response_smooth()}
                          </SegmentedControlItem>
                        </SegmentedControl>
                      </div>

                      <StopModeControl
                        value={activeDraft.stopMode}
                        onChange={(stopMode) =>
                          setDraft({ ...activeDraft, stopMode })
                        }
                      />

                      <div className="flex flex-col gap-1.5">
                        <Text variant="label">
                          {m.gamepad_drawer_motor_control()}
                        </Text>
                        <SegmentedControl
                          aria-label={m.gamepad_drawer_motor_control()}
                          value={activeDraft.controlMode}
                          onValueChange={(val) => {
                            if (val === "speed" || val === "dc") {
                              setDraft({
                                ...activeDraft,
                                controlMode: val,
                              })
                            }
                          }}
                        >
                          <SegmentedControlIndicator />
                          <SegmentedControlItem value="speed">
                            {m.gamepad_drawer_speed()}
                          </SegmentedControlItem>
                          <SegmentedControlItem value="dc">
                            {m.gamepad_drawer_motor_control_dc()}
                          </SegmentedControlItem>
                        </SegmentedControl>
                        <Text tone="muted">
                          {m.gamepad_drawer_motor_control_dc_hint()}
                        </Text>
                      </div>
                    </CollapsiblePanel>
                  </Collapsible>
                </>
              )}

              {/* SERVO / STEERING */}
              {activeDraft.type === "servo" && (
                <>
                  {activeInputSource === "gamepad" && (
                    <GamepadInputPicker
                      layout={gamepadLayout}
                      label={m.gamepad_drawer_steering_stick()}
                      value={activeDraft.axisInput}
                      allowedKinds={["axis"]}
                      capturing={isCapturingSlot("axisInput")}
                      canCapture={canCapture}
                      onStartCapture={() =>
                        onRequestCapture({
                          source: "gamepad",
                          controlId: activeDraft.id,
                          slot: "axisInput",
                          allowedKinds: ["axis"],
                          onCaptured: (input) =>
                            updateDraft((prev) =>
                              prev.type === "servo"
                                ? { ...prev, axisInput: input }
                                : prev
                            ),
                        })
                      }
                      onCancelCapture={onCancelCapture}
                      onChange={(axisInput) =>
                        setDraft({ ...activeDraft, axisInput })
                      }
                    />
                  )}

                  {activeInputSource === "keyboard" && (
                    <div className="flex flex-col gap-3">
                      <KeyboardInputPicker
                        label={m.controls_keyboard_steer_left()}
                        value={activeDraft.keyboardNegative}
                        capturing={isCapturingSlot("keyboardNegative")}
                        onStartCapture={() =>
                          onRequestCapture({
                            source: "keyboard",
                            controlId: activeDraft.id,
                            slot: "keyboardNegative",
                            onCaptured: (binding) =>
                              updateDraft((prev) =>
                                prev.type === "servo"
                                  ? { ...prev, keyboardNegative: binding }
                                  : prev
                              ),
                          })
                        }
                        onCancelCapture={onCancelCapture}
                        onChange={(keyboardNegative) =>
                          setDraft({ ...activeDraft, keyboardNegative })
                        }
                      />
                      <KeyboardInputPicker
                        label={m.controls_keyboard_steer_right()}
                        value={activeDraft.keyboardPositive}
                        capturing={isCapturingSlot("keyboardPositive")}
                        onStartCapture={() =>
                          onRequestCapture({
                            source: "keyboard",
                            controlId: activeDraft.id,
                            slot: "keyboardPositive",
                            onCaptured: (binding) =>
                              updateDraft((prev) =>
                                prev.type === "servo"
                                  ? { ...prev, keyboardPositive: binding }
                                  : prev
                              ),
                          })
                        }
                        onCancelCapture={onCancelCapture}
                        onChange={(keyboardPositive) =>
                          setDraft({ ...activeDraft, keyboardPositive })
                        }
                      />
                    </div>
                  )}

                  {activeInputSource === "on-screen" && (
                    <Text tone="muted">
                      {m.controls_on_screen_servo_hint()}
                    </Text>
                  )}

                  <Separator />

                  <MotorSelector
                    label={m.gamepad_drawer_motors_with_rotation_sensors()}
                    targets={activeDraft.targets}
                    hubs={hubs}
                    devices={devices}
                    usedByOthers={buildUsedMotorsMap(
                      allControls,
                      activeDraft.id
                    )}
                    controlEnabled={activeDraft.enabled}
                    onChange={(targets) =>
                      setDraft({ ...activeDraft, targets })
                    }
                  />

                  <Separator />

                  <SliderField
                    label={m.gamepad_drawer_steering_range()}
                    value={activeDraft.maxAngle}
                    min={15}
                    max={180}
                    step={5}
                    formatValue={(v) => `±${v}°`}
                    onChange={(maxAngle) =>
                      setDraft({ ...activeDraft, maxAngle })
                    }
                  />

                  <div className="flex flex-col gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={calibrating || activeDraft.targets.length === 0}
                      onClick={() => void handleCalibrateServo()}
                    >
                      <CompassIcon className="size-4" />
                      {calibrating
                        ? m.gamepad_drawer_calibrating()
                        : m.gamepad_drawer_auto_center()}
                    </Button>
                    {calibrationNote && (
                      <Text tone="muted">{calibrationNote}</Text>
                    )}
                  </div>

                  <Collapsible
                    open={fineTuningOpen}
                    onOpenChange={setFineTuningOpen}
                  >
                    <CollapsibleTrigger className="flex w-full items-center justify-between rounded-md bg-secondary/50 px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary">
                      {m.gamepad_drawer_fine_tuning()}
                      <ChevronDownIcon
                        className={cn(
                          "size-4 transition-transform",
                          fineTuningOpen && "rotate-180"
                        )}
                      />
                    </CollapsibleTrigger>
                    <CollapsiblePanel className="mt-3 flex flex-col gap-4 rounded-md border border-border p-3">
                      <SliderField
                        label={m.gamepad_drawer_center_trim()}
                        value={activeDraft.centerOffset}
                        min={-45}
                        max={45}
                        step={1}
                        formatValue={(v) => `${v > 0 ? "+" : ""}${v}°`}
                        onChange={(centerOffset) =>
                          setDraft({ ...activeDraft, centerOffset })
                        }
                      />
                      {activeInputSource === "gamepad" && (
                        <SliderField
                          label={m.gamepad_drawer_deadzone()}
                          value={Math.round(activeDraft.deadzone * 100)}
                          min={0}
                          max={35}
                          step={1}
                          formatValue={(v) => `${v}%`}
                          onChange={(pct) =>
                            setDraft({ ...activeDraft, deadzone: pct / 100 })
                          }
                        />
                      )}
                    </CollapsiblePanel>
                  </Collapsible>
                </>
              )}

              {/* DIFFERENTIAL / TANK */}
              {activeDraft.type === "differential" && (
                <>
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1.5">
                      <Text variant="label">
                        {m.gamepad_drawer_steering_style()}
                      </Text>
                      <SegmentedControl
                        aria-label={m.gamepad_drawer_steering_style()}
                        value={activeDraft.driveStyle}
                        onValueChange={(val) => {
                          if (val === "arcade" || val === "tank") {
                            setDraft({ ...activeDraft, driveStyle: val })
                          }
                        }}
                      >
                        <SegmentedControlIndicator />
                        <SegmentedControlItem value="arcade">
                          {m.gamepad_drawer_style_arcade()}
                        </SegmentedControlItem>
                        <SegmentedControlItem value="tank">
                          {m.gamepad_drawer_style_tank()}
                        </SegmentedControlItem>
                      </SegmentedControl>
                    </div>

                    {activeInputSource === "gamepad" &&
                      (activeDraft.driveStyle === "arcade" ? (
                        <>
                          <GamepadInputPicker
                            layout={gamepadLayout}
                            label={m.gamepad_drawer_forward_reverse()}
                            value={activeDraft.throttleInput}
                            allowedKinds={["axis", "button"]}
                            capturing={isCapturingSlot("throttleInput")}
                            canCapture={canCapture}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "gamepad",
                                controlId: activeDraft.id,
                                slot: "throttleInput",
                                allowedKinds: ["axis", "button"],
                                onCaptured: (input) =>
                                  updateDraft((prev) =>
                                    prev.type === "differential"
                                      ? { ...prev, throttleInput: input }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(throttleInput) =>
                              setDraft({ ...activeDraft, throttleInput })
                            }
                          />
                          <GamepadInputPicker
                            layout={gamepadLayout}
                            label={m.gamepad_drawer_turn_left_right()}
                            value={activeDraft.turnInput}
                            allowedKinds={["axis"]}
                            capturing={isCapturingSlot("turnInput")}
                            canCapture={canCapture}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "gamepad",
                                controlId: activeDraft.id,
                                slot: "turnInput",
                                allowedKinds: ["axis"],
                                onCaptured: (input) =>
                                  updateDraft((prev) =>
                                    prev.type === "differential"
                                      ? { ...prev, turnInput: input }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(turnInput) =>
                              setDraft({ ...activeDraft, turnInput })
                            }
                          />
                        </>
                      ) : (
                        <>
                          <GamepadInputPicker
                            layout={gamepadLayout}
                            label={m.gamepad_drawer_left_side_input()}
                            value={activeDraft.leftInput}
                            allowedKinds={["axis", "button"]}
                            capturing={isCapturingSlot("leftInput")}
                            canCapture={canCapture}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "gamepad",
                                controlId: activeDraft.id,
                                slot: "leftInput",
                                allowedKinds: ["axis", "button"],
                                onCaptured: (input) =>
                                  updateDraft((prev) =>
                                    prev.type === "differential"
                                      ? { ...prev, leftInput: input }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(leftInput) =>
                              setDraft({ ...activeDraft, leftInput })
                            }
                          />
                          <GamepadInputPicker
                            layout={gamepadLayout}
                            label={m.gamepad_drawer_right_side_input()}
                            value={activeDraft.rightInput}
                            allowedKinds={["axis", "button"]}
                            capturing={isCapturingSlot("rightInput")}
                            canCapture={canCapture}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "gamepad",
                                controlId: activeDraft.id,
                                slot: "rightInput",
                                allowedKinds: ["axis", "button"],
                                onCaptured: (input) =>
                                  updateDraft((prev) =>
                                    prev.type === "differential"
                                      ? { ...prev, rightInput: input }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(rightInput) =>
                              setDraft({ ...activeDraft, rightInput })
                            }
                          />
                        </>
                      ))}

                    {activeInputSource === "keyboard" &&
                      (activeDraft.driveStyle === "arcade" ? (
                        <div className="flex flex-col gap-3">
                          <KeyboardInputPicker
                            label={m.gamepad_drawer_forward()}
                            value={activeDraft.keyboardForward}
                            capturing={isCapturingSlot("keyboardForward")}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "keyboard",
                                controlId: activeDraft.id,
                                slot: "keyboardForward",
                                onCaptured: (binding) =>
                                  updateDraft((prev) =>
                                    prev.type === "differential"
                                      ? { ...prev, keyboardForward: binding }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(keyboardForward) =>
                              setDraft({ ...activeDraft, keyboardForward })
                            }
                          />
                          <KeyboardInputPicker
                            label={m.gamepad_drawer_reverse()}
                            value={activeDraft.keyboardBackward}
                            capturing={isCapturingSlot("keyboardBackward")}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "keyboard",
                                controlId: activeDraft.id,
                                slot: "keyboardBackward",
                                onCaptured: (binding) =>
                                  updateDraft((prev) =>
                                    prev.type === "differential"
                                      ? { ...prev, keyboardBackward: binding }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(keyboardBackward) =>
                              setDraft({ ...activeDraft, keyboardBackward })
                            }
                          />
                          <KeyboardInputPicker
                            label={m.controls_keyboard_turn_left()}
                            value={activeDraft.keyboardTurnLeft}
                            capturing={isCapturingSlot("keyboardTurnLeft")}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "keyboard",
                                controlId: activeDraft.id,
                                slot: "keyboardTurnLeft",
                                onCaptured: (binding) =>
                                  updateDraft((prev) =>
                                    prev.type === "differential"
                                      ? { ...prev, keyboardTurnLeft: binding }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(keyboardTurnLeft) =>
                              setDraft({ ...activeDraft, keyboardTurnLeft })
                            }
                          />
                          <KeyboardInputPicker
                            label={m.controls_keyboard_turn_right()}
                            value={activeDraft.keyboardTurnRight}
                            capturing={isCapturingSlot("keyboardTurnRight")}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "keyboard",
                                controlId: activeDraft.id,
                                slot: "keyboardTurnRight",
                                onCaptured: (binding) =>
                                  updateDraft((prev) =>
                                    prev.type === "differential"
                                      ? { ...prev, keyboardTurnRight: binding }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(keyboardTurnRight) =>
                              setDraft({ ...activeDraft, keyboardTurnRight })
                            }
                          />
                        </div>
                      ) : (
                        <div className="flex flex-col gap-3">
                          <KeyboardInputPicker
                            label={m.controls_keyboard_left_forward()}
                            value={activeDraft.keyboardLeftForward}
                            capturing={isCapturingSlot("keyboardLeftForward")}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "keyboard",
                                controlId: activeDraft.id,
                                slot: "keyboardLeftForward",
                                onCaptured: (binding) =>
                                  updateDraft((prev) =>
                                    prev.type === "differential"
                                      ? {
                                          ...prev,
                                          keyboardLeftForward: binding,
                                        }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(keyboardLeftForward) =>
                              setDraft({ ...activeDraft, keyboardLeftForward })
                            }
                          />
                          <KeyboardInputPicker
                            label={m.controls_keyboard_left_reverse()}
                            value={activeDraft.keyboardLeftBackward}
                            capturing={isCapturingSlot("keyboardLeftBackward")}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "keyboard",
                                controlId: activeDraft.id,
                                slot: "keyboardLeftBackward",
                                onCaptured: (binding) =>
                                  updateDraft((prev) =>
                                    prev.type === "differential"
                                      ? {
                                          ...prev,
                                          keyboardLeftBackward: binding,
                                        }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(keyboardLeftBackward) =>
                              setDraft({ ...activeDraft, keyboardLeftBackward })
                            }
                          />
                          <KeyboardInputPicker
                            label={m.controls_keyboard_right_forward()}
                            value={activeDraft.keyboardRightForward}
                            capturing={isCapturingSlot("keyboardRightForward")}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "keyboard",
                                controlId: activeDraft.id,
                                slot: "keyboardRightForward",
                                onCaptured: (binding) =>
                                  updateDraft((prev) =>
                                    prev.type === "differential"
                                      ? {
                                          ...prev,
                                          keyboardRightForward: binding,
                                        }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(keyboardRightForward) =>
                              setDraft({ ...activeDraft, keyboardRightForward })
                            }
                          />
                          <KeyboardInputPicker
                            label={m.controls_keyboard_right_reverse()}
                            value={activeDraft.keyboardRightBackward}
                            capturing={isCapturingSlot("keyboardRightBackward")}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "keyboard",
                                controlId: activeDraft.id,
                                slot: "keyboardRightBackward",
                                onCaptured: (binding) =>
                                  updateDraft((prev) =>
                                    prev.type === "differential"
                                      ? {
                                          ...prev,
                                          keyboardRightBackward: binding,
                                        }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(keyboardRightBackward) =>
                              setDraft({
                                ...activeDraft,
                                keyboardRightBackward,
                              })
                            }
                          />
                        </div>
                      ))}

                    {activeInputSource === "on-screen" && (
                      <Text tone="muted">
                        {activeDraft.driveStyle === "arcade"
                          ? m.controls_on_screen_differential_arcade_hint()
                          : m.controls_on_screen_differential_tank_hint()}
                      </Text>
                    )}
                  </div>

                  <Separator />

                  <MotorSelector
                    label={m.gamepad_drawer_left_motors()}
                    targets={activeDraft.leftTargets}
                    hubs={hubs}
                    devices={devices}
                    usedByOthers={buildUsedMotorsMap(
                      allControls,
                      activeDraft.id,
                      activeDraft.rightTargets
                    )}
                    controlEnabled={activeDraft.enabled}
                    onChange={(leftTargets) =>
                      setDraft({ ...activeDraft, leftTargets })
                    }
                  />

                  <MotorSelector
                    label={m.gamepad_drawer_right_motors()}
                    targets={activeDraft.rightTargets}
                    hubs={hubs}
                    devices={devices}
                    usedByOthers={buildUsedMotorsMap(
                      allControls,
                      activeDraft.id,
                      activeDraft.leftTargets
                    )}
                    controlEnabled={activeDraft.enabled}
                    onChange={(rightTargets) =>
                      setDraft({ ...activeDraft, rightTargets })
                    }
                  />

                  <Separator />

                  <SliderField
                    label={m.gamepad_drawer_max_speed()}
                    value={activeDraft.maxSpeed}
                    min={10}
                    max={100}
                    step={5}
                    formatValue={(v) => `${v}%`}
                    description={formatResolvedSpeedHint(
                      activeDraft.maxSpeed,
                      [...activeDraft.leftTargets, ...activeDraft.rightTargets],
                      hubs
                    )}
                    onChange={(maxSpeed) =>
                      setDraft({ ...activeDraft, maxSpeed })
                    }
                  />

                  <Collapsible
                    open={fineTuningOpen}
                    onOpenChange={setFineTuningOpen}
                  >
                    <CollapsibleTrigger className="flex w-full items-center justify-between rounded-md bg-secondary/50 px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary">
                      {m.gamepad_drawer_fine_tuning()}
                      <ChevronDownIcon
                        className={cn(
                          "size-4 transition-transform",
                          fineTuningOpen && "rotate-180"
                        )}
                      />
                    </CollapsibleTrigger>
                    <CollapsiblePanel className="mt-3 flex flex-col gap-4 rounded-md border border-border p-3">
                      {activeDraft.driveStyle === "arcade" && (
                        <SliderField
                          label={m.gamepad_drawer_turn_sensitivity()}
                          value={Math.round(activeDraft.turnRate * 100)}
                          min={20}
                          max={150}
                          step={5}
                          formatValue={(v) => `${v}%`}
                          onChange={(pct) =>
                            setDraft({ ...activeDraft, turnRate: pct / 100 })
                          }
                        />
                      )}
                      {activeInputSource === "gamepad" && (
                        <SliderField
                          label={m.gamepad_drawer_deadzone()}
                          value={Math.round(activeDraft.deadzone * 100)}
                          min={0}
                          max={35}
                          step={1}
                          formatValue={(v) => `${v}%`}
                          onChange={(pct) =>
                            setDraft({ ...activeDraft, deadzone: pct / 100 })
                          }
                        />
                      )}
                      <div className="flex flex-col gap-1.5">
                        <Text variant="label">
                          {m.gamepad_drawer_response_feel()}
                        </Text>
                        <SegmentedControl
                          aria-label={m.gamepad_drawer_response_feel()}
                          value={activeDraft.curve}
                          onValueChange={(val) => {
                            if (val === "linear" || val === "exponential") {
                              setDraft({ ...activeDraft, curve: val })
                            }
                          }}
                        >
                          <SegmentedControlIndicator />
                          <SegmentedControlItem value="linear">
                            {m.gamepad_drawer_response_linear()}
                          </SegmentedControlItem>
                          <SegmentedControlItem value="exponential">
                            {m.gamepad_drawer_response_smooth()}
                          </SegmentedControlItem>
                        </SegmentedControl>
                      </div>
                      <StopModeControl
                        value={activeDraft.stopMode}
                        onChange={(stopMode) =>
                          setDraft({ ...activeDraft, stopMode })
                        }
                      />
                    </CollapsiblePanel>
                  </Collapsible>
                </>
              )}

              {/* TWO-POSITION */}
              {activeDraft.type === "two-position" && (
                <>
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1.5">
                      <Text variant="label">
                        {m.gamepad_drawer_trigger_with()}
                      </Text>
                      <SegmentedControl
                        aria-label={m.gamepad_drawer_trigger_with()}
                        value={
                          activeInputSource !== "gamepad" &&
                          activeDraft.inputMode === "axis"
                            ? "single-button"
                            : activeDraft.inputMode
                        }
                        onValueChange={(val) => {
                          if (
                            val === "single-button" ||
                            val === "two-buttons" ||
                            val === "axis"
                          ) {
                            setDraft({ ...activeDraft, inputMode: val })
                          }
                        }}
                      >
                        <SegmentedControlIndicator />
                        <SegmentedControlItem value="single-button">
                          {activeInputSource === "keyboard"
                            ? m.controls_keyboard_one_key()
                            : m.gamepad_drawer_one_button()}
                        </SegmentedControlItem>
                        <SegmentedControlItem value="two-buttons">
                          {activeInputSource === "keyboard"
                            ? m.controls_keyboard_two_keys()
                            : m.gamepad_drawer_two_buttons()}
                        </SegmentedControlItem>
                        {activeInputSource === "gamepad" && (
                          <SegmentedControlItem value="axis">
                            {m.gamepad_drawer_stick()}
                          </SegmentedControlItem>
                        )}
                      </SegmentedControl>
                    </div>

                    {activeInputSource === "gamepad" &&
                      activeDraft.inputMode === "single-button" && (
                        <GamepadInputPicker
                          layout={gamepadLayout}
                          label={m.gamepad_drawer_toggle_button()}
                          value={activeDraft.toggleInput}
                          allowedKinds={["button"]}
                          capturing={isCapturingSlot("toggleInput")}
                          canCapture={canCapture}
                          onStartCapture={() =>
                            onRequestCapture({
                              source: "gamepad",
                              controlId: activeDraft.id,
                              slot: "toggleInput",
                              allowedKinds: ["button"],
                              onCaptured: (input) =>
                                updateDraft((prev) =>
                                  prev.type === "two-position"
                                    ? { ...prev, toggleInput: input }
                                    : prev
                                ),
                            })
                          }
                          onCancelCapture={onCancelCapture}
                          onChange={(toggleInput) =>
                            setDraft({ ...activeDraft, toggleInput })
                          }
                        />
                      )}

                    {activeInputSource === "gamepad" &&
                      activeDraft.inputMode === "two-buttons" && (
                        <>
                          <GamepadInputPicker
                            layout={gamepadLayout}
                            label={m.gamepad_drawer_extend()}
                            value={activeDraft.extendedInput}
                            allowedKinds={["button"]}
                            capturing={isCapturingSlot("extendedInput")}
                            canCapture={canCapture}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "gamepad",
                                controlId: activeDraft.id,
                                slot: "extendedInput",
                                allowedKinds: ["button"],
                                onCaptured: (input) =>
                                  updateDraft((prev) =>
                                    prev.type === "two-position"
                                      ? { ...prev, extendedInput: input }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(extendedInput) =>
                              setDraft({ ...activeDraft, extendedInput })
                            }
                          />
                          <GamepadInputPicker
                            layout={gamepadLayout}
                            label={m.gamepad_drawer_collapse()}
                            value={activeDraft.collapsedInput}
                            allowedKinds={["button"]}
                            capturing={isCapturingSlot("collapsedInput")}
                            canCapture={canCapture}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "gamepad",
                                controlId: activeDraft.id,
                                slot: "collapsedInput",
                                allowedKinds: ["button"],
                                onCaptured: (input) =>
                                  updateDraft((prev) =>
                                    prev.type === "two-position"
                                      ? { ...prev, collapsedInput: input }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(collapsedInput) =>
                              setDraft({ ...activeDraft, collapsedInput })
                            }
                          />
                        </>
                      )}

                    {activeInputSource === "gamepad" &&
                      activeDraft.inputMode === "axis" && (
                        <GamepadInputPicker
                          layout={gamepadLayout}
                          label={m.gamepad_drawer_two_position_stick_axis()}
                          value={activeDraft.axisInput}
                          allowedKinds={["axis"]}
                          capturing={isCapturingSlot("axisInput")}
                          canCapture={canCapture}
                          onStartCapture={() =>
                            onRequestCapture({
                              source: "gamepad",
                              controlId: activeDraft.id,
                              slot: "axisInput",
                              allowedKinds: ["axis"],
                              onCaptured: (input) =>
                                updateDraft((prev) =>
                                  prev.type === "two-position"
                                    ? { ...prev, axisInput: input }
                                    : prev
                                ),
                            })
                          }
                          onCancelCapture={onCancelCapture}
                          onChange={(axisInput) =>
                            setDraft({ ...activeDraft, axisInput })
                          }
                        />
                      )}

                    {activeInputSource === "keyboard" &&
                      activeDraft.inputMode !== "two-buttons" && (
                        <KeyboardInputPicker
                          label={m.controls_keyboard_toggle_key()}
                          value={activeDraft.keyboardToggle}
                          capturing={isCapturingSlot("keyboardToggle")}
                          onStartCapture={() =>
                            onRequestCapture({
                              source: "keyboard",
                              controlId: activeDraft.id,
                              slot: "keyboardToggle",
                              onCaptured: (binding) =>
                                updateDraft((prev) =>
                                  prev.type === "two-position"
                                    ? { ...prev, keyboardToggle: binding }
                                    : prev
                                ),
                            })
                          }
                          onCancelCapture={onCancelCapture}
                          onChange={(keyboardToggle) =>
                            setDraft({ ...activeDraft, keyboardToggle })
                          }
                        />
                      )}

                    {activeInputSource === "keyboard" &&
                      activeDraft.inputMode === "two-buttons" && (
                        <>
                          <KeyboardInputPicker
                            label={m.controls_keyboard_extend_key()}
                            value={activeDraft.keyboardExtended}
                            capturing={isCapturingSlot("keyboardExtended")}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "keyboard",
                                controlId: activeDraft.id,
                                slot: "keyboardExtended",
                                onCaptured: (binding) =>
                                  updateDraft((prev) =>
                                    prev.type === "two-position"
                                      ? { ...prev, keyboardExtended: binding }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(keyboardExtended) =>
                              setDraft({ ...activeDraft, keyboardExtended })
                            }
                          />
                          <KeyboardInputPicker
                            label={m.controls_keyboard_collapse_key()}
                            value={activeDraft.keyboardCollapsed}
                            capturing={isCapturingSlot("keyboardCollapsed")}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "keyboard",
                                controlId: activeDraft.id,
                                slot: "keyboardCollapsed",
                                onCaptured: (binding) =>
                                  updateDraft((prev) =>
                                    prev.type === "two-position"
                                      ? { ...prev, keyboardCollapsed: binding }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(keyboardCollapsed) =>
                              setDraft({ ...activeDraft, keyboardCollapsed })
                            }
                          />
                        </>
                      )}

                    {activeInputSource === "on-screen" && (
                      <Text tone="muted">
                        {m.controls_on_screen_two_position_hint()}
                      </Text>
                    )}
                  </div>

                  <Separator />

                  <MotorSelector
                    label={m.gamepad_drawer_motors_with_rotation_sensors()}
                    targets={activeDraft.targets}
                    hubs={hubs}
                    devices={devices}
                    usedByOthers={buildUsedMotorsMap(
                      allControls,
                      activeDraft.id
                    )}
                    controlEnabled={activeDraft.enabled}
                    onChange={(targets) =>
                      setDraft({ ...activeDraft, targets })
                    }
                  />

                  <Separator />

                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1.5">
                      <Text variant="label">
                        {m.gamepad_drawer_stop_positions()}
                      </Text>
                      <SegmentedControl
                        aria-label={m.gamepad_drawer_stop_positions()}
                        value={activeDraft.mode}
                        onValueChange={(val) => {
                          if (val === "angle" || val === "stall") {
                            setDraft({ ...activeDraft, mode: val })
                          }
                        }}
                      >
                        <SegmentedControlIndicator />
                        <SegmentedControlItem value="angle">
                          {m.gamepad_drawer_exact_angles()}
                        </SegmentedControlItem>
                        <SegmentedControlItem value="stall">
                          {m.gamepad_drawer_physical_stops()}
                        </SegmentedControlItem>
                      </SegmentedControl>
                    </div>

                    {activeDraft.mode === "angle" && (
                      <div className="grid grid-cols-2 gap-3">
                        <AngleNumberField
                          label={m.gamepad_drawer_extended_angle()}
                          value={activeDraft.extendedAngle}
                          min={-3600}
                          max={3600}
                          onChange={(extendedAngle) =>
                            setDraft({ ...activeDraft, extendedAngle })
                          }
                        />
                        <AngleNumberField
                          label={m.gamepad_drawer_collapsed_angle()}
                          value={activeDraft.collapsedAngle}
                          min={-3600}
                          max={3600}
                          onChange={(collapsedAngle) =>
                            setDraft({ ...activeDraft, collapsedAngle })
                          }
                        />
                      </div>
                    )}

                    <SliderField
                      label={m.gamepad_drawer_speed()}
                      value={activeDraft.speed}
                      min={10}
                      max={100}
                      step={5}
                      formatValue={(v) => `${v}%`}
                      description={formatResolvedSpeedHint(
                        activeDraft.speed,
                        activeDraft.targets,
                        hubs
                      )}
                      onChange={(speed) => setDraft({ ...activeDraft, speed })}
                    />

                    <StopModeControl
                      value={activeDraft.stopMode}
                      onChange={(stopMode) =>
                        setDraft({ ...activeDraft, stopMode })
                      }
                    />
                  </div>
                </>
              )}

              {/* STEPPER / GEARBOX */}
              {activeDraft.type === "stepper" && (
                <>
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1.5">
                      <Text variant="label">
                        {m.gamepad_drawer_trigger_with()}
                      </Text>
                      <SegmentedControl
                        aria-label={m.gamepad_drawer_trigger_with()}
                        value={activeDraft.inputMode}
                        onValueChange={(val) => {
                          if (
                            val === "single-button" ||
                            val === "two-buttons"
                          ) {
                            setDraft({ ...activeDraft, inputMode: val })
                          }
                        }}
                      >
                        <SegmentedControlIndicator />
                        <SegmentedControlItem value="two-buttons">
                          {activeInputSource === "keyboard"
                            ? m.controls_keyboard_stepper_two_keys()
                            : m.gamepad_drawer_stepper_two_buttons()}
                        </SegmentedControlItem>
                        <SegmentedControlItem value="single-button">
                          {activeInputSource === "keyboard"
                            ? m.controls_keyboard_stepper_one_key()
                            : m.gamepad_drawer_stepper_one_button()}
                        </SegmentedControlItem>
                      </SegmentedControl>
                    </div>

                    {activeInputSource === "gamepad" && (
                      <>
                        <GamepadInputPicker
                          layout={gamepadLayout}
                          label={m.gamepad_drawer_step_forward()}
                          value={activeDraft.stepUpInput}
                          allowedKinds={["button"]}
                          capturing={isCapturingSlot("stepUpInput")}
                          canCapture={canCapture}
                          onStartCapture={() =>
                            onRequestCapture({
                              source: "gamepad",
                              controlId: activeDraft.id,
                              slot: "stepUpInput",
                              allowedKinds: ["button"],
                              onCaptured: (input) =>
                                updateDraft((prev) =>
                                  prev.type === "stepper"
                                    ? { ...prev, stepUpInput: input }
                                    : prev
                                ),
                            })
                          }
                          onCancelCapture={onCancelCapture}
                          onChange={(stepUpInput) =>
                            setDraft({ ...activeDraft, stepUpInput })
                          }
                        />

                        {activeDraft.inputMode === "two-buttons" && (
                          <GamepadInputPicker
                            layout={gamepadLayout}
                            label={m.gamepad_drawer_step_backward()}
                            value={activeDraft.stepDownInput}
                            allowedKinds={["button"]}
                            capturing={isCapturingSlot("stepDownInput")}
                            canCapture={canCapture}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "gamepad",
                                controlId: activeDraft.id,
                                slot: "stepDownInput",
                                allowedKinds: ["button"],
                                onCaptured: (input) =>
                                  updateDraft((prev) =>
                                    prev.type === "stepper"
                                      ? { ...prev, stepDownInput: input }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(stepDownInput) =>
                              setDraft({ ...activeDraft, stepDownInput })
                            }
                          />
                        )}
                      </>
                    )}

                    {activeInputSource === "keyboard" && (
                      <>
                        <KeyboardInputPicker
                          label={m.controls_keyboard_step_forward_key()}
                          value={activeDraft.keyboardStepUp}
                          capturing={isCapturingSlot("keyboardStepUp")}
                          onStartCapture={() =>
                            onRequestCapture({
                              source: "keyboard",
                              controlId: activeDraft.id,
                              slot: "keyboardStepUp",
                              onCaptured: (binding) =>
                                updateDraft((prev) =>
                                  prev.type === "stepper"
                                    ? { ...prev, keyboardStepUp: binding }
                                    : prev
                                ),
                            })
                          }
                          onCancelCapture={onCancelCapture}
                          onChange={(keyboardStepUp) =>
                            setDraft({ ...activeDraft, keyboardStepUp })
                          }
                        />

                        {activeDraft.inputMode === "two-buttons" && (
                          <KeyboardInputPicker
                            label={m.controls_keyboard_step_backward_key()}
                            value={activeDraft.keyboardStepDown}
                            capturing={isCapturingSlot("keyboardStepDown")}
                            onStartCapture={() =>
                              onRequestCapture({
                                source: "keyboard",
                                controlId: activeDraft.id,
                                slot: "keyboardStepDown",
                                onCaptured: (binding) =>
                                  updateDraft((prev) =>
                                    prev.type === "stepper"
                                      ? { ...prev, keyboardStepDown: binding }
                                      : prev
                                  ),
                              })
                            }
                            onCancelCapture={onCancelCapture}
                            onChange={(keyboardStepDown) =>
                              setDraft({ ...activeDraft, keyboardStepDown })
                            }
                          />
                        )}
                      </>
                    )}

                    {activeInputSource === "on-screen" && (
                      <Text tone="muted">
                        {m.controls_on_screen_stepper_hint()}
                      </Text>
                    )}
                  </div>

                  <Separator />

                  <MotorSelector
                    label={m.gamepad_drawer_motors_with_rotation_sensors()}
                    targets={activeDraft.targets}
                    hubs={hubs}
                    devices={devices}
                    usedByOthers={buildUsedMotorsMap(
                      allControls,
                      activeDraft.id
                    )}
                    controlEnabled={activeDraft.enabled}
                    onChange={(targets) =>
                      setDraft({ ...activeDraft, targets })
                    }
                  />

                  <Separator />

                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-2">
                      <Text variant="label">
                        {m.gamepad_drawer_step_size()}
                      </Text>
                      <div className="flex flex-wrap gap-1.5">
                        {STEP_PRESETS.map((deg) => (
                          <Button
                            key={deg}
                            type="button"
                            size="sm"
                            variant={
                              activeDraft.stepAngle === deg
                                ? "default"
                                : "outline"
                            }
                            onClick={() =>
                              setDraft({ ...activeDraft, stepAngle: deg })
                            }
                          >
                            {deg}°
                          </Button>
                        ))}
                      </div>
                      <AngleNumberField
                        label={m.gamepad_drawer_custom_angle()}
                        value={activeDraft.stepAngle}
                        min={5}
                        max={720}
                        step={5}
                        onChange={(stepAngle) =>
                          setDraft({ ...activeDraft, stepAngle })
                        }
                      />
                    </div>

                    <SliderField
                      label={m.gamepad_drawer_speed()}
                      value={activeDraft.speed}
                      min={10}
                      max={100}
                      step={5}
                      formatValue={(v) => `${v}%`}
                      description={formatResolvedSpeedHint(
                        activeDraft.speed,
                        activeDraft.targets,
                        hubs
                      )}
                      onChange={(speed) => setDraft({ ...activeDraft, speed })}
                    />

                    <StopModeControl
                      value={activeDraft.stopMode}
                      onChange={(stopMode) =>
                        setDraft({ ...activeDraft, stopMode })
                      }
                    />
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center gap-3 border-t border-border px-5 py-4">
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="flex-1"
                onClick={handleCancel}
              >
                {m.common_cancel()}
              </Button>
              <Button
                type="button"
                size="lg"
                className="flex-1"
                onClick={handleSave}
              >
                {m.common_save()}
              </Button>
            </div>
          </>
        )}
      </DrawerContent>
    </Drawer>
  )
}
