import type { PortName } from "../protocol/constants"

export interface StoredMotorAngle {
  /** Accumulated software angle in degrees (may exceed ±180°). */
  readonly angle: number
  /** Expected physical encoder angle in [-180, 179] corresponding to `angle`. */
  readonly expectedRawAngle: number
  /** Optional LEGO device type ID when known from native telemetry. */
  readonly deviceId?: number
}

export interface StoredHubAngles {
  readonly version: 1
  readonly updatedAt: number
  readonly motors: Readonly<Partial<Record<PortName, StoredMotorAngle>>>
}

export interface AngleStore {
  load(hubId: string): StoredHubAngles | null | Promise<StoredHubAngles | null>
  save(hubId: string, record: StoredHubAngles): void | Promise<void>
  clear(hubId: string): void | Promise<void>
}

export type AngleRestorePolicy = "all-motors" | "per-motor"

export type PortRestoreStatus =
  | "restored"
  | "mismatch"
  | "missing-saved"
  | "missing-motor"
  | "device-mismatch"
  | "no-absolute-encoder"
  | "skipped-by-policy"

export interface PortAngleRestoreDetail {
  readonly port: PortName
  readonly status: PortRestoreStatus
  readonly bootRawAngle?: number
  readonly savedAngle?: number
  readonly expectedRawAngle?: number
  readonly driftDeg?: number
  readonly restoredAngle?: number
}

export type AngleRestoreStatus =
  | "restored"
  | "partial"
  | "mismatch"
  | "no-saved-state"
  | "port-mismatch"
  | "no-eligible-motors"
  | "timeout"
  | "disconnected"

export interface AngleRestoreResult {
  readonly status: AngleRestoreStatus
  readonly restoredPorts: readonly PortName[]
  readonly details: readonly PortAngleRestoreDetail[]
}

export interface LiveMotorBootState {
  readonly bootRawAngle: number
  readonly deviceId?: number
}

export interface EvaluateAngleRestoreOptions {
  /** Specific ports to evaluate. Defaults to all motors present in `liveMotors`. */
  readonly ports?: readonly PortName[]
  /** Maximum allowed wrapped difference (in degrees) between boot encoder and expected raw angle. Defaults to `5`. */
  readonly toleranceDeg?: number
  /** Whether all eligible motors must match (`"all-motors"`, default) or each restores independently (`"per-motor"`). */
  readonly policy?: AngleRestorePolicy
}

export interface AttachAnglePersistenceOptions {
  /** Stable identifier for this hub. Defaults to `hub.id`. */
  readonly hubId?: string
  /** Persistence backend. Defaults to `createLocalStorageAngleStore()`. */
  readonly store?: AngleStore
  /** Specific motor ports to track and restore. Defaults to all eligible motors on the hub. */
  readonly ports?: readonly PortName[]
  /** Maximum allowed wrapped difference (in degrees) between boot encoder and expected raw angle. Defaults to `5`. */
  readonly toleranceDeg?: number
  /** Whether all tracked motors must match (`"all-motors"`, default) or each restores independently (`"per-motor"`). */
  readonly policy?: AngleRestorePolicy
  /** Max `|speed|` (deg/s) considered stationary for auto-saving. Defaults to `5`. */
  readonly stationarySpeedDegS?: number
  /** Minimum interval (ms) between automatic saves. Defaults to `250`. */
  readonly saveIntervalMs?: number
  /** Max time (ms) to wait for initial motor telemetry on boot before timing out. Defaults to `2000`. */
  readonly bootTimeoutMs?: number
  /** Fired whenever a boot or program-restart restore cycle finishes. */
  readonly onRestore?: (result: AngleRestoreResult) => void
}

export interface AnglePersistenceHandle {
  /** Resolves with the result of the active (or most recent) restore cycle. */
  readonly ready: Promise<AngleRestoreResult>
  /** Most recent restore result, or `null` while awaiting initial telemetry. */
  readonly lastResult: AngleRestoreResult | null
  /** Immediately saves current tracked motor angles (when connected and telemetry is available). */
  saveNow(): Promise<void>
  /** Clears stored angles for this hub from the backing store. */
  clear(): Promise<void>
  /** Unsubscribes from hub updates and clears internal timers. */
  dispose(): void
}
