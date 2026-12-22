import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Card, CardContent } from "@workspace/ui/components/card"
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
import { Text } from "@workspace/ui/components/text"
import { cn } from "@workspace/ui/lib/utils"
import {
  AlertTriangleIcon,
  ArrowLeftRightIcon,
  ArrowRightIcon,
  CircleCheckIcon,
  CircleOffIcon,
  CogIcon,
  CompassIcon,
  EllipsisVerticalIcon,
  GaugeIcon,
  GitForkIcon,
  PointerIcon,
  SlidersHorizontalIcon,
  ToggleLeftIcon,
  Trash2Icon,
} from "lucide-react"

import type { ControlLiveFeedback } from "../lib/gamepad/engine"
import { formatInputSource, type GamepadLayout } from "../lib/gamepad/labels"
import {
  CONTROL_TYPE_META,
  formatKeyboardKey,
  formatOnScreenWidgetLabel,
  getControlInputSource,
  getMotorTargetKey,
  isControlDeviceAvailable,
  type ControlType,
  type GamepadControl,
  type GamepadInputSource,
  type KeyboardKeyBinding,
  type MotorTarget,
} from "../lib/gamepad/types"
import type { HubEntry } from "../lib/hub-registry"
import { m } from "../paraglide/messages"
import { OnScreenControlWidget } from "./on-screen-controls"

export type { CaptureRequest } from "./gamepad-drive-provider"

export interface GamepadControlCardProps {
  control: GamepadControl
  driving: boolean
  gamepadConnected: boolean
  gamepadLayout?: GamepadLayout
  selected?: boolean
  hubs: readonly HubEntry[]
  conflictingMotorKeys?: ReadonlySet<string>
  feedback?: ControlLiveFeedback
  pressedKeys?: ReadonlySet<string>
  onConfigure: () => void
  onDelete: () => void
  onToggleEnabled: (enabled: boolean) => void
  onHoverChange?: (hovered: boolean) => void
  onScreenValuesChange?: (primary: number, secondary?: number) => void
  onScreenTrigger?: (channel: "primary" | "secondary") => void
  onScreenClear?: () => void
}

export function ControlTypeIcon({
  type,
  className = "size-4",
}: {
  type: ControlType
  className?: string
}) {
  switch (type) {
    case "speed":
      return <GaugeIcon className={className} />
    case "servo":
      return <CompassIcon className={className} />
    case "differential":
      return <GitForkIcon className={className} />
    case "two-position":
      return <ToggleLeftIcon className={className} />
    case "stepper":
      return <CogIcon className={className} />
  }
}

type WiringInputChip =
  | { readonly kind: "gamepad"; readonly input?: GamepadInputSource }
  | { readonly kind: "keyboard"; readonly binding?: KeyboardKeyBinding }
  | { readonly kind: "on-screen"; readonly label: string }

interface WiringRow {
  readonly key: string
  readonly inputs: readonly WiringInputChip[]
  readonly outputs: readonly {
    readonly prefix?: string
    readonly targets: readonly MotorTarget[]
  }[]
}

