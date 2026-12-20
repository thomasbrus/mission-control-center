import { useEffect, useMemo, useRef, useState } from "react"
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
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Input } from "@workspace/ui/components/input"
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@workspace/ui/components/menu"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import { Text } from "@workspace/ui/components/text"
import { cn } from "@workspace/ui/lib/utils"
import {
  AlertTriangleIcon,
  ChevronDownIcon,
  CopyIcon,
  DownloadIcon,
  EllipsisVerticalIcon,
  Gamepad2Icon,
  KeyboardIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react"

import {
  createDefaultControl,
  createId,
  createMotorTarget,
  exportProfileBundle,
  parseProfileBundle,
  type GamepadDbHandle,
} from "../lib/gamepad/db"
import {
  CONTROL_TYPE_META,
  findMotorTargetConflicts,
  formatKeyboardKey,
  getControlInputs,
  getControlKeyboardBindings,
  getControlTargets,
  getMotorTargetKey,
  profileHasEnabledControls,
  profileHasReadyControls,
  profileUsesKeyboard,
  type ControlType,
  type GamepadControl,
  type GamepadProfile,
} from "../lib/gamepad/types"
import type { HubEntry } from "../lib/hub-registry"
import type { CollectedDevices } from "./device-grids"
import { ControlTypeIcon, GamepadControlCard } from "./gamepad-control-card"
import { GamepadControlDrawer } from "./gamepad-control-drawer"
import { useGamepadDrive, useGamepadLive } from "./gamepad-drive-provider"
import { m } from "../paraglide/messages"
import { GamepadVisualizer, formatGamepadName } from "./gamepad-visualizer"

const CONTROL_TYPES: readonly ControlType[] = [
  "speed",
  "servo",
  "differential",
  "two-position",
  "stepper",
]

function GamepadWorkspace({
  db,
  hubs,
  devices,
}: {
  db: GamepadDbHandle
  hubs: readonly HubEntry[]
  devices: CollectedDevices
}) {
  const {
    profiles,
    activeProfile,
    activeControls,
    selectProfile,
    mode,
    failsafeReason,
    startDriving,
    selectedGamepadIndex,
    selectGamepad,
    activeCapture,
    requestCapture,
    cancelCapture,
    setOnScreenValues,
    triggerOnScreenAction,
    clearOnScreenControl,
  } = useGamepadDrive()
  const { gamepads, liveFeedback, pressedKeys } = useGamepadLive()

  const [importError, setImportError] = useState<string | null>(null)
  const [renaming, setRenaming] = useState(false)
  const [renameDraft, setRenameDraft] = useState("")
  const [editingControlId, setEditingControlId] = useState<string | null>(null)
  const [hoveredControlId, setHoveredControlId] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const seededRef = useRef(false)

  // Seed a starter profile on first visit if empty
  useEffect(() => {
    if (seededRef.current || profiles.length > 0) {
      return
    }
    seededRef.current = true
    const now = Date.now()
    const profileId = createId("profile")
    const starter: GamepadProfile = {
      id: profileId,
      name: m.gamepad_default_profile_name(),
      createdAt: now,
      updatedAt: now,
    }
    db.profiles.insert(starter)

    const firstMotor = devices.motors[0]
    const defaultTarget = firstMotor
      ? createMotorTarget(
          firstMotor.entry.id,
          firstMotor.entry.displayName,
          firstMotor.port
        )
      : undefined
    db.controls.insert(
      createDefaultControl(profileId, "speed", 0, defaultTarget)
    )
    selectProfile(profileId)
  }, [db, devices.motors, profiles.length, selectProfile])

  const editingControl =
    activeControls.find((b) => b.id === editingControlId) ?? null

  const activeGamepad =
    gamepads.find((g) => g.index === selectedGamepadIndex) ??
    gamepads[0] ??
    null

  const allMappedInputs = useMemo(
    () =>
      activeControls
        .filter((b) => b.enabled)
        .flatMap((b) => getControlInputs(b)),
    [activeControls]
  )

  const focusedControlId = editingControlId ?? hoveredControlId
  const focusedInputs = useMemo(() => {
    if (!focusedControlId) return []
    const match = activeControls.find((b) => b.id === focusedControlId)
    return match ? getControlInputs(match) : []
  }, [activeControls, focusedControlId])

  const offlineHubs = useMemo(() => {
    const connectedIds = new Set(
      hubs
        .filter((h) => h.snapshot.connectionState === "connected")
        .map((h) => h.id)
    )
    const missing = new Map<string, string>()
    for (const control of activeControls) {
      for (const target of getControlTargets(control)) {
        if (!connectedIds.has(target.hubId)) {
          missing.set(target.hubId, target.hubName)
        }
      }
    }
    return Array.from(missing.entries()).map(([id, name]) => ({ id, name }))
  }, [activeControls, hubs])

  function handleStartDriving() {
    setEditingControlId(null)
    startDriving()
  }

  function handleSelectProfile(profileId: string) {
    setEditingControlId(null)
    selectProfile(profileId)
    setRenaming(false)
  }

  function handleCreateProfile() {
    const now = Date.now()
    const id = createId("profile")
    const name = m.gamepad_new_profile_name({ number: profiles.length + 1 })
    db.profiles.insert({ id, name, createdAt: now, updatedAt: now })
    setEditingControlId(null)
    selectProfile(id)
    setRenaming(true)
    setRenameDraft(name)
  }

  function handleDuplicateProfile() {
    if (!activeProfile) return
    const now = Date.now()
    const newId = createId("profile")
    db.profiles.insert({
      id: newId,
      name: m.gamepad_profile_copy_name({ name: activeProfile.name }),
      createdAt: now,
      updatedAt: now,
    })
    for (const control of activeControls) {
      db.controls.insert({
        ...control,
        id: createId("control"),
        profileId: newId,
        createdAt: now,
      })
    }
    setEditingControlId(null)
    selectProfile(newId)
  }

  function handleDeleteProfile() {
    if (!activeProfile || profiles.length <= 1) return
    for (const control of activeControls) {
      db.controls.delete(control.id)
    }
    db.profiles.delete(activeProfile.id)
    const remaining = profiles.find((p) => p.id !== activeProfile.id)
    setEditingControlId(null)
    selectProfile(remaining?.id ?? null)
  }

  function handleCommitRename() {
    if (!activeProfile) {
      setRenaming(false)
      return
    }
    const trimmed = renameDraft.trim()
    if (trimmed && trimmed !== activeProfile.name) {
      db.profiles.update(activeProfile.id, (draft) => {
        draft.name = trimmed
        draft.updatedAt = Date.now()
      })
    }
    setRenaming(false)
  }

  function handleAddControl(type: ControlType) {
    if (!activeProfile) return
    const usedMotorKeys = new Set<string>()
    for (const control of activeControls) {
      if (!control.enabled) continue
      for (const target of getControlTargets(control)) {
        usedMotorKeys.add(getMotorTargetKey(target))
      }
    }
    const availableMotors = devices.motors.filter(
      (item) => !usedMotorKeys.has(`${item.entry.id}:${item.port}`)
    )
    const first = availableMotors[0]
    const second = availableMotors[1]
    const t1 = first
      ? createMotorTarget(first.entry.id, first.entry.displayName, first.port)
      : undefined
    const t2 = second
      ? createMotorTarget(
          second.entry.id,
          second.entry.displayName,
          second.port
        )
      : undefined
    const nextOrder =
      activeControls.length > 0
        ? Math.max(...activeControls.map((b) => b.order)) + 1
        : 0
    const created = createDefaultControl(
      activeProfile.id,
      type,
      nextOrder,
      t1,
      t2
    )
    db.controls.insert(created)
    db.profiles.update(activeProfile.id, (draft) => {
      draft.updatedAt = Date.now()
    })
    setEditingControlId(created.id)
  }

  function handleUpdateControl(next: GamepadControl) {
    db.controls.update(next.id, (draft) => {
      Object.assign(draft, next)
    })
    if (activeProfile) {
      db.profiles.update(activeProfile.id, (draft) => {
        draft.updatedAt = Date.now()
      })
    }
  }

  function handleDeleteControl(id: string) {
    db.controls.delete(id)
    if (editingControlId === id) {
      setEditingControlId(null)
    }
  }

  function handleReassignHub(fromHubId: string, toHub: HubEntry) {
    for (const control of activeControls) {
      if (control.type === "differential") {
        const leftChanged = control.leftTargets.some(
          (t) => t.hubId === fromHubId
        )
        const rightChanged = control.rightTargets.some(
          (t) => t.hubId === fromHubId
        )
        if (!leftChanged && !rightChanged) continue
        handleUpdateControl({
          ...control,
          leftTargets: control.leftTargets.map((t) =>
            t.hubId === fromHubId
              ? { ...t, hubId: toHub.id, hubName: toHub.displayName }
              : t
          ),
          rightTargets: control.rightTargets.map((t) =>
            t.hubId === fromHubId
              ? { ...t, hubId: toHub.id, hubName: toHub.displayName }
              : t
          ),
        })
      } else {
        if (!control.targets.some((t) => t.hubId === fromHubId)) continue
        handleUpdateControl({
          ...control,
          targets: control.targets.map((t) =>
            t.hubId === fromHubId
              ? { ...t, hubId: toHub.id, hubName: toHub.displayName }
              : t
          ),
        })
      }
    }
  }

  function handleExportProfile() {
    if (!activeProfile) return
    const json = exportProfileBundle(activeProfile, activeControls)
    const blob = new Blob([json], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${activeProfile.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "profile"}.gamepad.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function handleImportFile(file: File) {
    setImportError(null)
    try {
      const text = await file.text()
      const bundle = parseProfileBundle(text)
      const now = Date.now()
      const profileId = createId("profile")
      db.profiles.insert({
        id: profileId,
        name: bundle.profile.name,
        createdAt: now,
        updatedAt: now,
      })
      bundle.controls.forEach((b, idx) => {
        db.controls.insert({
          ...(b as GamepadControl),
          id: createId("control"),
          profileId,
          order: idx,
        })
      })
      setEditingControlId(null)
      selectProfile(profileId)
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : m.gamepad_import_error_fallback()
      )
    }
  }

  const connectedHubs = hubs.filter(
    (h) => h.snapshot.connectionState === "connected"
  )
  const hubsById = new Map(hubs.map((h) => [h.id, h]))
  const motorConflicts = findMotorTargetConflicts(activeControls)
  const conflictingMotorKeys = new Set(motorConflicts.map((c) => c.key))
  const hasEnabledControls = profileHasEnabledControls(activeControls)
  const gamepadConnected = gamepads.length > 0
  const hasReadyControls = profileHasReadyControls(
    activeControls,
    gamepadConnected
  )
  const usesKeyboard = profileUsesKeyboard(activeControls)
  const driveDisabledReason =
    motorConflicts.length > 0
      ? m.controls_conflict_drive_blocked()
      : activeControls.length === 0
        ? m.gamepad_add_control_to_drive_tooltip()
        : !hasEnabledControls
          ? m.gamepad_activate_control_to_drive_tooltip()
          : !hasReadyControls
            ? m.gamepad_connect_to_drive_tooltip()
            : null

  return (
    <div className="flex flex-col gap-4">
      {/* Top Workspace Toolbar: Profile Switcher & Drive / Stop Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {renaming ? (
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                handleCommitRename()
              }}
            >
              <Input
                aria-label={m.gamepad_profile_name_aria()}
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                autoFocus
                className="w-56"
              />
              <Button type="submit">{m.common_save()}</Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setRenaming(false)}
              >
                {m.common_cancel()}
              </Button>
            </form>
          ) : (
            <>
              <div className="min-w-52">
                <Select
                  items={profiles.map((p) => ({
                    value: p.id,
                    label: p.name,
                  }))}
                  value={activeProfile?.id ?? ""}
                  onValueChange={(val) => {
                    if (val) handleSelectProfile(val)
                  }}
                >
                  <SelectTrigger aria-label={m.gamepad_active_profile_aria()}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {profiles.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {mode === "edit" && (
                <>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          aria-label={m.gamepad_new_profile_label()}
                          onClick={handleCreateProfile}
                        />
                      }
                    >
                      <PlusIcon className="size-4" />
                    </TooltipTrigger>
                    <TooltipContent>
                      {m.gamepad_new_profile_label()}
                    </TooltipContent>
                  </Tooltip>

                  {activeProfile && (
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            aria-label={m.gamepad_rename_profile_aria()}
                            onClick={() => {
                              setRenameDraft(activeProfile.name)
                              setRenaming(true)
                            }}
                          />
                        }
                      >
                        <PencilIcon className="size-3.5" />
                      </TooltipTrigger>
                      <TooltipContent>{m.common_rename()}</TooltipContent>
                    </Tooltip>
                  )}

                  <Menu>
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          <MenuTrigger
                            render={
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                aria-label={m.gamepad_profile_options_aria()}
                              />
                            }
                          />
                        }
                      >
                        <EllipsisVerticalIcon className="size-4" />
                      </TooltipTrigger>
                      <TooltipContent>{m.common_more()}</TooltipContent>
                    </Tooltip>
                    <MenuContent side="bottom" align="start">
                      <MenuItem
                        disabled={!activeProfile}
                        onClick={handleDuplicateProfile}
                      >
                        <CopyIcon />
                        {m.gamepad_duplicate_profile()}
                      </MenuItem>
                      <MenuItem
                        disabled={!activeProfile}
                        onClick={handleExportProfile}
                      >
                        <DownloadIcon />
                        {m.gamepad_export_profile()}
                      </MenuItem>
                      <MenuItem onClick={() => fileInputRef.current?.click()}>
                        <UploadIcon />
                        {m.gamepad_import_profile()}
                      </MenuItem>
                      <MenuSeparator />
                      <MenuItem
                        disabled={!activeProfile || profiles.length <= 1}
                        onClick={handleDeleteProfile}
                        className="text-destructive"
                      >
                        <Trash2Icon />
                        {m.gamepad_delete_profile()}
                      </MenuItem>
                    </MenuContent>
                  </Menu>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) {
                        void handleImportFile(file)
                        e.target.value = ""
                      }
                    }}
                  />
                </>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {driveDisabledReason ? (
            <Tooltip>
              <TooltipTrigger
                render={<span className="inline-flex cursor-not-allowed" />}
              >
                <Button
                  type="button"
                  size="lg"
                  disabled
                  className="min-w-28 border-emerald-600 bg-emerald-600 px-5 font-semibold text-white dark:border-emerald-500/80 dark:bg-emerald-600"
                >
                  <PlayIcon
                    data-icon="inline-start"
                    className="size-3.5 fill-current"
                  />
                  {m.gamepad_drive_button()}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="end">
                {driveDisabledReason}
              </TooltipContent>
            </Tooltip>
          ) : (
            <Button
              type="button"
              size="lg"
              disabled={mode === "drive"}
              onClick={handleStartDriving}
              className="min-w-28 border-emerald-600 bg-emerald-600 px-5 font-semibold text-white shadow-sm shadow-emerald-600/25 transition-all hover:bg-emerald-700 hover:shadow-md hover:shadow-emerald-600/30 focus-visible:border-emerald-600 focus-visible:ring-emerald-600/30 dark:border-emerald-500/80 dark:bg-emerald-600 dark:shadow-emerald-500/20 dark:hover:bg-emerald-500"
            >
              <PlayIcon
                data-icon="inline-start"
                className="size-3.5 fill-current"
              />
              {m.gamepad_drive_button()}
            </Button>
          )}
        </div>
      </div>

      {failsafeReason && (
        <Alert>
          <ShieldAlertIcon className="size-4" />
          <AlertTitle>{m.gamepad_motors_stopped_title()}</AlertTitle>
          <AlertDescription>{failsafeReason}</AlertDescription>
        </Alert>
      )}

      {importError && (
        <Alert variant="destructive">
          <AlertTriangleIcon className="size-4" />
          <AlertTitle>{m.gamepad_import_error_title()}</AlertTitle>
          <AlertDescription>{importError}</AlertDescription>
        </Alert>
      )}

      {/* Main Two-Column Cockpit */}
      <div className="grid items-start gap-4 xl:grid-cols-[1fr_minmax(360px,480px)]">
        {/* Left Column: Controls List */}
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Text variant="title">{m.gamepad_controls_heading()}</Text>
              <Badge variant="outline" className="font-mono text-foreground">
                {activeControls.length}
              </Badge>
            </div>

            {mode === "edit" && (
              <Menu>
                <MenuTrigger render={<Button type="button" size="sm" />}>
                  <PlusIcon className="size-4" />
                  {m.gamepad_add_control()}
                  <ChevronDownIcon className="size-3.5 opacity-80" />
                </MenuTrigger>
                <MenuContent side="bottom" align="end" className="min-w-64">
                  {CONTROL_TYPES.map((type) => (
                    <MenuItem
                      key={type}
                      onClick={() => handleAddControl(type)}
                      className="items-center py-2"
                    >
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-sm border border-border bg-secondary text-foreground">
                        <ControlTypeIcon type={type} className="size-4" />
                      </span>
                      <Text variant="label">
                        {CONTROL_TYPE_META[type].label}{" "}
                        <span className="font-normal text-muted-foreground">
                          {m.gamepad_example_hint({
                            example: CONTROL_TYPE_META[type].example,
                          })}
                        </span>
                      </Text>
                    </MenuItem>
                  ))}
                </MenuContent>
              </Menu>
            )}
          </div>

          {mode === "edit" && motorConflicts.length > 0 && (
            <Alert variant="destructive">
              <AlertTriangleIcon className="size-4" />
              <AlertTitle>{m.controls_conflict_title()}</AlertTitle>
              <AlertDescription className="flex flex-col gap-1.5">
                <p>{m.controls_conflict_description()}</p>
                <ul className="list-disc pl-4">
                  {motorConflicts.map((conflict) => {
                    const hubLabel =
                      hubsById.get(conflict.hubId)?.displayName ??
                      conflict.hubName
                    const controlsLabel =
                      conflict.sameControlOverlap &&
                      conflict.controlNames.length === 1
                        ? m.controls_conflict_left_right({
                            control: conflict.controlNames[0]!,
                          })
                        : conflict.controlNames.join(", ")
                    return (
                      <li key={conflict.key}>
                        {m.controls_conflict_entry({
                          hub: hubLabel,
                          port: conflict.port,
                          controls: controlsLabel,
                        })}
                      </li>
                    )
                  })}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {mode === "edit" &&
            offlineHubs.length > 0 &&
            connectedHubs.length > 0 && (
              <Alert>
                <AlertTriangleIcon className="size-4" />
                <AlertTitle>{m.gamepad_offline_hub_title()}</AlertTitle>
                <AlertDescription className="flex flex-col gap-2">
                  {offlineHubs.map((missing) => (
                    <div
                      key={missing.id}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <span>
                        {m.gamepad_offline_hub_prefix()}
                        <strong>{missing.name}</strong>
                        {m.gamepad_offline_hub_suffix()}
                      </span>
                      {connectedHubs.map((hub) => (
                        <Button
                          key={hub.id}
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleReassignHub(missing.id, hub)}
                        >
                          {hub.displayName}
                        </Button>
                      ))}
                    </div>
                  ))}
                </AlertDescription>
              </Alert>
            )}

          {activeControls.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col gap-3 py-2">
                <div>
                  <Text variant="heading">
                    {m.gamepad_empty_controls_title()}
                  </Text>
                  <Text variant="muted">
                    {m.gamepad_empty_controls_description()}
                  </Text>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {CONTROL_TYPES.map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => handleAddControl(type)}
                      className="tactile-cap flex items-start gap-3 rounded-md border border-border bg-secondary/40 p-3 text-left transition-colors hover:border-primary/50 hover:bg-secondary"
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-card text-foreground">
                        <ControlTypeIcon type={type} className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <Text as="div" variant="heading">
                          {CONTROL_TYPE_META[type].label}{" "}
                          <span className="font-normal text-muted-foreground">
                            {m.gamepad_example_hint({
                              example: CONTROL_TYPE_META[type].example,
                            })}
                          </span>
                        </Text>
                        <Text variant="muted">
                          {CONTROL_TYPE_META[type].description}
                        </Text>
                      </div>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="flex flex-col gap-2.5">
              {activeControls.map((control) => (
                <GamepadControlCard
                  key={control.id}
                  control={control}
                  driving={mode === "drive"}
                  gamepadConnected={gamepadConnected}
                  selected={editingControlId === control.id}
                  hubs={hubs}
                  conflictingMotorKeys={
                    control.enabled ? conflictingMotorKeys : undefined
                  }
                  feedback={liveFeedback.get(control.id)}
                  pressedKeys={pressedKeys}
                  onConfigure={() => setEditingControlId(control.id)}
                  onDelete={() => handleDeleteControl(control.id)}
                  onToggleEnabled={(enabled) =>
                    handleUpdateControl({ ...control, enabled })
                  }
                  onHoverChange={(hovered) =>
                    setHoveredControlId(hovered ? control.id : null)
                  }
                  onScreenValuesChange={(primary, secondary) =>
                    setOnScreenValues(control.id, primary, secondary)
                  }
                  onScreenTrigger={(channel) =>
                    triggerOnScreenAction(control.id, channel)
                  }
                  onScreenClear={() => clearOnScreenControl(control.id)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Live Controller Stage */}
        <div className="flex min-w-0 flex-col gap-3 xl:sticky xl:top-6">
          <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Text variant="title">{m.gamepad_devices_heading()}</Text>
              <Badge variant="outline" className="font-mono text-foreground">
                {gamepads.length}
              </Badge>
            </div>
          </div>

          <Card
            className={cn(
              mode === "drive" &&
                "bg-gradient-to-br from-primary/[0.07] via-transparent to-transparent ring-1 ring-primary/40 dark:from-primary/15"
            )}
          >
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex min-w-0 items-center gap-2">
                  <Gamepad2Icon className="size-4 shrink-0 text-primary" />
                  <span className="truncate">
                    {activeGamepad
                      ? formatGamepadName(activeGamepad.id)
                      : m.gamepad_controller_fallback()}
                  </span>
                </CardTitle>

                {mode === "drive" ? (
                  <Badge variant="default" className="gap-1.5">
                    <span
                      aria-hidden="true"
                      className="size-1.5 animate-pulse rounded-full bg-primary-foreground"
                    />
                    {m.gamepad_status_driving()}
                  </Badge>
                ) : activeGamepad ? (
                  <Badge variant="outline" className="gap-1.5 text-foreground">
                    <span
                      aria-hidden="true"
                      className="size-1.5 rounded-full bg-emerald-500"
                    />
                    {m.common_connected()}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="gap-1.5 text-foreground">
                    <span
                      aria-hidden="true"
                      className="size-1.5 animate-pulse rounded-full bg-primary"
                    />
                    {m.gamepad_status_press_button()}
                  </Badge>
                )}
              </div>

              {gamepads.length > 1 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {gamepads.map((gp, idx) => (
                    <button
                      key={gp.index}
                      type="button"
                      onClick={() => selectGamepad(gp.index)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                        gp.index === activeGamepad?.index
                          ? "border-primary bg-primary/15 text-foreground"
                          : "border-border bg-secondary/50 text-foreground hover:bg-secondary"
                      )}
                    >
                      <span className="font-mono font-bold">#{idx + 1}</span>
                      <span className="max-w-36 truncate">
                        {formatGamepadName(gp.id)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </CardHeader>

            <CardContent className="flex flex-col gap-3">
              <GamepadVisualizer
                gamepad={activeGamepad}
                mappedInputs={allMappedInputs}
                focusedInputs={focusedInputs}
                capturing={activeCapture?.source === "gamepad"}
                driving={mode === "drive"}
              />

              {mode === "drive" && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <ShieldCheckIcon className="size-4 shrink-0 text-primary" />
                  <span>{m.gamepad_drive_safety_note()}</span>
                </div>
              )}
              {mode === "edit" && activeGamepad && (
                <Text variant="muted">
                  {m.gamepad_edit_ready_prefix()}
                  <strong className="text-foreground">
                    {m.gamepad_drive_button()}
                  </strong>
                  {m.gamepad_edit_ready_suffix()}
                </Text>
              )}
              {mode === "edit" && !activeGamepad && !driveDisabledReason && (
                <Text variant="muted">
                  {m.gamepad_edit_ready_general_prefix()}
                  <strong className="text-foreground">
                    {m.gamepad_drive_button()}
                  </strong>
                  {m.gamepad_edit_ready_general_suffix()}
                </Text>
              )}
            </CardContent>
          </Card>

          {usesKeyboard && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2">
                  <KeyboardIcon className="size-4 shrink-0 text-primary" />
                  {m.controls_keyboard_summary_heading()}
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="flex flex-col gap-2">
                  {activeControls
                    .filter(
                      (c) =>
                        c.enabled && getControlKeyboardBindings(c).length > 0
                    )
                    .map((control) => (
                      <div
                        key={control.id}
                        className="flex items-center justify-between gap-2"
                      >
                        <Text variant="label" className="truncate">
                          {control.name ||
                            CONTROL_TYPE_META[control.type].label}
                        </Text>
                        <div className="flex flex-wrap justify-end gap-1">
                          {getControlKeyboardBindings(control).map(
                            (binding, idx) => {
                              const active =
                                mode === "drive" &&
                                pressedKeys.has(binding.code)
                              return (
                                <kbd
                                  key={`${binding.code}-${idx}`}
                                  className={cn(
                                    "inline-flex items-center rounded-sm border px-1.5 py-0.5 font-mono text-xs font-semibold transition-colors",
                                    active
                                      ? "border-primary bg-primary text-primary-foreground"
                                      : "border-border bg-secondary text-foreground"
                                  )}
                                >
                                  {formatKeyboardKey(binding)}
                                </kbd>
                              )
                            }
                          )}
                        </div>
                      </div>
                    ))}
                </div>
                <Text variant="muted">{m.controls_keyboard_active_hint()}</Text>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Right-Side Slide-Over Drawer for Control Configuration */}
      <GamepadControlDrawer
        control={editingControl}
        allControls={activeControls}
        open={editingControl !== null && mode === "edit"}
        onOpenChange={(open) => {
          if (!open) {
            setEditingControlId(null)
          }
        }}
        hubs={hubs}
        devices={devices}
        activeCapture={activeCapture}
        canCapture={gamepads.length > 0}
        onRequestCapture={requestCapture}
        onCancelCapture={cancelCapture}
        onUpdate={handleUpdateControl}
      />
    </div>
  )
}

export function GamepadPanel({
  hubs,
  devices,
}: {
  hubs: readonly HubEntry[]
  devices: CollectedDevices
}) {
  const { db } = useGamepadDrive()

  if (!db) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Gamepad2Icon className="size-5" />
            {m.nav_controls()}
          </CardTitle>
        </CardHeader>
      </Card>
    )
  }

  return <GamepadWorkspace db={db} hubs={hubs} devices={devices} />
}
