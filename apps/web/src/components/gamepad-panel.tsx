import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useLiveQuery } from "@tanstack/react-db"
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
import { cn } from "@workspace/ui/lib/utils"
import {
  AlertTriangleIcon,
  ChevronDownIcon,
  CopyIcon,
  DownloadIcon,
  EllipsisVerticalIcon,
  Gamepad2Icon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SquareIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react"

import {
  createDefaultControl,
  createId,
  createMotorTarget,
  exportProfileBundle,
  loadActiveProfileId,
  parseProfileBundle,
  saveActiveProfileId,
  useGamepadDb,
  type GamepadDbHandle,
} from "../lib/gamepad/db"
import {
  GamepadDriveEngine,
  captureBaseline,
  detectCapturedInput,
  snapshotGamepads,
  type ControlLiveFeedback,
  type CaptureBaseline,
  type GamepadSnapshot,
} from "../lib/gamepad/engine"
import {
  CONTROL_TYPE_META,
  getControlInputs,
  getControlTargets,
  type ControlType,
  type GamepadControl,
  type GamepadProfile,
} from "../lib/gamepad/types"
import type { HubEntry } from "../lib/hub-registry"
import type { CollectedDevices } from "./device-grids"
import {
  ControlTypeIcon,
  GamepadControlCard,
  type CaptureRequest,
} from "./gamepad-control-card"
import { GamepadControlDrawer } from "./gamepad-control-drawer"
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
  const { data: profilesData = [] } = useLiveQuery({
    query: (q) => q.from({ profiles: db.profiles }),
  })
  const { data: controlsData = [] } = useLiveQuery({
    query: (q) => q.from({ controls: db.controls }),
  })

  const profiles = useMemo(
    () => [...profilesData].sort((a, b) => a.createdAt - b.createdAt),
    [profilesData]
  )

  const [activeProfileId, setActiveProfileId] = useState<string | null>(() =>
    loadActiveProfileId()
  )
  const [mode, setMode] = useState<"edit" | "drive">("edit")
  const [failsafeReason, setFailsafeReason] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [renaming, setRenaming] = useState(false)
  const [renameDraft, setRenameDraft] = useState("")
  const [gamepads, setGamepads] = useState<GamepadSnapshot[]>([])
  const [selectedGamepadIndex, setSelectedGamepadIndex] = useState<
    number | null
  >(null)
  const [editingControlId, setEditingControlId] = useState<string | null>(null)
  const [hoveredControlId, setHoveredControlId] = useState<string | null>(null)
  const [activeCapture, setActiveCapture] = useState<CaptureRequest | null>(
    null
  )
  const [liveFeedback, setLiveFeedback] = useState<
    Map<string, ControlLiveFeedback>
  >(() => new Map())

  const engineRef = useRef(new GamepadDriveEngine(40))
  const captureBaselineRef = useRef<CaptureBaseline | null>(null)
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
    setActiveProfileId(profileId)
    saveActiveProfileId(profileId)
  }, [db, devices.motors, profiles.length])

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) ?? profiles[0] ?? null

  useEffect(() => {
    if (activeProfile && activeProfile.id !== activeProfileId) {
      setActiveProfileId(activeProfile.id)
      saveActiveProfileId(activeProfile.id)
    }
  }, [activeProfile, activeProfileId])

  const activeControls = useMemo(() => {
    if (!activeProfile) {
      return []
    }
    return controlsData
      .filter((b) => b.profileId === activeProfile.id)
      .sort((a, b) => a.order - b.order)
  }, [activeProfile, controlsData])

  const editingControl =
    activeControls.find((b) => b.id === editingControlId) ?? null

  const activeControlsRef = useRef(activeControls)
  activeControlsRef.current = activeControls
  const hubsRef = useRef(hubs)
  hubsRef.current = hubs
  const modeRef = useRef(mode)
  modeRef.current = mode
  const selectedGamepadIndexRef = useRef(selectedGamepadIndex)
  selectedGamepadIndexRef.current = selectedGamepadIndex
  const activeCaptureRef = useRef(activeCapture)
  activeCaptureRef.current = activeCapture

  const disarmWithFailsafe = useCallback((reason?: string) => {
    engineRef.current.stopProfileMotors(
      activeControlsRef.current,
      hubsRef.current,
      "brake"
    )
    engineRef.current.reset()
    setMode("edit")
    setLiveFeedback(new Map())
    if (reason) {
      setFailsafeReason(reason)
    }
  }, [])

  // Window blur, visibility change, pagehide, disconnect, and unmount failsafes
  useEffect(() => {
    const handleVisibility = () => {
      if (
        document.visibilityState !== "visible" &&
        modeRef.current === "drive"
      ) {
        disarmWithFailsafe(m.gamepad_failsafe_tab_hidden())
      }
    }
    const handleBlur = () => {
      if (modeRef.current === "drive") {
        disarmWithFailsafe(m.gamepad_failsafe_window_blur())
      }
    }
    const handlePageHide = () => {
      if (modeRef.current === "drive") {
        disarmWithFailsafe(m.gamepad_failsafe_page_hide())
      }
    }
    const handleGamepadDisconnected = (event: GamepadEvent) => {
      if (
        modeRef.current === "drive" &&
        event.gamepad.index === selectedGamepadIndexRef.current
      ) {
        disarmWithFailsafe(m.gamepad_failsafe_disconnected())
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && activeCaptureRef.current) {
        setActiveCapture(null)
        captureBaselineRef.current = null
      }
    }

    document.addEventListener("visibilitychange", handleVisibility)
    window.addEventListener("blur", handleBlur)
    window.addEventListener("pagehide", handlePageHide)
    window.addEventListener("gamepaddisconnected", handleGamepadDisconnected)
    window.addEventListener("keydown", handleKeyDown)

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility)
      window.removeEventListener("blur", handleBlur)
      window.removeEventListener("pagehide", handlePageHide)
      window.removeEventListener(
        "gamepaddisconnected",
        handleGamepadDisconnected
      )
      window.removeEventListener("keydown", handleKeyDown)
      engineRef.current.stopProfileMotors(
        activeControlsRef.current,
        hubsRef.current,
        "brake"
      )
    }
  }, [disarmWithFailsafe])

  // Animation-frame loop for smooth controller SVG visualizer, capture, and driving
  useEffect(() => {
    let rafId = 0
    let lastUiUpdateAt = 0

    const poll = () => {
      const snaps = snapshotGamepads()
      const now = performance.now()

      const activeIdx = selectedGamepadIndexRef.current
      const chosen =
        snaps.find((g) => g.index === activeIdx) ?? snaps[0] ?? null

      if (chosen && chosen.index !== activeIdx) {
        setSelectedGamepadIndex(chosen.index)
      } else if (!chosen && activeIdx !== null) {
        setSelectedGamepadIndex(null)
        if (modeRef.current === "drive") {
          disarmWithFailsafe(m.gamepad_failsafe_no_controller())
        }
      }

      // Press / move to bind capture
      const captureReq = activeCaptureRef.current
      if (captureReq && chosen) {
        if (!captureBaselineRef.current) {
          captureBaselineRef.current = captureBaseline(chosen)
        }
        const detected = detectCapturedInput(
          chosen,
          captureBaselineRef.current,
          captureReq.allowedKinds
        )
        if (detected) {
          captureReq.onCaptured(detected)
          setActiveCapture(null)
          captureBaselineRef.current = null
        }
      }

      // Live motor control dispatch when armed in Drive mode
      if (modeRef.current === "drive" && chosen) {
        const fb = engineRef.current.tick(
          chosen,
          activeControlsRef.current,
          hubsRef.current,
          Date.now()
        )
        if (now - lastUiUpdateAt >= 33) {
          setLiveFeedback(new Map(fb))
        }
      }

      // Smooth ~30 Hz UI update for responsive stick & trigger SVG visualization
      if (now - lastUiUpdateAt >= 33) {
        lastUiUpdateAt = now
        setGamepads(snaps)
      }

      rafId = window.requestAnimationFrame(poll)
    }

    rafId = window.requestAnimationFrame(poll)
    return () => {
      window.cancelAnimationFrame(rafId)
    }
  }, [disarmWithFailsafe])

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

  function handleModeChange(next: "edit" | "drive") {
    if (next === "drive") {
      if (gamepads.length === 0) {
        return
      }
      setEditingControlId(null)
      setActiveCapture(null)
      captureBaselineRef.current = null
      setFailsafeReason(null)
      engineRef.current.reset()
      setMode("drive")
    } else {
      disarmWithFailsafe()
    }
  }

  function handleSelectProfile(profileId: string) {
    if (mode === "drive") {
      disarmWithFailsafe()
    }
    setEditingControlId(null)
    setActiveProfileId(profileId)
    saveActiveProfileId(profileId)
    setRenaming(false)
  }

  function handleCreateProfile() {
    if (mode === "drive") {
      disarmWithFailsafe()
    }
    const now = Date.now()
    const id = createId("profile")
    const name = m.gamepad_new_profile_name({ number: profiles.length + 1 })
    db.profiles.insert({ id, name, createdAt: now, updatedAt: now })
    setEditingControlId(null)
    setActiveProfileId(id)
    saveActiveProfileId(id)
    setRenaming(true)
    setRenameDraft(name)
  }

  function handleDuplicateProfile() {
    if (!activeProfile) return
    if (mode === "drive") disarmWithFailsafe()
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
    setActiveProfileId(newId)
    saveActiveProfileId(newId)
  }

  function handleDeleteProfile() {
    if (!activeProfile || profiles.length <= 1) return
    if (mode === "drive") disarmWithFailsafe()
    for (const control of activeControls) {
      db.controls.delete(control.id)
    }
    db.profiles.delete(activeProfile.id)
    const remaining = profiles.find((p) => p.id !== activeProfile.id)
    setEditingControlId(null)
    setActiveProfileId(remaining?.id ?? null)
    saveActiveProfileId(remaining?.id ?? null)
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
    const first = devices.motors[0]
    const second = devices.motors[1]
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
      setActiveProfileId(profileId)
      saveActiveProfileId(profileId)
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : m.gamepad_import_error_fallback()
      )
    }
  }

  const connectedHubs = hubs.filter(
    (h) => h.snapshot.connectionState === "connected"
  )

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
          {mode === "drive" ? (
            <Button
              type="button"
              size="lg"
              onClick={() => handleModeChange("edit")}
              className="min-w-28 border-destructive bg-destructive px-5 font-semibold text-white shadow-sm ring-2 shadow-destructive/30 ring-destructive/20 transition-all hover:bg-destructive/90 focus-visible:border-destructive focus-visible:ring-destructive/30 dark:border-red-500/80 dark:bg-red-600 dark:ring-red-500/30 dark:hover:bg-red-500"
            >
              <SquareIcon
                data-icon="inline-start"
                className="size-3.5 fill-current"
              />
              {m.common_stop()}
            </Button>
          ) : gamepads.length === 0 ? (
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
                {m.gamepad_connect_to_drive_tooltip()}
              </TooltipContent>
            </Tooltip>
          ) : (
            <Button
              type="button"
              size="lg"
              onClick={() => handleModeChange("drive")}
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
              <h2 className="text-base font-semibold text-foreground">
                {m.gamepad_controls_heading()}
              </h2>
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
                      <span className="text-sm font-medium text-foreground">
                        {CONTROL_TYPE_META[type].label}{" "}
                        <span className="font-normal text-muted-foreground">
                          {m.gamepad_example_hint({
                            example: CONTROL_TYPE_META[type].example,
                          })}
                        </span>
                      </span>
                    </MenuItem>
                  ))}
                </MenuContent>
              </Menu>
            )}
          </div>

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
                  <h3 className="text-sm font-semibold text-foreground">
                    {m.gamepad_empty_controls_title()}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {m.gamepad_empty_controls_description()}
                  </p>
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
                        <div className="text-sm font-semibold text-foreground">
                          {CONTROL_TYPE_META[type].label}{" "}
                          <span className="font-normal text-muted-foreground">
                            {m.gamepad_example_hint({
                              example: CONTROL_TYPE_META[type].example,
                            })}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {CONTROL_TYPE_META[type].description}
                        </p>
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
                  selected={editingControlId === control.id}
                  hubs={hubs}
                  feedback={liveFeedback.get(control.id)}
                  onConfigure={() => setEditingControlId(control.id)}
                  onDelete={() => handleDeleteControl(control.id)}
                  onToggleEnabled={(enabled) =>
                    handleUpdateControl({ ...control, enabled })
                  }
                  onHoverChange={(hovered) =>
                    setHoveredControlId(hovered ? control.id : null)
                  }
                />
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Live Controller Stage */}
        <div className="flex min-w-0 flex-col gap-3 xl:sticky xl:top-6">
          <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-foreground">
                {m.gamepad_devices_heading()}
              </h2>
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
                      onClick={() => setSelectedGamepadIndex(gp.index)}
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
                capturing={activeCapture !== null}
                driving={mode === "drive"}
              />

              {mode === "drive" && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <ShieldCheckIcon className="size-4 shrink-0 text-primary" />
                  <span>{m.gamepad_drive_safety_note()}</span>
                </div>
              )}
              {mode === "edit" && activeGamepad && (
                <p className="text-sm text-muted-foreground">
                  {m.gamepad_edit_ready_prefix()}
                  <strong className="text-foreground">
                    {m.gamepad_drive_button()}
                  </strong>
                  {m.gamepad_edit_ready_suffix()}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Right-Side Slide-Over Drawer for Control Configuration */}
      <GamepadControlDrawer
        control={editingControl}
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
        onRequestCapture={(req) => {
          captureBaselineRef.current = null
          setActiveCapture(req)
        }}
        onCancelCapture={() => {
          setActiveCapture(null)
          captureBaselineRef.current = null
        }}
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
  const db = useGamepadDb()

  if (!db) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Gamepad2Icon className="size-5" />
            {m.nav_gamepad()}
          </CardTitle>
        </CardHeader>
      </Card>
    )
  }

  return <GamepadWorkspace db={db} hubs={hubs} devices={devices} />
}
