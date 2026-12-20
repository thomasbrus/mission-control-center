import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { useLiveQuery } from "@tanstack/react-db"

import {
  loadActiveProfileId,
  saveActiveProfileId,
  useGamepadDb,
  type GamepadDbHandle,
} from "../lib/gamepad/db"
import {
  GamepadDriveEngine,
  captureBaseline,
  detectCapturedInput,
  snapshotGamepads,
  type CaptureBaseline,
  type ControlLiveFeedback,
  type GamepadSnapshot,
  type OnScreenControlState,
} from "../lib/gamepad/engine"
import {
  findMotorTargetConflicts,
  getBoundKeyboardCodes,
  profileHasReadyControls,
  profileNeedsGamepad,
  type GamepadControl,
  type GamepadInputSource,
  type GamepadProfile,
  type KeyboardKeyBinding,
} from "../lib/gamepad/types"
import type { HubEntry } from "../lib/hub-registry"
import { m } from "../paraglide/messages"

export type DriveMode = "edit" | "drive"

export type CaptureRequest =
  | {
      readonly source: "gamepad"
      readonly controlId: string
      readonly slot: string
      readonly allowedKinds: readonly ("axis" | "button")[]
      readonly onCaptured: (input: GamepadInputSource) => void
    }
  | {
      readonly source: "keyboard"
      readonly controlId: string
      readonly slot: string
      readonly onCaptured: (binding: KeyboardKeyBinding) => void
    }

interface GamepadDriveContextValue {
  db: GamepadDbHandle | null
  profiles: GamepadProfile[]
  activeProfile: GamepadProfile | null
  activeControls: GamepadControl[]
  selectProfile: (profileId: string | null) => void
  mode: DriveMode
  failsafeReason: string | null
  startDriving: () => void
  stopDriving: (reason?: string) => void
  selectedGamepadIndex: number | null
  selectGamepad: (index: number) => void
  activeCapture: CaptureRequest | null
  requestCapture: (request: CaptureRequest) => void
  cancelCapture: () => void
  setOnScreenValues: (
    controlId: string,
    primary: number,
    secondary?: number
  ) => void
  triggerOnScreenAction: (
    controlId: string,
    channel: "primary" | "secondary"
  ) => void
  clearOnScreenControl: (controlId: string) => void
  watchLive: () => () => void
}

interface GamepadLiveContextValue {
  gamepads: GamepadSnapshot[]
  liveFeedback: Map<string, ControlLiveFeedback>
  pressedKeys: ReadonlySet<string>
}

const GamepadDriveContext = createContext<GamepadDriveContextValue | null>(null)
const GamepadLiveContext = createContext<GamepadLiveContextValue>({
  gamepads: [],
  liveFeedback: new Map(),
  pressedKeys: new Set(),
})

export function useGamepadDrive() {
  const context = useContext(GamepadDriveContext)
  if (!context) {
    throw new Error("useGamepadDrive must be used inside GamepadDriveProvider")
  }
  return context
}

/** Subscribes to ~30 Hz controller and live feedback snapshots; polling pauses without watchers unless driving. */
export function useGamepadLive() {
  const { watchLive } = useGamepadDrive()
  useEffect(() => watchLive(), [watchLive])
  return useContext(GamepadLiveContext)
}

const UI_UPDATE_INTERVAL_MS = 33

const IGNORED_CAPTURE_CODES = new Set([
  "ControlLeft",
  "ControlRight",
  "MetaLeft",
  "MetaRight",
  "AltLeft",
  "AltRight",
  "OSLeft",
  "OSRight",
  "CapsLock",
])

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false
  }
  const tag = target.tagName
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true
  }
  if (target.isContentEditable) {
    return true
  }
  return Boolean(target.closest('[contenteditable="true"]'))
}

function emptyOnScreenState(): OnScreenControlState {
  return {
    primary: 0,
    secondary: 0,
    triggerPrimary: 0,
    triggerSecondary: 0,
  }
}

