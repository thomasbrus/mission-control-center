import {
  DEVICE_TYPE,
  connectHub,
  createSimulatedTransport,
  webBluetoothTransport,
  type BleTransport,
  type DeviceTypeCode,
  type FlashProgress,
  type Hub,
  type HubSnapshot,
  type SimulatedLifecycleTiming,
} from "@workspace/client"
import { useSyncExternalStore } from "react"

/**
 * Proportional connection & flashing delays for demo mode (~2s total on first connect),
 * matching the relative pacing of a real BLE hub without slowing down runtime commands.
 */
const DEMO_LIFECYCLE_TIMING: SimulatedLifecycleTiming = {
  connectMs: 300,
  checkMs: 180,
  stopMs: 110,
  metaWriteMs: 80,
  uploadChunkMs: 22,
  startMs: 280,
}

const DEMO_READY_SETTLE_MS = 140

export const HUB_ACCENT_COLORS = [
  "#3b82f6",
  "#f59e0b",
  "#10b981",
  "#ec4899",
  "#8b5cf6",
  "#06b6d4",
] as const

const ALIAS_STORAGE_KEY = "pybricks-control-center:hub-aliases"

interface DemoHubPreset {
  readonly name: string
  readonly devices: DeviceTypeCode[]
}

const DEMO_HUB_PRESETS: readonly DemoHubPreset[] = [
  {
    name: "Demo Technic Hub",
    devices: [
      DEVICE_TYPE.MOTOR,
      DEVICE_TYPE.MOTOR,
      DEVICE_TYPE.FORCE_SENSOR,
      DEVICE_TYPE.COLOR_SENSOR,
    ],
  },
  {
    name: "Demo Crane Hub",
    devices: [
      DEVICE_TYPE.MOTOR,
      DEVICE_TYPE.MOTOR,
      DEVICE_TYPE.ULTRASONIC_SENSOR,
      DEVICE_TYPE.COLOR_DISTANCE_SENSOR,
    ],
  },
  {
    name: "Demo Drive Hub",
    devices: [
      DEVICE_TYPE.MOTOR,
      DEVICE_TYPE.MOTOR,
      DEVICE_TYPE.MOTOR,
      DEVICE_TYPE.FORCE_SENSOR,
    ],
  },
]

export interface HubEntry {
  readonly id: string
  readonly hub: Hub
  readonly snapshot: HubSnapshot
  readonly alias: string | null
  readonly displayName: string
  readonly color: string
  readonly isSimulated: boolean
  readonly programBusy: boolean
  readonly flashProgress: FlashProgress | null
  readonly error: string | null
}

export interface HubRegistryState {
  readonly hubs: readonly HubEntry[]
  readonly connecting: boolean
  readonly connectingMode: "bluetooth" | "simulated" | null
  readonly flashProgress: FlashProgress | null
  readonly error: string | null
}

const INITIAL_STATE: HubRegistryState = {
  hubs: [],
  connecting: false,
  connectingMode: null,
  flashProgress: null,
  error: null,
}

let state: HubRegistryState = INITIAL_STATE
let nextColorIndex = 0
let nextSimSequence = 0
const hubUnsubscribers = new Map<string, () => void>()
const intentionalDisconnects = new Set<string>()
const simulatedForceByHub = new Map<string, number | null>()
const simulatedUltrasonicByHub = new Map<string, number | null>()
const listeners = new Set<() => void>()

function loadStoredAliases(): Record<string, string> {
  if (typeof window === "undefined") {
    return {}
  }
  try {
    const raw = window.localStorage.getItem(ALIAS_STORAGE_KEY)
    if (!raw) {
      return {}
    }
    const parsed: unknown = JSON.parse(raw)
    if (parsed && typeof parsed === "object") {
      return parsed as Record<string, string>
    }
  } catch {
    // Ignore storage read errors
  }
  return {}
}

