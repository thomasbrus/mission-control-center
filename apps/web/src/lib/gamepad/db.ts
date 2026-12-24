import { useEffect, useState } from "react"
import {
  createCollection,
  createIndexedDB,
  indexedDBCollectionOptions,
  localOnlyCollectionOptions,
  type Collection,
  type IndexedDBInstance,
} from "@tanstack/react-db"
import type { PortName } from "@workspace/client"

import {
  CONTROL_TYPE_META,
  getControlInputSource,
  type ControlInputSource,
  type ControlType,
  type GamepadControl,
  type GamepadProfile,
  type MotorTarget,
} from "./types"
import { m } from "../../paraglide/messages"

const IDB_NAME = "mission-control-center-gamepad"
const IDB_VERSION = 1
const PROFILES_STORE = "gamepadProfiles"
const CONTROLS_STORE = "gamepadControls"
const ACTIVE_PROFILE_KEY = "mission-control-center:active-gamepad-profile"

export interface GamepadDbHandle {
  readonly profiles: Collection<GamepadProfile, string>
  readonly controls: Collection<GamepadControl, string>
  readonly storageKind: "indexeddb" | "memory"
  readonly idb: IndexedDBInstance | null
}

let dbPromise: Promise<GamepadDbHandle> | null = null
let resolvedDb: GamepadDbHandle | null = null

export function createId(prefix: string): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function createMemoryHandle(): GamepadDbHandle {
  const profiles = createCollection(
    localOnlyCollectionOptions<GamepadProfile, string>({
      id: "gamepad-profiles-memory",
      getKey: (item) => item.id,
    })
  )
  const controls = createCollection(
    localOnlyCollectionOptions<GamepadControl, string>({
      id: "gamepad-controls-memory",
      getKey: (item) => item.id,
    })
  )
  return {
    profiles: profiles,
    controls: controls,
    storageKind: "memory",
    idb: null,
  }
}

export async function getGamepadDb(): Promise<GamepadDbHandle> {
  if (resolvedDb) {
    return resolvedDb
  }
  if (!dbPromise) {
    dbPromise = (async () => {
      if (
        typeof window === "undefined" ||
        typeof window.indexedDB === "undefined"
      ) {
        const handle = createMemoryHandle()
        resolvedDb = handle
        return handle
      }

      try {
        const idb = await createIndexedDB({
          name: IDB_NAME,
          version: IDB_VERSION,
          stores: [PROFILES_STORE, CONTROLS_STORE],
        })
        const profiles = createCollection(
          indexedDBCollectionOptions<GamepadProfile, string>({
            id: PROFILES_STORE,
            db: idb,
            name: PROFILES_STORE,
            getKey: (item) => item.id,
          })
        )
        const controls = createCollection(
          indexedDBCollectionOptions<GamepadControl, string>({
            id: CONTROLS_STORE,
            db: idb,
            name: CONTROLS_STORE,
            getKey: (item) => item.id,
          })
        )
        await Promise.all([profiles.preload(), controls.preload()])
        const handle: GamepadDbHandle = {
          profiles: profiles,
          controls: controls,
          storageKind: "indexeddb",
          idb,
        }
        resolvedDb = handle
        return handle
      } catch {
        const handle = createMemoryHandle()
        resolvedDb = handle
        return handle
      }
    })()
  }
  return dbPromise
}

export function useGamepadDb(): GamepadDbHandle | null {
  const [handle, setHandle] = useState<GamepadDbHandle | null>(() => {
    if (resolvedDb) {
      return resolvedDb
    }
    if (
      typeof window === "undefined" ||
      typeof window.indexedDB === "undefined"
    ) {
      resolvedDb = createMemoryHandle()
      return resolvedDb
    }
    return null
  })

  useEffect(() => {
    if (handle) {
      return
    }
    let cancelled = false
    void getGamepadDb().then((db) => {
      if (!cancelled) {
        setHandle(db)
      }
    })
    return () => {
      cancelled = true
    }
  }, [handle])

  return handle
}

export function loadActiveProfileId(): string | null {
  if (typeof window === "undefined") {
    return null
  }
  try {
    return window.localStorage.getItem(ACTIVE_PROFILE_KEY)
  } catch {
    return null
  }
}

