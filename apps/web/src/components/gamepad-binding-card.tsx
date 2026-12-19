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
import { cn } from "@workspace/ui/lib/utils"
import {
  ArrowLeftRightIcon,
  ArrowRightIcon,
  CogIcon,
  CompassIcon,
  EllipsisVerticalIcon,
  GaugeIcon,
  GitForkIcon,
  PauseIcon,
  PlayIcon,
  SlidersHorizontalIcon,
  ToggleLeftIcon,
  Trash2Icon,
} from "lucide-react"

import type { BindingLiveFeedback } from "../lib/gamepad/engine"
import {
  BINDING_TYPE_META,
  formatInputSource,
  type BindingType,
  type GamepadBinding,
  type GamepadInputSource,
  type MotorTarget,
} from "../lib/gamepad/types"
import type { HubEntry } from "../lib/hub-registry"

export interface CaptureRequest {
  readonly bindingId: string
  readonly slot: string
  readonly allowedKinds: readonly ("axis" | "button")[]
  readonly onCaptured: (input: GamepadInputSource) => void
}

export interface GamepadBindingCardProps {
  binding: GamepadBinding
  driving: boolean
  selected?: boolean
  hubs: readonly HubEntry[]
  feedback?: BindingLiveFeedback
  onConfigure: () => void
  onDelete: () => void
  onToggleEnabled: (enabled: boolean) => void
  onHoverChange?: (hovered: boolean) => void
}

export function BindingTypeIcon({
  type,
  className = "size-4",
}: {
  type: BindingType
  className?: string
}) {
  switch (type) {
    case "speed":
      return <GaugeIcon className={className} />
    case "servo":
      return <CompassIcon className={className} />
    case "differential":
      return <GitForkIcon className={className} />
    case "toggle":
      return <ToggleLeftIcon className={className} />
    case "stepper":
      return <CogIcon className={className} />
  }
}

function InputChips({ binding }: { binding: GamepadBinding }) {
  const chips: string[] = []
  switch (binding.type) {
    case "speed":
      if (binding.inputMode === "axis") {
        chips.push(formatInputSource(binding.axisInput))
      } else {
        chips.push(
          `${formatInputSource(binding.positiveInput)} / ${formatInputSource(binding.negativeInput)}`
        )
      }
      break
    case "servo":
      chips.push(formatInputSource(binding.axisInput))
      break
    case "differential":
      if (binding.driveStyle === "arcade") {
        chips.push(formatInputSource(binding.throttleInput))
        chips.push(formatInputSource(binding.turnInput))
      } else {
        chips.push(`L: ${formatInputSource(binding.leftInput)}`)
        chips.push(`R: ${formatInputSource(binding.rightInput)}`)
      }
      break
    case "toggle":
      if (binding.inputMode === "single-button") {
        chips.push(formatInputSource(binding.toggleInput))
      } else if (binding.inputMode === "two-buttons") {
        chips.push(formatInputSource(binding.extendedInput))
        chips.push(formatInputSource(binding.collapsedInput))
      } else {
        chips.push(formatInputSource(binding.axisInput))
      }
      break
    case "stepper":
      chips.push(formatInputSource(binding.stepUpInput))
      if (binding.inputMode === "two-buttons") {
        chips.push(formatInputSource(binding.stepDownInput))
      }
      break
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {chips.map((label, idx) => (
        <span
          key={`${label}-${idx}`}
          className={cn(
            "inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-semibold",
            label.includes("Unassigned")
              ? "border-dashed border-border bg-card text-foreground"
              : "border-primary/35 bg-primary/10 text-foreground"
          )}
        >
          {label}
        </span>
      ))}
    </div>
  )
}

function MotorChips({
  targets,
  hubsById,
  prefix,
}: {
  targets: readonly MotorTarget[]
  hubsById: ReadonlyMap<string, HubEntry>
  prefix?: string
}) {
  if (targets.length === 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-sm border border-dashed border-border px-2 py-0.5 text-xs font-medium text-foreground">
        {prefix ? `${prefix}: ` : ""}No motor assigned
      </span>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {prefix && (
        <span className="font-mono text-xs font-semibold text-foreground">
          {prefix}
        </span>
      )}
      {targets.map((target) => {
        const hub = hubsById.get(target.hubId)
        const online =
          hub !== undefined &&
          hub.snapshot.connectionState === "connected" &&
          Boolean(hub.snapshot.motors[target.port])
        return (
          <span
            key={target.id}
            className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-card px-2 py-0.5 text-xs font-medium text-foreground"
          >
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full"
              style={{
                backgroundColor: online
                  ? (hub?.color ?? "var(--primary)")
                  : "var(--destructive)",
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
                aria-label="Reversed"
              />
            )}
            {!online && (
              <span className="font-mono text-xs font-semibold text-destructive">
                Offline
              </span>
            )}
          </span>
        )
      })}
    </div>
  )
}

function summarizeBehavior(binding: GamepadBinding): string {
  switch (binding.type) {
    case "speed": {
      const cap =
        binding.controlMode === "dc"
          ? `${binding.maxSpeed}% power`
          : `${binding.maxSpeed}% speed`
      const stop =
        binding.stopMode === "coast"
          ? "Coast"
          : binding.stopMode === "hold"
            ? "Hold"
            : "Brake"
      return `Up to ${cap} · ${stop} on release`
    }
    case "servo":
      return `±${binding.maxAngle}° range${
        binding.centerOffset !== 0
          ? ` · ${binding.centerOffset > 0 ? "+" : ""}${binding.centerOffset}° trim`
          : ""
      }`
    case "differential":
      return `${binding.driveStyle === "arcade" ? "Arcade" : "Tank"} · Up to ${binding.maxSpeed}%`
    case "toggle":
      return binding.mode === "stall"
        ? `Stops at physical limits · ${binding.speed}%`
        : `${binding.collapsedAngle}° ↔ ${binding.extendedAngle}° · ${binding.speed}%`
    case "stepper":
      return `${binding.stepAngle}° per press · ${binding.speed}%`
  }
}