function wiringRows(control: GamepadControl): WiringRow[] {
  const source = getControlInputSource(control)

  if (source === "on-screen") {
    const chip: WiringInputChip = {
      kind: "on-screen",
      label: formatOnScreenWidgetLabel(control),
    }
    if (control.type === "differential") {
      return [
        {
          key: "main",
          inputs: [chip],
          outputs: [
            { prefix: "L", targets: control.leftTargets },
            { prefix: "R", targets: control.rightTargets },
          ],
        },
      ]
    }
    return [
      {
        key: "main",
        inputs: [chip],
        outputs: [{ targets: control.targets }],
      },
    ]
  }

  if (source === "keyboard") {
    switch (control.type) {
      case "speed":
        return [
          {
            key: "main",
            inputs: [
              { kind: "keyboard", binding: control.keyboardPositive },
              { kind: "keyboard", binding: control.keyboardNegative },
            ],
            outputs: [{ targets: control.targets }],
          },
        ]
      case "servo":
        return [
          {
            key: "main",
            inputs: [
              { kind: "keyboard", binding: control.keyboardNegative },
              { kind: "keyboard", binding: control.keyboardPositive },
            ],
            outputs: [{ targets: control.targets }],
          },
        ]
      case "differential":
        if (control.driveStyle === "arcade") {
          return [
            {
              key: "main",
              inputs: [
                { kind: "keyboard", binding: control.keyboardForward },
                { kind: "keyboard", binding: control.keyboardBackward },
                { kind: "keyboard", binding: control.keyboardTurnLeft },
                { kind: "keyboard", binding: control.keyboardTurnRight },
              ],
              outputs: [
                { prefix: "L", targets: control.leftTargets },
                { prefix: "R", targets: control.rightTargets },
              ],
            },
          ]
        }
        return [
          {
            key: "left",
            inputs: [
              { kind: "keyboard", binding: control.keyboardLeftForward },
              { kind: "keyboard", binding: control.keyboardLeftBackward },
            ],
            outputs: [{ prefix: "L", targets: control.leftTargets }],
          },
          {
            key: "right",
            inputs: [
              { kind: "keyboard", binding: control.keyboardRightForward },
              { kind: "keyboard", binding: control.keyboardRightBackward },
            ],
            outputs: [{ prefix: "R", targets: control.rightTargets }],
          },
        ]
      case "two-position":
        return [
          {
            key: "main",
            inputs:
              control.inputMode === "two-buttons"
                ? [
                    { kind: "keyboard", binding: control.keyboardExtended },
                    { kind: "keyboard", binding: control.keyboardCollapsed },
                  ]
                : [{ kind: "keyboard", binding: control.keyboardToggle }],
            outputs: [{ targets: control.targets }],
          },
        ]
      case "stepper":
        return [
          {
            key: "main",
            inputs:
              control.inputMode === "two-buttons"
                ? [
                    { kind: "keyboard", binding: control.keyboardStepUp },
                    { kind: "keyboard", binding: control.keyboardStepDown },
                  ]
                : [{ kind: "keyboard", binding: control.keyboardStepUp }],
            outputs: [{ targets: control.targets }],
          },
        ]
    }
  }

  switch (control.type) {
    case "speed":
      return [
        {
          key: "main",
          inputs:
            control.inputMode === "axis"
              ? [{ kind: "gamepad", input: control.axisInput }]
              : [
                  { kind: "gamepad", input: control.positiveInput },
                  { kind: "gamepad", input: control.negativeInput },
                ],
          outputs: [{ targets: control.targets }],
        },
      ]
    case "servo":
      return [
        {
          key: "main",
          inputs: [{ kind: "gamepad", input: control.axisInput }],
          outputs: [{ targets: control.targets }],
        },
      ]
    case "differential":
      if (control.driveStyle === "arcade") {
        return [
          {
            key: "main",
            inputs: [
              { kind: "gamepad", input: control.throttleInput },
              { kind: "gamepad", input: control.turnInput },
            ],
            outputs: [
              { prefix: "L", targets: control.leftTargets },
              { prefix: "R", targets: control.rightTargets },
            ],
          },
        ]
      }
      return [
        {
          key: "left",
          inputs: [{ kind: "gamepad", input: control.leftInput }],
          outputs: [{ prefix: "L", targets: control.leftTargets }],
        },
        {
          key: "right",
          inputs: [{ kind: "gamepad", input: control.rightInput }],
          outputs: [{ prefix: "R", targets: control.rightTargets }],
        },
      ]
    case "two-position":
      return [
        {
          key: "main",
          inputs:
            control.inputMode === "single-button"
              ? [{ kind: "gamepad", input: control.toggleInput }]
              : control.inputMode === "two-buttons"
                ? [
                    { kind: "gamepad", input: control.extendedInput },
                    { kind: "gamepad", input: control.collapsedInput },
                  ]
                : [{ kind: "gamepad", input: control.axisInput }],
          outputs: [{ targets: control.targets }],
        },
      ]
    case "stepper":
      return [
        {
          key: "main",
          inputs:
            control.inputMode === "two-buttons"
              ? [
                  { kind: "gamepad", input: control.stepUpInput },
                  { kind: "gamepad", input: control.stepDownInput },
                ]
              : [{ kind: "gamepad", input: control.stepUpInput }],
          outputs: [{ targets: control.targets }],
        },
      ]
  }
}