export function GamepadDriveProvider({
  hubs,
  keyboardActive = true,
  children,
}: {
  hubs: readonly HubEntry[]
  keyboardActive?: boolean
  children: ReactNode
}) {
  const db = useGamepadDb()

  const { data: profilesData = [] } = useLiveQuery({
    query: (q) => (db ? q.from({ profiles: db.profiles }) : undefined),
  })
  const { data: controlsData = [] } = useLiveQuery({
    query: (q) => (db ? q.from({ controls: db.controls }) : undefined),
  })

  const [activeProfileId, setActiveProfileId] = useState<string | null>(() =>
    loadActiveProfileId()
  )
  const [mode, setMode] = useState<DriveMode>("edit")
  const [failsafeReason, setFailsafeReason] = useState<string | null>(null)
  const [selectedGamepadIndex, setSelectedGamepadIndex] = useState<
    number | null
  >(null)
  const [activeCapture, setActiveCapture] = useState<CaptureRequest | null>(
    null
  )
  const [watcherCount, setWatcherCount] = useState(0)
  const [gamepads, setGamepads] = useState<GamepadSnapshot[]>([])
  const [liveFeedback, setLiveFeedback] = useState<
    Map<string, ControlLiveFeedback>
  >(() => new Map())
  const [pressedKeys, setPressedKeys] = useState<ReadonlySet<string>>(
    () => new Set()
  )

  const engineRef = useRef(new GamepadDriveEngine(40))
  const captureBaselineRef = useRef<CaptureBaseline | null>(null)
  const pressedKeysRef = useRef(new Set<string>())
  const onScreenStatesRef = useRef(new Map<string, OnScreenControlState>())

  const profiles = [...profilesData].sort((a, b) => a.createdAt - b.createdAt)
  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) ?? profiles[0] ?? null
  const activeControls = activeProfile
    ? controlsData
        .filter((c) => c.profileId === activeProfile.id)
        .sort((a, b) => a.order - b.order)
    : []

  useEffect(() => {
    if (activeProfile && activeProfile.id !== activeProfileId) {
      setActiveProfileId(activeProfile.id)
      saveActiveProfileId(activeProfile.id)
    }
  }, [activeProfile, activeProfileId])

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
  const watcherCountRef = useRef(watcherCount)
  watcherCountRef.current = watcherCount
  const keyboardActiveRef = useRef(keyboardActive)
  keyboardActiveRef.current = keyboardActive

  function clearTransientInputs() {
    pressedKeysRef.current.clear()
    onScreenStatesRef.current.clear()
    setPressedKeys(new Set())
  }

  // Clear held keyboard/on-screen inputs when leaving the Controls page
  useEffect(() => {
    if (!keyboardActive) {
      pressedKeysRef.current.clear()
      onScreenStatesRef.current.clear()
      setPressedKeys(new Set())
    }
  }, [keyboardActive])

  function stopDriving(reason?: string) {
    clearTransientInputs()
    engineRef.current.stopProfileMotors(
      activeControlsRef.current,
      hubsRef.current,
      "brake"
    )
    engineRef.current.reset()
    modeRef.current = "edit"
    setMode("edit")
    setLiveFeedback(new Map())
    if (reason) {
      setFailsafeReason(reason)
    }
  }
  const stopDrivingRef = useRef(stopDriving)
  stopDrivingRef.current = stopDriving

  function cancelCapture() {
    setActiveCapture(null)
    captureBaselineRef.current = null
  }

  function startDriving() {
    const controls = activeControlsRef.current
    if (
      !profileHasReadyControls(controls, snapshotGamepads().length > 0) ||
      findMotorTargetConflicts(controls).length > 0
    ) {
      return
    }
    cancelCapture()
    clearTransientInputs()
    setFailsafeReason(null)
    engineRef.current.reset()
    modeRef.current = "drive"
    setMode("drive")
  }

  function selectProfile(profileId: string | null) {
    if (modeRef.current === "drive") {
      stopDriving()
    }
    setActiveProfileId(profileId)
    saveActiveProfileId(profileId)
  }

  function requestCapture(request: CaptureRequest) {
    captureBaselineRef.current = null
    setActiveCapture(request)
  }

  function setOnScreenValues(
    controlId: string,
    primary: number,
    secondary = 0
  ) {
    if (modeRef.current !== "drive") {
      return
    }
    const prev =
      onScreenStatesRef.current.get(controlId) ?? emptyOnScreenState()
    onScreenStatesRef.current.set(controlId, {
      ...prev,
      primary,
      secondary,
    })
  }

  function triggerOnScreenAction(
    controlId: string,
    channel: "primary" | "secondary"
  ) {
    if (modeRef.current !== "drive") {
      return
    }
    const prev =
      onScreenStatesRef.current.get(controlId) ?? emptyOnScreenState()
    onScreenStatesRef.current.set(controlId, {
      ...prev,
      triggerPrimary:
        channel === "primary" ? prev.triggerPrimary + 1 : prev.triggerPrimary,
      triggerSecondary:
        channel === "secondary"
          ? prev.triggerSecondary + 1
          : prev.triggerSecondary,
    })
  }

  function clearOnScreenControl(controlId: string) {
    const prev = onScreenStatesRef.current.get(controlId)
    if (!prev) {
      return
    }
    onScreenStatesRef.current.set(controlId, {
      ...prev,
      primary: 0,
      secondary: 0,
    })
  }

  // Stable identity so useGamepadLive subscribes once per mount
  const [watchLive] = useState(() => () => {
    setWatcherCount((count) => count + 1)
    return () => setWatcherCount((count) => count - 1)
  })

  // Tab hidden, window blur, page hide, controller disconnect, keyboard events, and app unmount failsafes
  useEffect(() => {
    const disarm = (reason: string) => {
      if (modeRef.current === "drive") {
        stopDrivingRef.current(reason)
      }
    }
    const handleVisibility = () => {
      if (document.visibilityState !== "visible") {
        disarm(m.gamepad_failsafe_tab_hidden())
      }
    }
    const handleBlur = () => disarm(m.gamepad_failsafe_window_blur())
    const handlePageHide = () => disarm(m.gamepad_failsafe_page_hide())
    const handleGamepadDisconnected = (event: GamepadEvent) => {
      if (
        event.gamepad.index === selectedGamepadIndexRef.current &&
        profileNeedsGamepad(activeControlsRef.current)
      ) {
        disarm(m.gamepad_failsafe_disconnected())
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      const capture = activeCaptureRef.current
      if (capture) {
        if (event.key === "Escape") {
          event.preventDefault()
          setActiveCapture(null)
          captureBaselineRef.current = null
          return
        }
        if (capture.source === "keyboard") {
          if (
            event.repeat ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey ||
            IGNORED_CAPTURE_CODES.has(event.code)
          ) {
            return
          }
          event.preventDefault()
          event.stopPropagation()
          capture.onCaptured({ code: event.code })
          setActiveCapture(null)
          captureBaselineRef.current = null
          return
        }
      }

      if (modeRef.current !== "drive" || !keyboardActiveRef.current) {
        return
      }
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return
      }
      if (isEditableTarget(event.target)) {
        return
      }

      const boundCodes = getBoundKeyboardCodes(activeControlsRef.current)
      if (!boundCodes.has(event.code)) {
        return
      }

      event.preventDefault()
      if (event.repeat) {
        return
      }
      pressedKeysRef.current.add(event.code)
    }

    const handleKeyUp = (event: KeyboardEvent) => {
      if (pressedKeysRef.current.has(event.code)) {
        pressedKeysRef.current.delete(event.code)
      }
    }

    document.addEventListener("visibilitychange", handleVisibility)
    window.addEventListener("blur", handleBlur)
    window.addEventListener("pagehide", handlePageHide)
    window.addEventListener("gamepaddisconnected", handleGamepadDisconnected)
    window.addEventListener("keydown", handleKeyDown)
    window.addEventListener("keyup", handleKeyUp)

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility)
      window.removeEventListener("blur", handleBlur)
      window.removeEventListener("pagehide", handlePageHide)
      window.removeEventListener(
        "gamepaddisconnected",
        handleGamepadDisconnected
      )
      window.removeEventListener("keydown", handleKeyDown)
      window.removeEventListener("keyup", handleKeyUp)
      pressedKeysRef.current.clear()
      onScreenStatesRef.current.clear()
      engineRef.current.stopProfileMotors(
        activeControlsRef.current,
        hubsRef.current,
        "brake"
      )
    }
  }, [])

  const polling = mode === "drive" || watcherCount > 0

  // Animation-frame loop for driving, binding capture, and the live controller view
  useEffect(() => {
    if (!polling) {
      return
    }
    let rafId = 0
    let lastUiUpdateAt = 0

    const poll = () => {
      const snaps = snapshotGamepads()
      const now = performance.now()
      const uiDue = now - lastUiUpdateAt >= UI_UPDATE_INTERVAL_MS
      const watched = watcherCountRef.current > 0

      const activeIdx = selectedGamepadIndexRef.current
      const chosen =
        snaps.find((g) => g.index === activeIdx) ?? snaps[0] ?? null

      if (chosen && chosen.index !== activeIdx) {
        setSelectedGamepadIndex(chosen.index)
      } else if (!chosen && activeIdx !== null) {
        setSelectedGamepadIndex(null)
        if (
          modeRef.current === "drive" &&
          profileNeedsGamepad(activeControlsRef.current)
        ) {
          stopDrivingRef.current(m.gamepad_failsafe_no_controller())
        }
      }

      const captureReq = activeCaptureRef.current
      if (captureReq && captureReq.source === "gamepad" && chosen) {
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

      if (modeRef.current === "drive") {
        if (
          profileHasReadyControls(activeControlsRef.current, chosen !== null)
        ) {
          const feedback = engineRef.current.tick(
            {
              gamepad: chosen,
              pressedKeys: pressedKeysRef.current,
              onScreen: onScreenStatesRef.current,
            },
            activeControlsRef.current,
            hubsRef.current,
            Date.now()
          )
          if (uiDue && watched) {
            setLiveFeedback(new Map(feedback))
          }
        }
      }

      if (uiDue) {
        lastUiUpdateAt = now
        if (watched) {
          setGamepads(snaps)
          setPressedKeys(new Set(pressedKeysRef.current))
        }
      }

      rafId = window.requestAnimationFrame(poll)
    }

    rafId = window.requestAnimationFrame(poll)
    return () => {
      window.cancelAnimationFrame(rafId)
    }
  }, [polling])

  return (
    <GamepadDriveContext.Provider
      value={{
        db,
        profiles,
        activeProfile,
        activeControls,
        selectProfile,
        mode,
        failsafeReason,
        startDriving,
        stopDriving,
        selectedGamepadIndex,
        selectGamepad: setSelectedGamepadIndex,
        activeCapture,
        requestCapture,
        cancelCapture,
        setOnScreenValues,
        triggerOnScreenAction,
        clearOnScreenControl,
        watchLive,
      }}
    >
      <GamepadLiveContext.Provider
        value={{ gamepads, liveFeedback, pressedKeys }}
      >
        {children}
      </GamepadLiveContext.Provider>
    </GamepadDriveContext.Provider>
  )
}
