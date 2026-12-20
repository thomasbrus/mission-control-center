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
} from "../lib/gamepad/engine"
import type { GamepadControl, GamepadProfile } from "../lib/gamepad/types"
import type { HubEntry } from "../lib/hub-registry"
import { m } from "../paraglide/messages"
import type { CaptureRequest } from "./gamepad-control-card"

export type DriveMode = "edit" | "drive"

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
  watchLive: () => () => void
}

interface GamepadLiveContextValue {
  gamepads: GamepadSnapshot[]
  liveFeedback: Map<string, ControlLiveFeedback>
}

const GamepadDriveContext = createContext<GamepadDriveContextValue | null>(null)
const GamepadLiveContext = createContext<GamepadLiveContextValue>({
  gamepads: [],
  liveFeedback: new Map(),
})

export function useGamepadDrive() {
  const context = useContext(GamepadDriveContext)
  if (!context) {
    throw new Error("useGamepadDrive must be used inside GamepadDriveProvider")
  }
  return context
}

/** Subscribes to ~30 Hz controller snapshots; polling pauses without watchers unless driving. */
export function useGamepadLive() {
  const { watchLive } = useGamepadDrive()
  useEffect(() => watchLive(), [watchLive])
  return useContext(GamepadLiveContext)
}

const UI_UPDATE_INTERVAL_MS = 33

export function GamepadDriveProvider({
  hubs,
  children,
}: {
  hubs: readonly HubEntry[]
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

  const engineRef = useRef(new GamepadDriveEngine(40))
  const captureBaselineRef = useRef<CaptureBaseline | null>(null)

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

  function stopDriving(reason?: string) {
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
    if (snapshotGamepads().length === 0) {
      return
    }
    cancelCapture()
    setFailsafeReason(null)
    engineRef.current.reset()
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

  // Stable identity so useGamepadLive subscribes once per mount
  const [watchLive] = useState(() => () => {
    setWatcherCount((count) => count + 1)
    return () => setWatcherCount((count) => count - 1)
  })

  // Tab hidden, window blur, page hide, controller disconnect, and app unmount failsafes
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
      if (event.gamepad.index === selectedGamepadIndexRef.current) {
        disarm(m.gamepad_failsafe_disconnected())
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
        if (modeRef.current === "drive") {
          stopDrivingRef.current(m.gamepad_failsafe_no_controller())
        }
      }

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

      if (modeRef.current === "drive" && chosen) {
        const feedback = engineRef.current.tick(
          chosen,
          activeControlsRef.current,
          hubsRef.current,
          Date.now()
        )
        if (uiDue && watched) {
          setLiveFeedback(new Map(feedback))
        }
      }

      if (uiDue) {
        lastUiUpdateAt = now
        if (watched) {
          setGamepads(snaps)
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
        watchLive,
      }}
    >
      <GamepadLiveContext.Provider value={{ gamepads, liveFeedback }}>
        {children}
      </GamepadLiveContext.Provider>
    </GamepadDriveContext.Provider>
  )
}