function InputChip({
  chip,
  pressedKeys,
  gamepadLayout,
}: {
  chip: WiringInputChip
  pressedKeys?: ReadonlySet<string>
  gamepadLayout?: GamepadLayout
}) {
  if (chip.kind === "on-screen") {
    return (
      <span className="inline-flex w-fit items-center gap-1.5 rounded-sm border border-primary/35 bg-primary/10 px-2 py-0.5 text-xs font-semibold text-foreground">
        <PointerIcon className="size-3" aria-hidden="true" />
        {chip.label}
      </span>
    )
  }

  if (chip.kind === "keyboard") {
    const label = formatKeyboardKey(chip.binding)
    const isPressed = Boolean(
      chip.binding?.code && pressedKeys?.has(chip.binding.code)
    )
    return (
      <kbd
        className={cn(
          "inline-flex w-fit items-center rounded-sm border px-2 py-0.5 font-mono text-xs font-semibold transition-colors",
          !chip.binding
            ? "border-dashed border-border bg-card text-foreground"
            : isPressed
              ? "border-primary bg-primary text-primary-foreground"
              : "border-primary/35 bg-primary/10 text-foreground"
        )}
      >
        {label}
      </kbd>
    )
  }

  const label = formatInputSource(chip.input, gamepadLayout)
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center rounded-sm border px-2 py-0.5 text-xs font-semibold",
        label.includes(m.gamepad_input_unassigned())
          ? "border-dashed border-border bg-card text-foreground"
          : "border-primary/35 bg-primary/10 text-foreground"
      )}
    >
      {label}
    </span>
  )
}

