import { PORT_NAMES, type PortName } from "../protocol/constants"
import type { AngleStore, StoredHubAngles, StoredMotorAngle } from "./types"

export const DEFAULT_ANGLE_STORAGE_KEY_PREFIX = "pybricks-client:motor-angles:"

export interface LocalStorageAngleStoreOptions {
  readonly keyPrefix?: string
  readonly storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function parseStoredHubAngles(raw: string): StoredHubAngles | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (
      !isRecord(parsed) ||
      parsed.version !== 1 ||
      typeof parsed.updatedAt !== "number" ||
      !Number.isFinite(parsed.updatedAt) ||
      !isRecord(parsed.motors)
    ) {
      return null
    }

    const motors: Partial<Record<PortName, StoredMotorAngle>> = {}
    for (const port of PORT_NAMES) {
      const entry = parsed.motors[port]
      if (entry === undefined) {
        continue
      }
      if (
        !isRecord(entry) ||
        typeof entry.angle !== "number" ||
        !Number.isFinite(entry.angle) ||
        typeof entry.expectedRawAngle !== "number" ||
        !Number.isFinite(entry.expectedRawAngle)
      ) {
        return null
      }
      if (
        entry.deviceId !== undefined &&
        (typeof entry.deviceId !== "number" || !Number.isFinite(entry.deviceId))
      ) {
        return null
      }
      motors[port] = {
        angle: entry.angle,
        expectedRawAngle: entry.expectedRawAngle,
        ...(entry.deviceId !== undefined ? { deviceId: entry.deviceId } : {}),
      }
    }

    return {
      version: 1,
      updatedAt: parsed.updatedAt,
      motors,
    }
  } catch {
    return null
  }
}

export function createMemoryAngleStore(
  initial: Readonly<Record<string, StoredHubAngles>> = {}
): AngleStore {
  const entries = new Map<string, StoredHubAngles>(Object.entries(initial))
  return {
    load(hubId) {
      return entries.get(hubId) ?? null
    },
    save(hubId, record) {
      entries.set(hubId, record)
    },
    clear(hubId) {
      entries.delete(hubId)
    },
  }
}

function resolveDefaultStorage():
  Pick<Storage, "getItem" | "setItem" | "removeItem"> | undefined {
  try {
    if (typeof globalThis !== "undefined" && "localStorage" in globalThis) {
      return globalThis.localStorage
    }
  } catch {
    // Accessing localStorage can throw in restricted browser contexts.
  }
  return undefined
}

export function createLocalStorageAngleStore(
  options: LocalStorageAngleStoreOptions = {}
): AngleStore {
  const keyPrefix = options.keyPrefix ?? DEFAULT_ANGLE_STORAGE_KEY_PREFIX
  const storage = options.storage ?? resolveDefaultStorage()

  return {
    load(hubId) {
      if (!storage) {
        return null
      }
      try {
        const raw = storage.getItem(`${keyPrefix}${hubId}`)
        return raw ? parseStoredHubAngles(raw) : null
      } catch {
        return null
      }
    },
    save(hubId, record) {
      if (!storage) {
        return
      }
      try {
        storage.setItem(`${keyPrefix}${hubId}`, JSON.stringify(record))
      } catch {
        // Ignore quota / private-browsing storage write errors.
      }
    },
    clear(hubId) {
      if (!storage) {
        return
      }
      try {
        storage.removeItem(`${keyPrefix}${hubId}`)
      } catch {
        // Ignore storage removal errors.
      }
    },
  }
}
