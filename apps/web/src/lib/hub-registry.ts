import { useSyncExternalStore } from "react"
import {
  connectHub,
  createSimulatedTransport,
  webBluetoothTransport,
  type FlashProgress,
  type Hub,
  type HubSnapshot,
} from "@workspace/client"

export interface HubRegistryState {
  readonly hub: Hub | null
  readonly snapshot: HubSnapshot | null
  readonly connecting: boolean
  readonly programBusy: boolean
  readonly isSimulated: boolean
  readonly flashProgress: FlashProgress | null
  readonly error: string | null
}

const INITIAL_STATE: HubRegistryState = {
  hub: null,
  snapshot: null,
  connecting: false,
  programBusy: false,
  isSimulated: false,
  flashProgress: null,
  error: null,
}

let state: HubRegistryState = INITIAL_STATE
let unsubscribeHub: (() => void) | null = null
let simulatedForceN: number | null = null
let simulatedUltrasonicMm: number | null = null
const listeners = new Set<() => void>()

export function setSimulatedForce(newtons: number | null): void {
  simulatedForceN = newtons
}

export function setSimulatedUltrasonicMm(mm: number | null): void {
  simulatedUltrasonicMm = mm
}

function emit(next: HubRegistryState): void {
  state = next
  for (const listener of listeners) {
    listener()
  }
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

export function useHubRegistry(): HubRegistryState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

async function connectWithTransport(
  mode: "bluetooth" | "simulated",
  requireFlash = false
): Promise<void> {
  if (state.connecting) {
    return
  }

  await disconnectActiveHub()

  emit({
    hub: null,
    snapshot: null,
    connecting: true,
    programBusy: false,
    isSimulated: mode === "simulated",
    flashProgress: null,
    error: null,
  })

  try {
    const transport =
      mode === "bluetooth"
        ? webBluetoothTransport()
        : createSimulatedTransport({
            name: "Demo Technic Hub",
            requireFlash,
            writeLatencyMs: 6,
            // Approximate real BLE timings so the onboarding steps are visible,
            // while keeping the full connect + flash flow under ~3s.
            // stopMs must stay under the 300ms stop timeout and checkMs under
            // the 400ms fast-path HELLO timeout used by ensureRuntimeRunning.
            lifecycleTiming: {
              connectMs: 700,
              checkMs: 300,
              stopMs: 150,
              metaWriteMs: 100,
              uploadChunkMs: 20,
              startMs: 500,
            },
            forceSource: () => simulatedForceN,
            ultrasonicSource: () => simulatedUltrasonicMm,
          })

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

    unsubscribeHub = hub.subscribe((snapshot) => {
      if (snapshot.connectionState === "disconnected") {
        if (unsubscribeHub) {
          unsubscribeHub()
          unsubscribeHub = null
        }
        emit(INITIAL_STATE)
        return
      }
      emit({
        ...state,
        hub,
        snapshot,
      })
    })

    emit({
      hub,
      snapshot: hub.snapshot,
      connecting: false,
      programBusy: false,
      isSimulated: mode === "simulated",
      flashProgress: null,
      error: null,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    emit({
      hub: null,
      snapshot: null,
      connecting: false,
      programBusy: false,
      isSimulated: false,
      flashProgress: null,
      error: message,
    })
  }
}

export function connectRealHub(): Promise<void> {
  return connectWithTransport("bluetooth")
}

export function connectSimulatedHub(requireFlash = true): Promise<void> {
  return connectWithTransport("simulated", requireFlash)
}

export async function stopActiveProgram(): Promise<void> {
  const currentHub = state.hub
  if (!currentHub || state.programBusy) {
    return
  }
  emit({ ...state, programBusy: true, error: null })
  try {
    await currentHub.stopProgram()
    emit({ ...state, programBusy: false })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    emit({ ...state, programBusy: false, error: message })
  }
}

export async function startActiveProgram(): Promise<void> {
  const currentHub = state.hub
  if (!currentHub || state.programBusy) {
    return
  }
  emit({ ...state, programBusy: true, flashProgress: null, error: null })
  try {
    await currentHub.startProgram({
      onFlashProgress: (progress) => {
        emit({ ...state, flashProgress: progress })
      },
    })
    emit({ ...state, programBusy: false, flashProgress: null })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    emit({ ...state, programBusy: false, flashProgress: null, error: message })
  }
}

export async function disconnectActiveHub(): Promise<void> {
  if (unsubscribeHub) {
    unsubscribeHub()
    unsubscribeHub = null
  }
  const currentHub = state.hub
  if (currentHub) {
    try {
      await currentHub.disconnect()
    } catch {
      // Ignore disconnect errors when tearing down
    }
  }
  emit(INITIAL_STATE)
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    if (state.hub && state.snapshot?.connectionState === "connected") {
      void disconnectActiveHub()
    }
  })
}