function BidirectionalBar({
  value,
  label,
}: {
  value: number
  label?: string
}) {
  const clamped = Math.max(-1, Math.min(1, value))
  const widthPct = Math.abs(clamped) * 50
  const leftPct = clamped >= 0 ? 50 : 50 - widthPct

  return (
    <div className="flex items-center gap-2">
      {label && (
        <span className="w-4 shrink-0 font-mono text-xs font-bold text-foreground">
          {label}
        </span>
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

export function GamepadBindingCard({
  binding,
  driving,
  selected = false,
  hubs,
  feedback,
  onConfigure,
  onDelete,
  onToggleEnabled,
  onHoverChange,
}: GamepadBindingCardProps) {
  const hubsById = new Map(hubs.map((h) => [h.id, h]))
  const meta = BINDING_TYPE_META[binding.type]
  const displayName = binding.name || meta.label
  const isActiveOutput = Boolean(feedback?.active && binding.enabled)

  function handleMenuAction(value: string) {
    if (value === "configure") {
      onConfigure()
    } else if (value === "toggle-enabled") {
      onToggleEnabled(!binding.enabled)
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
        !binding.enabled && "opacity-60",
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
              <BindingTypeIcon type={binding.type} className="size-4" />
            </span>
            <div className="min-w-0">
              {driving ? (
                <h3 className="truncate text-sm font-semibold text-foreground">
                  {displayName}
                </h3>
              ) : (
                <h3 className="truncate text-sm font-semibold text-foreground">
                  <button
                    type="button"
                    onClick={onConfigure}
                    className="text-left outline-none after:absolute after:inset-0 after:rounded-[inherit] focus-visible:after:ring-2 focus-visible:after:ring-ring"
                  >
                    {displayName}
                  </button>
                </h3>
              )}
              <p className="text-sm text-muted-foreground">
                {summarizeBehavior(binding)}
              </p>
            </div>
          </div>

          {driving ? (
            <Badge
              variant={isActiveOutput ? "default" : "outline"}
              className="shrink-0 font-mono text-xs tabular-nums"
            >
              {binding.enabled ? (feedback?.label ?? "Idle") : "Paused"}
            </Badge>
          ) : (
            <div className="relative z-10 flex shrink-0 items-center gap-2">
              {!binding.enabled && <Badge variant="outline">Paused</Badge>}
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
                    aria-label={`More actions for ${displayName}`}
                  >
                    <EllipsisVerticalIcon />
                  </TooltipTrigger>
                  <TooltipContent>More</TooltipContent>
                </Tooltip>
                <MenuContent side="bottom" align="end">
                  <MenuItem value="configure">
                    <SlidersHorizontalIcon />
                    Configure
                  </MenuItem>
                  <MenuItem value="toggle-enabled">
                    {binding.enabled ? <PauseIcon /> : <PlayIcon />}
                    {binding.enabled ? "Pause" : "Resume"}
                  </MenuItem>
                  <MenuSeparator />
                  <MenuItem value="delete" className="text-destructive">
                    <Trash2Icon />
                    Delete
                  </MenuItem>
                </MenuContent>
              </Menu>
            </div>
          )}
        </div>

        {/* Visual wiring strip: Type and Controller Input -> Motor Target(s) */}
        <div className="recessed-well flex flex-wrap items-center justify-between gap-2 rounded-md px-3 py-2">
          <Badge variant="outline">{meta.label}</Badge>
          <div className="flex flex-wrap items-center gap-2">
            <InputChips binding={binding} />
            <ArrowRightIcon
              className="size-3.5 shrink-0 text-foreground"
              aria-hidden="true"
            />
            {binding.type === "differential" ? (
              <div className="flex flex-wrap items-center gap-2">
                <MotorChips
                  targets={binding.leftTargets}
                  hubsById={hubsById}
                  prefix="L"
                />
                <MotorChips
                  targets={binding.rightTargets}
                  hubsById={hubsById}
                  prefix="R"
                />
              </div>
            ) : (
              <MotorChips targets={binding.targets} hubsById={hubsById} />
            )}
          </div>
        </div>

        {/* Live output meter in Drive mode */}
        {driving && binding.enabled && (
          <div className="flex flex-col gap-1.5">
            {binding.type === "differential" ? (
              <>
                <BidirectionalBar value={feedback?.value ?? 0} label="L" />
                <BidirectionalBar
                  value={feedback?.secondaryValue ?? 0}
                  label="R"
                />
              </>
            ) : binding.type === "toggle" ? (
              <div className="grid grid-cols-2 gap-1.5">
                <div
                  className={cn(
                    "rounded-md border px-2.5 py-1 text-center text-xs font-semibold",
                    !(feedback?.active ?? false)
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border bg-secondary/40 text-foreground"
                  )}
                >
                  Collapsed
                </div>
                <div
                  className={cn(
                    "rounded-md border px-2.5 py-1 text-center text-xs font-semibold",
                    feedback?.active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-secondary/40 text-foreground"
                  )}
                >
                  Extended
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