function saveStoredAlias(id: string, alias: string | null): void {
  if (typeof window === "undefined") {
    return
  }
  try {
    const aliases = loadStoredAliases()
    if (alias) {
      aliases[id] = alias
    } else {
      delete aliases[id]
    }
    window.localStorage.setItem(ALIAS_STORAGE_KEY, JSON.stringify(aliases))
  } catch {
    // Ignore storage write errors
  }
}

function resolveDisplayName(
  alias: string | null,
  hardwareName: string
): string {
  const trimmed = alias?.trim()
  return trimmed && trimmed.length > 0 ? trimmed : hardwareName
}

function pickHubColor(existingHubs: readonly HubEntry[]): string {
  const used = new Set(existingHubs.map((entry) => entry.color))
  for (const color of HUB_ACCENT_COLORS) {
    if (!used.has(color)) {
      return color
    }
  }
  const color = HUB_ACCENT_COLORS[nextColorIndex % HUB_ACCENT_COLORS.length]
  nextColorIndex += 1
  return color
}

export function setSimulatedForce(hubId: string, newtons: number | null): void {
  simulatedForceByHub.set(hubId, newtons)
}

export function setSimulatedUltrasonicMm(
  hubId: string,
  mm: number | null
): void {
  simulatedUltrasonicByHub.set(hubId, mm)
}

function emit(next: HubRegistryState): void {
  state = next
  for (const listener of listeners) {
    listener()
  }
}

function updateHubEntry(
  id: string,
  updater: (entry: HubEntry) => HubEntry
): void {
  const index = state.hubs.findIndex((entry) => entry.id === id)
  if (index === -1) {
    return
  }
  const nextHubs = state.hubs.slice()
  nextHubs[index] = updater(nextHubs[index])
  emit({ ...state, hubs: nextHubs })
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): HubRegistryState {
  return state
}

function getServerSnapshot(): HubRegistryState {
  return INITIAL_STATE
}

export function getHubRegistrySnapshot(): HubRegistryState {
  return state
}

export function useHubRegistry(): HubRegistryState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

export function clearHubRegistryError(): void {
  if (state.error !== null) {
    emit({ ...state, error: null })
  }
}

