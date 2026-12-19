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
  BINDING_TYPE_META,
  type BindingType,
  type GamepadBinding,
  type GamepadProfile,
  type MotorTarget,
} from "./types"

const IDB_NAME = "pybricks-control-center-gamepad"
const IDB_VERSION = 1
const PROFILES_STORE = "gamepadProfiles"
const BINDINGS_STORE = "gamepadBindings"
const ACTIVE_PROFILE_KEY = "pybricks-control-center:active-gamepad-profile"

export interface GamepadDbHandle {
  readonly profiles: Collection<GamepadProfile, string>
  readonly bindings: Collection<GamepadBinding, string>
  readonly storageKind: "indexeddb" | "memory"
  readonly idb: IndexedDBInstance | null
}

let dbPromise: Promise<GamepadDbHandle> | null = null
let resolvedDb: GamepadDbHandle | null = null

export function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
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
  const bindings = createCollection(
    localOnlyCollectionOptions<GamepadBinding, string>({
      id: "gamepad-bindings-memory",
      getKey: (item) => item.id,
    })
  )
  return {
    profiles: profiles as unknown as Collection<GamepadProfile, string>,
    bindings: bindings as unknown as Collection<GamepadBinding, string>,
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
          stores: [PROFILES_STORE, BINDINGS_STORE],
        })
        const profiles = createCollection(
          indexedDBCollectionOptions<GamepadProfile, string>({
            id: PROFILES_STORE,
            db: idb,
            name: PROFILES_STORE,
            getKey: (item) => item.id,
          })
        )
        const bindings = createCollection(
          indexedDBCollectionOptions<GamepadBinding, string>({
            id: BINDINGS_STORE,
            db: idb,
            name: BINDINGS_STORE,
            getKey: (item) => item.id,
          })
        )
        await Promise.all([profiles.preload(), bindings.preload()])
        const handle: GamepadDbHandle = {
          profiles: profiles as unknown as Collection<GamepadProfile, string>,
          bindings: bindings as unknown as Collection<GamepadBinding, string>,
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

export function nextDefaultBindingName(
  type: BindingType,
  existingNames: readonly string[] = []
): string {
  const base = BINDING_TYPE_META[type].label
  const taken = new Set(existingNames.map((n) => n.trim().toLowerCase()))
  let index = 1
  while (taken.has(`${base} ${index}`.toLowerCase())) {
    index += 1
  }
  return `${base} ${index}`
}

export function createDefaultBinding(
  profileId: string,
  type: BindingType,
  order: number,
  defaultTarget?: MotorTarget,
  secondTarget?: MotorTarget,
  existingNames?: readonly string[]
): GamepadBinding {
  const base = {
    id: createId("binding"),
    profileId,
    name: nextDefaultBindingName(type, existingNames),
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
        targets: defaultTarget ? [defaultTarget] : [],
        controlMode: "speed",
        maxSpeed: 100,
        deadzone: 0.1,
        curve: "linear",
        stopMode: "brake",
      }
    case "servo":
      return {
        ...base,
        type: "servo",
        axisInput: { kind: "axis", index: 0 },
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
        leftTargets: defaultTarget ? [defaultTarget] : [],
        rightTargets: secondTarget ? [secondTarget] : [],
        maxSpeed: 100,
        turnRate: 0.8,
        deadzone: 0.1,
        curve: "linear",
        stopMode: "brake",
      }
    case "toggle":
      return {
        ...base,
        type: "toggle",
        inputMode: "single-button",
        toggleInput: { kind: "button", index: 0 },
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
  readonly bindings: ReadonlyArray<Omit<GamepadBinding, "id" | "profileId">>
}

export function exportProfileBundle(
  profile: GamepadProfile,
  bindings: readonly GamepadBinding[]
): string {
  const bundle: ExportedProfileBundle = {
    version: 1,
    profile: { name: profile.name },
    bindings: [...bindings]
      .sort((a, b) => a.order - b.order)
      .map(({ id: _id, profileId: _pid, ...rest }) => rest),
  }
  return JSON.stringify(bundle, null, 2)
}

export function parseProfileBundle(raw: string): ExportedProfileBundle {
  const parsed = JSON.parse(raw) as Partial<ExportedProfileBundle>
  if (
    !parsed ||
    parsed.version !== 1 ||
    !parsed.profile ||
    typeof parsed.profile.name !== "string" ||
    !Array.isArray(parsed.bindings)
  ) {
    throw new Error("Invalid gamepad profile JSON.")
  }
  return parsed as ExportedProfileBundle
}
