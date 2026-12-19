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
  readonly flashProgress: FlashProgress | null
  readonly error: string | null
}

const INITIAL_STATE: HubRegistryState = {
  hub: null,
  snapshot: null,
  connecting: false,
  flashProgress: null,
  error: null,
}

let state: HubRegistryState = INITIAL_STATE
let unsubscribeHub: (() => void) | null = null
const listeners = new Set<() => void>()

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
    flashProgress: null,
    error: null,
  })

  try {
    const transport =
      mode === "bluetooth"
        ? webBluetoothTransport()
        : createSimulatedTransport({
            requireFlash,
            writeLatencyMs: 6,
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
      flashProgress: null,
      error: null,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    emit({
      hub: null,
      snapshot: null,
      connecting: false,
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