export function saveActiveProfileId(profileId: string | null): void {
  if (typeof window === "undefined") {
    return
  }
  try {
    if (profileId) {
      window.localStorage.setItem(ACTIVE_PROFILE_KEY, profileId)
    } else {
      window.localStorage.removeItem(ACTIVE_PROFILE_KEY)
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function createMotorTarget(
  hubId: string,
  hubName: string,
  port: PortName,
  inverted = false
): MotorTarget {
  return {
    id: createId("target"),
    hubId,
    hubName,
    port,
    inverted,
  }
}

export function defaultControlName(type: ControlType): string {
  return m.gamepad_control_default_name({ type: CONTROL_TYPE_META[type].label })
}

export function resolveDefaultInputSource(
  hasGamepad: boolean,
  existingControls: readonly GamepadControl[] = []
): ControlInputSource {
  const lastControl = existingControls[existingControls.length - 1]
  if (lastControl) {
    return getControlInputSource(lastControl)
  }
  return hasGamepad ? "gamepad" : "keyboard"
}

export function createDefaultControl(
  profileId: string,
  type: ControlType,
  order: number,
  defaultTarget?: MotorTarget,
  secondTarget?: MotorTarget,
  inputSource: ControlInputSource = "gamepad"
): GamepadControl {
  const base = {
    id: createId("control"),
    profileId,
    name: defaultControlName(type),
    inputSource,
    enabled: true,
    order,
    createdAt: Date.now(),
  }

  switch (type) {
    case "speed":
      return {
        ...base,
        type: "speed",
        inputMode: "triggers",
        positiveInput: { kind: "button", index: 7 },
        negativeInput: { kind: "button", index: 6 },
        keyboardPositive: { code: "KeyW" },
        keyboardNegative: { code: "KeyS" },
        targets: defaultTarget ? [defaultTarget] : [],
        controlMode: "speed",
        maxSpeed: 100,
        deadzone: 0.1,
        curve: inputSource === "keyboard" ? "exponential" : "linear",
        stopMode: "coast",
      }
    case "servo":
      return {
        ...base,
        type: "servo",
        axisInput: { kind: "axis", index: 0 },
        keyboardNegative: { code: "KeyA" },
        keyboardPositive: { code: "KeyD" },
        targets: defaultTarget ? [defaultTarget] : [],
        maxAngle: 60,
        centerOffset: 0,
        deadzone: 0.08,
      }
    case "differential":
      return {
        ...base,
        type: "differential",
        driveStyle: "arcade",
        throttleInput: { kind: "axis", index: 1, inverted: true },
        turnInput: { kind: "axis", index: 0 },
        leftInput: { kind: "axis", index: 1, inverted: true },
        rightInput: { kind: "axis", index: 3, inverted: true },
        keyboardForward: { code: "KeyW" },
        keyboardBackward: { code: "KeyS" },
        keyboardTurnLeft: { code: "KeyA" },
        keyboardTurnRight: { code: "KeyD" },
        keyboardLeftForward: { code: "KeyW" },
        keyboardLeftBackward: { code: "KeyS" },
        keyboardRightForward: { code: "ArrowUp" },
        keyboardRightBackward: { code: "ArrowDown" },
        leftTargets: defaultTarget ? [defaultTarget] : [],
        rightTargets: secondTarget ? [secondTarget] : [],
        maxSpeed: 100,
        turnRate: 0.8,
        deadzone: 0.1,
        curve: inputSource === "keyboard" ? "exponential" : "linear",
        stopMode: "coast",
      }
    case "two-position":
      return {
        ...base,
        type: "two-position",
        inputMode: "single-button",
        toggleInput: { kind: "button", index: 0 },
        keyboardToggle: { code: "Space" },
        keyboardExtended: { code: "KeyE" },
        keyboardCollapsed: { code: "KeyQ" },
        targets: defaultTarget ? [defaultTarget] : [],
        mode: "angle",
        extendedAngle: 180,
        collapsedAngle: 0,
        speed: 50,
        stopMode: "hold",
      }
    case "stepper":
      return {
        ...base,
        type: "stepper",
        inputMode: "two-buttons",
        stepUpInput: { kind: "button", index: 5 },
        stepDownInput: { kind: "button", index: 4 },
        keyboardStepUp: { code: "KeyE" },
        keyboardStepDown: { code: "KeyQ" },
        targets: defaultTarget ? [defaultTarget] : [],
        stepAngle: 90,
        speed: 50,
        stopMode: "hold",
      }
  }
}

export interface ExportedProfileBundle {
  readonly version: 1
  readonly profile: {
    readonly name: string
  }
  readonly controls: ReadonlyArray<Omit<GamepadControl, "id" | "profileId">>
}

export function exportProfileBundle(
  profile: GamepadProfile,
  controls: readonly GamepadControl[]
): string {
  const bundle: ExportedProfileBundle = {
    version: 1,
    profile: { name: profile.name },
    controls: [...controls]
      .sort((a, b) => a.order - b.order)
      .map(({ id: _id, profileId: _pid, ...rest }) => rest),
  }
  return JSON.stringify(bundle, null, 2)
}

export function parseProfileBundle(raw: string): ExportedProfileBundle {
  const parsed = JSON.parse(raw) as Partial<ExportedProfileBundle> | null
  if (
    !parsed ||
    parsed.version !== 1 ||
    !parsed.profile ||
    typeof parsed.profile.name !== "string" ||
    !Array.isArray(parsed.controls)
  ) {
    throw new Error(m.gamepad_import_invalid_json())
  }
  return parsed as ExportedProfileBundle
}