function WiringStrip({
  control,
  hubsById,
  pressedKeys,
  gamepadLayout,
  conflictingMotorKeys,
}: {
  control: GamepadControl
  hubsById: ReadonlyMap<string, HubEntry>
  pressedKeys?: ReadonlySet<string>
  gamepadLayout?: GamepadLayout
  conflictingMotorKeys?: ReadonlySet<string>
}) {
  const source = getControlInputSource(control)
  return (
    <div className="recessed-well grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 rounded-md px-3 py-2.5">
      {wiringRows(control).map((row) => (
        <div key={row.key} className="col-span-full grid grid-cols-subgrid">
          <div
            className={cn(
              "flex gap-1.5",
              source === "keyboard" ? "flex-wrap items-center" : "flex-col"
            )}
          >
            {row.inputs.map((chip, idx) => (
              <InputChip
                key={idx}
                chip={chip}
                pressedKeys={pressedKeys}
                gamepadLayout={gamepadLayout}
              />
            ))}
          </div>
          <ArrowRightIcon
            className="size-3.5 shrink-0 self-center text-foreground"
            aria-hidden="true"
          />
          <div className="flex flex-col gap-1.5">
            {row.outputs.map((output, idx) => (
              <MotorChips
                key={idx}
                targets={output.targets}
                hubsById={hubsById}
                prefix={output.prefix}
                conflictingMotorKeys={conflictingMotorKeys}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function MotorChips({
  targets,
  hubsById,
  prefix,
  conflictingMotorKeys,
}: {
  targets: readonly MotorTarget[]
  hubsById: ReadonlyMap<string, HubEntry>
  prefix?: string
  conflictingMotorKeys?: ReadonlySet<string>
}) {
  if (targets.length === 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-sm border border-dashed border-border px-2 py-0.5 text-xs font-medium text-foreground">
        {prefix
          ? m.gamepad_control_no_motor_prefixed({ prefix })
          : m.gamepad_control_no_motor()}
      </span>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {prefix && (
        <Text variant="mono" weight="semibold">
          {prefix}
        </Text>
      )}
      {targets.map((target) => {
        const hub = hubsById.get(target.hubId)
        const online =
          hub !== undefined &&
          hub.snapshot.connectionState === "connected" &&
          Boolean(hub.snapshot.motors[target.port])
        const conflicted =
          conflictingMotorKeys?.has(getMotorTargetKey(target)) ?? false
        return (
          <span
            key={target.id}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-medium text-foreground",
              conflicted
                ? "border-destructive bg-destructive/10"
                : "border-border bg-card"
            )}
          >
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full"
              style={{
                backgroundColor: online ? hub.color : "var(--destructive)",
              }}
            />
            <span className="max-w-28 truncate">
              {hub?.displayName ?? target.hubName}
            </span>
            <span className="inline-flex size-4 items-center justify-center rounded-xs bg-secondary font-mono text-xs font-bold text-foreground">
              {target.port}
            </span>
            {target.inverted && (
              <ArrowLeftRightIcon
                className="size-3 text-primary"
                aria-label={m.gamepad_control_reversed_aria()}
              />
            )}
            {conflicted && (
              <>
                <AlertTriangleIcon
                  className="size-3 text-destructive"
                  aria-hidden="true"
                />
                <Text variant="mono" tone="destructive" weight="semibold">
                  {m.controls_conflict_chip_badge()}
                </Text>
              </>
            )}
            {!online && (
              <Text variant="mono" tone="destructive" weight="semibold">
                {m.common_offline()}
              </Text>
            )}
          </span>
        )
      })}
    </div>
  )
}

function summarizeBehavior(control: GamepadControl): string {
  switch (control.type) {
    case "speed": {
      const stopMode =
        control.stopMode === "coast"
          ? m.common_coast()
          : control.stopMode === "hold"
            ? m.common_hold()
            : m.common_brake()
      return control.controlMode === "dc"
        ? m.gamepad_control_summary_dc({ maxSpeed: control.maxSpeed, stopMode })
        : m.gamepad_control_summary_speed({
            maxSpeed: control.maxSpeed,
            stopMode,
          })
    }
    case "servo":
      return control.centerOffset !== 0
        ? m.gamepad_control_summary_servo_with_trim({
            maxAngle: control.maxAngle,
            trim: `${control.centerOffset > 0 ? "+" : ""}${control.centerOffset}`,
          })
        : m.gamepad_control_summary_servo({ maxAngle: control.maxAngle })
    case "differential":
      return m.gamepad_control_summary_differential({
        style:
          control.driveStyle === "arcade"
            ? m.gamepad_control_style_arcade()
            : m.gamepad_control_style_tank(),
        maxSpeed: control.maxSpeed,
      })
    case "two-position":
      return control.mode === "stall"
        ? m.gamepad_control_summary_two_position_stall({ speed: control.speed })
        : m.gamepad_control_summary_two_position_angle({
            collapsedAngle: control.collapsedAngle,
            extendedAngle: control.extendedAngle,
            speed: control.speed,
          })
    case "stepper":
      return m.gamepad_control_summary_stepper({
        stepAngle: control.stepAngle,
        speed: control.speed,
      })
  }
}

function BidirectionalBar({ value, label }: { value: number; label?: string }) {
  const clamped = Math.max(-1, Math.min(1, value))
  const widthPct = Math.abs(clamped) * 50
  const leftPct = clamped >= 0 ? 50 : 50 - widthPct

  return (
    <div className="flex items-center gap-2">
      {label && (
        <Text variant="mono" weight="bold" className="w-4 shrink-0">
          {label}
        </Text>
      )}
      <div className="recessed-well relative h-2.5 flex-1 overflow-hidden rounded-full">
        <div
          aria-hidden="true"
          className="absolute top-0 bottom-0 left-1/2 w-px bg-border"
        />
        <div
          className="absolute top-0 bottom-0 rounded-full bg-primary transition-all duration-75"
          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
        />
      </div>
    </div>
  )
}

function NoControllerBadge() {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Badge
            variant="outline"
            tabIndex={0}
            aria-label={m.gamepad_control_no_controller()}
            className="shrink-0 cursor-help gap-1.5 text-foreground"
          />
        }
      >
        <span
          aria-hidden="true"
          className="size-1.5 rounded-full bg-amber-500"
        />
        {m.gamepad_control_no_controller()}
      </TooltipTrigger>
      <TooltipContent side="bottom" align="end">
        {m.gamepad_control_no_controller_tooltip()}
      </TooltipContent>
    </Tooltip>
  )
}

export function GamepadControlCard({
  control,
  driving,
  gamepadConnected,
  gamepadLayout,
  selected = false,
  hubs,
  conflictingMotorKeys,
  feedback,
  pressedKeys,
  onConfigure,
  onDelete,
  onToggleEnabled,
  onHoverChange,
  onScreenValuesChange,
  onScreenTrigger,
  onScreenClear,
}: GamepadControlCardProps) {
  const hubsById = new Map(hubs.map((h) => [h.id, h]))
  const meta = CONTROL_TYPE_META[control.type]
  const displayName = control.name || meta.label
  const inputSource = getControlInputSource(control)
  const deviceAvailable = isControlDeviceAvailable(control, gamepadConnected)
  const readyToDrive = control.enabled && deviceAvailable
  const isActiveOutput = Boolean(feedback?.active && readyToDrive)

  function handleMenuAction(value: string) {
    if (value === "configure") {
      onConfigure()
    } else if (value === "toggle-enabled") {
      onToggleEnabled(!control.enabled)
    } else if (value === "delete") {
      onDelete()
    }
  }

  return (
    <Card
      onMouseEnter={() => onHoverChange?.(true)}
      onMouseLeave={() => onHoverChange?.(false)}
      className={cn(
        "relative transition-all",
        !driving && "cursor-pointer hover:border-primary/40",
        (!control.enabled || !deviceAvailable) && "opacity-60",
        selected && "ring-2 ring-primary/50",
        driving &&
          isActiveOutput &&
          "bg-gradient-to-br from-primary/[0.08] via-transparent to-transparent ring-1 ring-primary/40 dark:from-primary/15"
      )}
    >
      <CardContent className="flex flex-col gap-3 py-0">
        {/* Header row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-md border",
                driving && isActiveOutput
                  ? "border-primary/40 bg-primary/15 text-primary"
                  : "border-border bg-secondary text-foreground"
              )}
            >
              <ControlTypeIcon type={control.type} className="size-4" />
            </span>
            <div className="min-w-0">
              {driving ? (
                <Text variant="heading" className="truncate">
                  {displayName}
                </Text>
              ) : (
                <Text variant="heading" className="truncate">
                  <button
                    type="button"
                    onClick={onConfigure}
                    className="text-left outline-none after:absolute after:inset-0 after:rounded-[inherit] focus-visible:after:ring-2 focus-visible:after:ring-ring"
                  >
                    {displayName}
                  </button>
                </Text>
              )}
              <Text tone="muted">{summarizeBehavior(control)}</Text>
            </div>
          </div>

          {driving ? (
            !control.enabled ? (
              <Badge variant="outline" className="shrink-0 text-foreground">
                {m.gamepad_control_inactive()}
              </Badge>
            ) : !deviceAvailable ? (
              <NoControllerBadge />
            ) : (
              <Badge
                variant={isActiveOutput ? "default" : "outline"}
                className="shrink-0 font-mono text-xs tabular-nums"
              >
                {feedback?.label ?? m.common_idle()}
              </Badge>
            )
          ) : (
            <div className="relative z-10 flex shrink-0 items-center gap-2">
              {!control.enabled ? (
                <Badge variant="outline" className="text-foreground">
                  {m.gamepad_control_inactive()}
                </Badge>
              ) : !deviceAvailable ? (
                <NoControllerBadge />
              ) : null}
              <Menu onAction={handleMenuAction}>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <MenuTrigger
                        render={
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-sm"
                          />
                        }
                      />
                    }
                    aria-label={m.gamepad_control_more_actions_aria({
                      name: displayName,
                    })}
                  >
                    <EllipsisVerticalIcon />
                  </TooltipTrigger>
                  <TooltipContent>{m.common_more()}</TooltipContent>
                </Tooltip>
                <MenuContent side="bottom" align="end">
                  <MenuItem value="configure">
                    <SlidersHorizontalIcon />
                    {m.gamepad_control_configure()}
                  </MenuItem>
                  <MenuItem value="toggle-enabled">
                    {control.enabled ? <CircleOffIcon /> : <CircleCheckIcon />}
                    {control.enabled
                      ? m.gamepad_control_deactivate()
                      : m.gamepad_control_activate()}
                  </MenuItem>
                  <MenuSeparator />
                  <MenuItem value="delete" className="text-destructive">
                    <Trash2Icon />
                    {m.common_delete()}
                  </MenuItem>
                </MenuContent>
              </Menu>
            </div>
          )}
        </div>

        <WiringStrip
          control={control}
          hubsById={hubsById}
          pressedKeys={driving ? pressedKeys : undefined}
          gamepadLayout={gamepadLayout}
          conflictingMotorKeys={conflictingMotorKeys}
        />

        {/* Interactive on-screen widget or live output meter in Drive mode */}
        {driving && readyToDrive && (
          <div className="flex flex-col gap-1.5">
            {inputSource === "on-screen" &&
            onScreenValuesChange &&
            onScreenTrigger &&
            onScreenClear ? (
              <OnScreenControlWidget
                control={control}
                feedback={feedback}
                onValuesChange={onScreenValuesChange}
                onTrigger={onScreenTrigger}
                onClear={onScreenClear}
              />
            ) : control.type === "differential" ? (
              <>
                <BidirectionalBar value={feedback?.value ?? 0} label="L" />
                <BidirectionalBar
                  value={feedback?.secondaryValue ?? 0}
                  label="R"
                />
              </>
            ) : control.type === "two-position" ? (
              <div className="grid grid-cols-2 gap-1.5">
                <div
                  className={cn(
                    "rounded-md border px-2.5 py-1 text-center text-xs font-semibold",
                    !(feedback?.active ?? false)
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border bg-secondary/40 text-foreground"
                  )}
                >
                  {m.gamepad_control_collapsed()}
                </div>
                <div
                  className={cn(
                    "rounded-md border px-2.5 py-1 text-center text-xs font-semibold",
                    feedback?.active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-secondary/40 text-foreground"
                  )}
                >
                  {m.gamepad_control_extended()}
                </div>
              </div>
            ) : (
              <BidirectionalBar value={feedback?.value ?? 0} />
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