async function connectWithTransport(
  mode: "bluetooth" | "simulated",
  requireFlash = false,
  replaceEntryId?: string
): Promise<void> {
  if (state.connecting) {
    return
  }

  emit({
    ...state,
    connecting: true,
    connectingMode: mode,
    flashProgress: null,
    error: null,
  })

  try {
    let hubId: string
    let transport: BleTransport

    if (mode === "bluetooth") {
      transport = webBluetoothTransport({
        onDeviceSelected: (deviceId) => {
          const existing = state.hubs.find((entry) => entry.id === deviceId)
          if (existing && existing.snapshot.connectionState === "connected") {
            throw new Error(`${existing.displayName} is already connected.`)
          }
        },
      })
      hubId = ""
    } else {
      const existingSimCount = state.hubs.filter((e) => e.isSimulated).length
      const preset =
        DEMO_HUB_PRESETS[existingSimCount % DEMO_HUB_PRESETS.length]
      const simIndex = nextSimSequence++
      hubId = replaceEntryId ?? `sim-${simIndex}`
      const presetName =
        existingSimCount >= DEMO_HUB_PRESETS.length
          ? `${preset.name} ${existingSimCount + 1}`
          : preset.name

      const isBrowser = typeof window !== "undefined"
      transport = createSimulatedTransport({
        name: presetName,
        requireFlash,
        writeLatencyMs: 6,
        // Approximate real BLE timings for the onboarding demo so its steps are
        // visible (~3s). stopMs must stay under the 300ms stop timeout and
        // checkMs under the 400ms fast-path HELLO timeout.
        ...(requireFlash
          ? {
              lifecycleTiming: {
                connectMs: 700,
                checkMs: 300,
                stopMs: 150,
                metaWriteMs: 100,
                uploadChunkMs: 20,
                startMs: 500,
              },
            }
          : {}),
        lifecycleTiming: isBrowser ? DEMO_LIFECYCLE_TIMING : undefined,
        devices: preset.devices,
        forceSource: () => simulatedForceByHub.get(hubId) ?? null,
        ultrasonicSource: () => simulatedUltrasonicByHub.get(hubId) ?? null,
      })
    }

    const hub = await connectHub({
      transport,
      watchdogTimeoutMs: 500,
      onFlashProgress: (progress) => {
        emit({
          ...state,
          flashProgress: progress,
        })
      },
    })

    if (mode === "simulated" && typeof window !== "undefined") {
      await new Promise((resolve) => setTimeout(resolve, DEMO_READY_SETTLE_MS))
    }

    if (mode === "bluetooth") {
      hubId = transport.deviceId || `ble-${Date.now()}-${nextSimSequence++}`
    }

    const existingIndex = state.hubs.findIndex(
      (entry) =>
        entry.id === hubId || (replaceEntryId && entry.id === replaceEntryId)
    )
    const previousEntry =
      existingIndex !== -1 ? state.hubs[existingIndex] : undefined

    const prevUnsub = hubUnsubscribers.get(hubId)
    if (prevUnsub) {
      prevUnsub()
      hubUnsubscribers.delete(hubId)
    }

    const storedAliases = loadStoredAliases()
    const alias = previousEntry?.alias ?? storedAliases[hubId] ?? null
    const color = previousEntry?.color ?? pickHubColor(state.hubs)

    const unsubscribe = hub.subscribe((snapshot) => {
      if (snapshot.connectionState === "disconnected") {
        const unsub = hubUnsubscribers.get(hubId)
        if (unsub) {
          unsub()
          hubUnsubscribers.delete(hubId)
        }
        if (intentionalDisconnects.has(hubId)) {
          intentionalDisconnects.delete(hubId)
          return
        }
        updateHubEntry(hubId, (entry) => ({
          ...entry,
          snapshot,
          programBusy: false,
          flashProgress: null,
        }))
        return
      }

      updateHubEntry(hubId, (entry) => ({
        ...entry,
        snapshot,
        displayName: resolveDisplayName(entry.alias, snapshot.name),
      }))
    })
    hubUnsubscribers.set(hubId, unsubscribe)

    const newEntry: HubEntry = {
      id: hubId,
      hub,
      snapshot: hub.snapshot,
      alias,
      displayName: resolveDisplayName(alias, hub.snapshot.name),
      color,
      isSimulated: mode === "simulated",
      programBusy: false,
      flashProgress: null,
      error: null,
    }

    const nextHubs = state.hubs.slice()
    if (existingIndex !== -1) {
      nextHubs[existingIndex] = newEntry
    } else {
      nextHubs.push(newEntry)
    }

    emit({
      hubs: nextHubs,
      connecting: false,
      connectingMode: null,
      flashProgress: null,
      error: null,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    emit({
      ...state,
      connecting: false,
      connectingMode: null,
      flashProgress: null,
      error: message,
    })
  }
}

export function connectRealHub(): Promise<void> {
  return connectWithTransport("bluetooth")
}

export function connectSimulatedHub(requireFlash = false): Promise<void> {
  return connectWithTransport("simulated", requireFlash)
}

export function reconnectHub(id: string): Promise<void> {
  const entry = state.hubs.find((h) => h.id === id)
  if (!entry) {
    return Promise.resolve()
  }
  if (entry.isSimulated) {
    return connectWithTransport("simulated", false, id)
  }
  return connectWithTransport("bluetooth", false, id)
}

export function renameHub(id: string, rawAlias: string): void {
  const trimmed = rawAlias.trim()
  const alias = trimmed.length > 0 ? trimmed : null
  saveStoredAlias(id, alias)
  updateHubEntry(id, (entry) => ({
    ...entry,
    alias,
    displayName: resolveDisplayName(alias, entry.snapshot.name),
  }))
}

export async function stopHubProgram(id: string): Promise<void> {
  const entry = state.hubs.find((h) => h.id === id)
  if (
    !entry ||
    entry.programBusy ||
    entry.snapshot.connectionState !== "connected"
  ) {
    return
  }
  updateHubEntry(id, (current) => ({
    ...current,
    programBusy: true,
    error: null,
  }))
  try {
    await entry.hub.stopProgram()
    updateHubEntry(id, (current) => ({ ...current, programBusy: false }))
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    updateHubEntry(id, (current) => ({
      ...current,
      programBusy: false,
      error: message,
    }))
  }
}

export async function startHubProgram(id: string): Promise<void> {
  const entry = state.hubs.find((h) => h.id === id)
  if (
    !entry ||
    entry.programBusy ||
    entry.snapshot.connectionState !== "connected"
  ) {
    return
  }
  updateHubEntry(id, (current) => ({
    ...current,
    programBusy: true,
    flashProgress: null,
    error: null,
  }))
  try {
    await entry.hub.startProgram({
      onFlashProgress: (progress) => {
        updateHubEntry(id, (current) => ({
          ...current,
          flashProgress: progress,
        }))
      },
    })
    updateHubEntry(id, (current) => ({
      ...current,
      programBusy: false,
      flashProgress: null,
    }))
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    updateHubEntry(id, (current) => ({
      ...current,
      programBusy: false,
      flashProgress: null,
      error: message,
    }))
  }
}

export async function disconnectHub(id: string): Promise<void> {
  const entry = state.hubs.find((h) => h.id === id)
  const unsub = hubUnsubscribers.get(id)
  if (unsub) {
    unsub()
    hubUnsubscribers.delete(id)
  }
  simulatedForceByHub.delete(id)
  simulatedUltrasonicByHub.delete(id)

  if (entry) {
    intentionalDisconnects.add(id)
    try {
      await entry.hub.disconnect()
    } catch {
      // Ignore disconnect errors when tearing down
    } finally {
      intentionalDisconnects.delete(id)
    }
  }

  emit({
    ...state,
    hubs: state.hubs.filter((h) => h.id !== id),
  })
}

export function dismissHub(id: string): void {
  const unsub = hubUnsubscribers.get(id)
  if (unsub) {
    unsub()
    hubUnsubscribers.delete(id)
  }
  simulatedForceByHub.delete(id)
  simulatedUltrasonicByHub.delete(id)
  emit({
    ...state,
    hubs: state.hubs.filter((h) => h.id !== id),
  })
}

export async function stopAllPrograms(): Promise<void> {
  const targets = state.hubs.filter(
    (h) =>
      h.snapshot.connectionState === "connected" && h.snapshot.programRunning
  )
  await Promise.all(targets.map((h) => stopHubProgram(h.id)))
}

export async function startAllPrograms(): Promise<void> {
  const targets = state.hubs.filter(
    (h) =>
      h.snapshot.connectionState === "connected" && !h.snapshot.programRunning
  )
  await Promise.all(targets.map((h) => startHubProgram(h.id)))
}

export async function disconnectAllHubs(): Promise<void> {
  const ids = state.hubs.map((h) => h.id)
  await Promise.all(ids.map((id) => disconnectHub(id)))
}

export function resetHubRegistryForTests(): void {
  for (const unsub of hubUnsubscribers.values()) {
    unsub()
  }
  hubUnsubscribers.clear()
  intentionalDisconnects.clear()
  simulatedForceByHub.clear()
  simulatedUltrasonicByHub.clear()
  nextColorIndex = 0
  nextSimSequence = 0
  emit(INITIAL_STATE)
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    const connected = state.hubs.some(
      (h) => h.snapshot.connectionState === "connected"
    )
    if (connected) {
      void disconnectAllHubs()
    }
  })
}
