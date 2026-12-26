import { isAbsoluteEncoderMotorDeviceId } from "../ble/constants"
import type { Hub } from "../devices/hub"
import type { HubSnapshot, MotorSnapshot } from "../devices/snapshot"
import { PORT_NAMES, type PortName } from "../protocol/constants"
import { createLocalStorageAngleStore } from "./store"
import type {
  AnglePersistenceHandle,
  AngleRestoreResult,
  AttachAnglePersistenceOptions,
  EvaluateAngleRestoreOptions,
  LiveMotorBootState,
  PortAngleRestoreDetail,
  StoredHubAngles,
  StoredMotorAngle,
} from "./types"

export const DEFAULT_ANGLE_TOLERANCE_DEG = 5
export const DEFAULT_STATIONARY_SPEED_DEG_S = 5
export const DEFAULT_SAVE_INTERVAL_MS = 250
export const DEFAULT_BOOT_TIMEOUT_MS = 2000

/** Wraps an angle in degrees into Pybricks' absolute encoder range `[-180, 179]`. */
export function wrap180(deg: number): number {
  const mod = (((Math.round(deg) + 180) % 360) + 360) % 360
  const wrapped = mod - 180
  return wrapped === 0 ? 0 : wrapped
}

/** Signed shortest angular difference `a - b` wrapped into `[-180, 179]`. */
export function angleDiff(a: number, b: number): number {
  return wrap180(a - b)
}

function isEligibleDeviceId(deviceId: number | undefined): boolean {
  return deviceId === undefined || isAbsoluteEncoderMotorDeviceId(deviceId)
}

function normalizePortList(ports: readonly PortName[]): PortName[] {
  const seen = new Set<PortName>()
  const out: PortName[] = []
  for (const port of ports) {
    if (!seen.has(port)) {
      seen.add(port)
      out.push(port)
    }
  }
  return out
}

/**
 * Evaluates whether saved multi-turn motor angles can safely be restored from
 * the hub's fresh boot physical encoder angles (`[-180, 179]`).
 */
export function evaluateAngleRestore(
  saved: StoredHubAngles | null,
  liveMotors: Readonly<Partial<Record<PortName, LiveMotorBootState>>>,
  options: EvaluateAngleRestoreOptions = {}
): AngleRestoreResult {
  const toleranceDeg = Math.max(
    0,
    options.toleranceDeg ?? DEFAULT_ANGLE_TOLERANCE_DEG
  )
  const policy = options.policy ?? "all-motors"
  const explicitPorts = options.ports
    ? normalizePortList(options.ports)
    : undefined

  const candidatePorts =
    explicitPorts ?? PORT_NAMES.filter((port) => liveMotors[port] !== undefined)

  const details: PortAngleRestoreDetail[] = []
  const eligiblePorts: PortName[] = []

  for (const port of candidatePorts) {
    const live = liveMotors[port]
    if (live && !isEligibleDeviceId(live.deviceId)) {
      details.push({
        port,
        status: "no-absolute-encoder",
        bootRawAngle: wrap180(live.bootRawAngle),
      })
      continue
    }
    eligiblePorts.push(port)
  }

  if (eligiblePorts.length === 0) {
    return {
      status: "no-eligible-motors",
      restoredPorts: [],
      details,
    }
  }

  const savedPorts = saved
    ? PORT_NAMES.filter((port) => saved.motors[port] !== undefined)
    : []

  if (!saved || savedPorts.length === 0) {
    for (const port of eligiblePorts) {
      const live = liveMotors[port]
      details.push({
        port,
        status: "missing-saved",
        ...(live ? { bootRawAngle: wrap180(live.bootRawAngle) } : {}),
      })
    }
    return {
      status: "no-saved-state",
      restoredPorts: [],
      details,
    }
  }

  const evaluated: PortAngleRestoreDetail[] = []

  for (const port of eligiblePorts) {
    const live = liveMotors[port]
    const savedEntry = saved.motors[port]

    if (!live) {
      evaluated.push({
        port,
        status: "missing-motor",
        ...(savedEntry
          ? {
              savedAngle: savedEntry.angle,
              expectedRawAngle: savedEntry.expectedRawAngle,
            }
          : {}),
      })
      continue
    }

    const bootRawAngle = wrap180(live.bootRawAngle)

    if (!savedEntry) {
      evaluated.push({
        port,
        status: "missing-saved",
        bootRawAngle,
      })
      continue
    }

    if (
      savedEntry.deviceId !== undefined &&
      live.deviceId !== undefined &&
      savedEntry.deviceId !== live.deviceId
    ) {
      evaluated.push({
        port,
        status: "device-mismatch",
        bootRawAngle,
        savedAngle: savedEntry.angle,
        expectedRawAngle: savedEntry.expectedRawAngle,
      })
      continue
    }

    const driftDeg = angleDiff(bootRawAngle, savedEntry.expectedRawAngle)
    if (Math.abs(driftDeg) <= toleranceDeg) {
      evaluated.push({
        port,
        status: "restored",
        bootRawAngle,
        savedAngle: savedEntry.angle,
        expectedRawAngle: savedEntry.expectedRawAngle,
        driftDeg,
        restoredAngle: savedEntry.angle + driftDeg,
      })
    } else {
      evaluated.push({
        port,
        status: "mismatch",
        bootRawAngle,
        savedAngle: savedEntry.angle,
        expectedRawAngle: savedEntry.expectedRawAngle,
        driftDeg,
      })
    }
  }

  // When auto-tracking all motors on the hub under `all-motors`, an unplugged
  // previously saved motor should invalidate the hub-wide restore.
  if (!explicitPorts && policy === "all-motors") {
    const eligibleSet = new Set(eligiblePorts)
    for (const port of savedPorts) {
      if (!eligibleSet.has(port)) {
        const savedEntry = saved.motors[port]!
        evaluated.push({
          port,
          status: "missing-motor",
          savedAngle: savedEntry.angle,
          expectedRawAngle: savedEntry.expectedRawAngle,
        })
      }
    }
  }

  const allDetails = [...details, ...evaluated]
  const matched = evaluated.filter((item) => item.status === "restored")
  const failed = evaluated.filter((item) => item.status !== "restored")

  if (failed.length === 0) {
    return {
      status: "restored",
      restoredPorts: matched.map((item) => item.port),
      details: allDetails,
    }
  }

  const hasAngleMismatch = failed.some((item) => item.status === "mismatch")

  if (policy === "all-motors") {
    return {
      status: hasAngleMismatch ? "mismatch" : "port-mismatch",
      restoredPorts: [],
      details: allDetails.map((item) =>
        item.status === "restored"
          ? { ...item, status: "skipped-by-policy" }
          : item
      ),
    }
  }

  if (matched.length > 0) {
    return {
      status: "partial",
      restoredPorts: matched.map((item) => item.port),
      details: allDetails,
    }
  }

  return {
    status: hasAngleMismatch ? "mismatch" : "port-mismatch",
    restoredPorts: [],
    details: allDetails,
  }
}

function getTrackedEligibleMotors(
  snapshot: HubSnapshot,
  explicitPorts: readonly PortName[] | undefined
): MotorSnapshot[] {
  const ports =
    explicitPorts ??
    PORT_NAMES.filter((port) => snapshot.motors[port] !== undefined)
  const out: MotorSnapshot[] = []
  for (const port of ports) {
    const motor = snapshot.motors[port]
    if (!motor || !isEligibleDeviceId(motor.deviceId)) {
      continue
    }
    out.push(motor)
  }
  return out
}

function buildStoredRecord(
  motors: readonly MotorSnapshot[],
  now = Date.now()
): StoredHubAngles | null {
  const map: Partial<Record<PortName, StoredMotorAngle>> = {}
  let count = 0
  for (const motor of motors) {
    if (!motor.hasTelemetry) {
      continue
    }
    const angle = Math.round(motor.angle)
    const expectedRawAngle = wrap180(angle + (motor.rawOffset ?? 0))
    map[motor.port] = {
      angle,
      expectedRawAngle,
      ...(motor.deviceId !== undefined ? { deviceId: motor.deviceId } : {}),
    }
    count += 1
  }
  if (count === 0) {
    return null
  }
  return {
    version: 1,
    updatedAt: now,
    motors: map,
  }
}

function serializeMotorRecords(
  motors: Readonly<Partial<Record<PortName, StoredMotorAngle>>>
): string {
  const parts: string[] = []
  for (const port of PORT_NAMES) {
    const entry = motors[port]
    if (!entry) {
      continue
    }
    parts.push(
      `${port}:${entry.angle}:${entry.expectedRawAngle}:${entry.deviceId ?? ""}`
    )
  }
  return parts.join("|")
}

function captureSnapshotFingerprint(
  snapshot: HubSnapshot,
  explicitPorts: readonly PortName[] | undefined
): string {
  const motors = getTrackedEligibleMotors(snapshot, explicitPorts)
  const record = buildStoredRecord(motors, 0)
  return record ? serializeMotorRecords(record.motors) : ""
}

/**
 * Attaches multi-turn motor angle persistence to a connected `Hub`.
 *
 * On boot (and after `stopProgram()` -> `startProgram()`), waits for the hub's
 * initial `MOTOR_STATE` telemetry, compares each tracked motor's physical
 * `[-180°, 179°]` encoder reading against the stored snapshot within
 * `toleranceDeg`, and calls `motor.resetAngle()` when valid. Thereafter saves
 * stationary angles whenever tracked motors settle at a new position.
 */
export function attachAnglePersistence(
  hub: Hub,
  options: AttachAnglePersistenceOptions = {}
): AnglePersistenceHandle {
  const hubId = options.hubId ?? hub.id
  if (!hubId) {
    throw new Error(
      "attachAnglePersistence requires a hubId (pass options.hubId or use a transport with deviceId)."
    )
  }

  const store = options.store ?? createLocalStorageAngleStore()
  const explicitPorts = options.ports
    ? normalizePortList(options.ports)
    : undefined
  const toleranceDeg = Math.max(
    0,
    options.toleranceDeg ?? DEFAULT_ANGLE_TOLERANCE_DEG
  )
  const policy = options.policy ?? "all-motors"
  const stationarySpeedDegS = Math.max(
    0,
    options.stationarySpeedDegS ?? DEFAULT_STATIONARY_SPEED_DEG_S
  )
  const saveIntervalMs = Math.max(
    0,
    options.saveIntervalMs ?? DEFAULT_SAVE_INTERVAL_MS
  )
  const bootTimeoutMs = Math.max(
    1,
    options.bootTimeoutMs ?? DEFAULT_BOOT_TIMEOUT_MS
  )
  const onRestore = options.onRestore

  let disposed = false
  let restoreCycleId = 0
  let restoreInProgress = false
  let waitingForBootTelemetry = false
  let bootTimer: ReturnType<typeof setTimeout> | null = null
  let saveTimer: ReturnType<typeof setTimeout> | null = null
  let lastSavedAt = 0
  let lastSavedFingerprint = ""
  let baselineFingerprint = ""
  let allowAutoSave = false
  let hasChangedSinceRestore = false
  let lastResult: AngleRestoreResult | null = null
  let prevProgramRunning = hub.snapshot.programRunning

  let resolveReady!: (result: AngleRestoreResult) => void
  let readyPromise = new Promise<AngleRestoreResult>((resolve) => {
    resolveReady = resolve
  })

  function clearBootTimer() {
    if (bootTimer !== null) {
      clearTimeout(bootTimer)
      bootTimer = null
    }
  }

  function clearSaveTimer() {
    if (saveTimer !== null) {
      clearTimeout(saveTimer)
      saveTimer = null
    }
  }

  function finishCycle(cycleId: number, result: AngleRestoreResult) {
    if (cycleId !== restoreCycleId) {
      return
    }
    clearBootTimer()
    waitingForBootTelemetry = false
    restoreInProgress = false
    lastResult = result
    resolveReady(result)
    onRestore?.(result)
  }

  async function persistCurrent(force: boolean): Promise<void> {
    if (disposed) {
      return
    }
    const snapshot = hub.snapshot
    if (
      snapshot.connectionState !== "connected" ||
      !snapshot.programRunning ||
      restoreInProgress ||
      waitingForBootTelemetry
    ) {
      return
    }

    const motors = getTrackedEligibleMotors(snapshot, explicitPorts)
    if (motors.length === 0) {
      return
    }

    if (!force) {
      for (const motor of motors) {
        if (
          !motor.hasTelemetry ||
          motor.busy ||
          Math.abs(motor.speed) > stationarySpeedDegS
        ) {
          return
        }
      }
    }

    const record = buildStoredRecord(motors)
    if (!record) {
      return
    }

    const fingerprint = serializeMotorRecords(record.motors)
    if (!force && fingerprint === lastSavedFingerprint) {
      return
    }

    lastSavedFingerprint = fingerprint
    lastSavedAt = Date.now()
    await store.save(hubId!, record)
  }

  function scheduleAutoSave() {
    if (disposed || restoreInProgress || waitingForBootTelemetry) {
      return
    }
    const snapshot = hub.snapshot
    if (snapshot.connectionState !== "connected" || !snapshot.programRunning) {
      return
    }

    const currentFingerprint = captureSnapshotFingerprint(
      snapshot,
      explicitPorts
    )
    if (!allowAutoSave) {
      if (
        !hasChangedSinceRestore &&
        currentFingerprint !== "" &&
        currentFingerprint !== baselineFingerprint
      ) {
        hasChangedSinceRestore = true
        allowAutoSave = true
      } else {
        return
      }
    }

    const motors = getTrackedEligibleMotors(snapshot, explicitPorts)
    if (motors.length === 0) {
      return
    }
    for (const motor of motors) {
      if (
        !motor.hasTelemetry ||
        motor.busy ||
        Math.abs(motor.speed) > stationarySpeedDegS
      ) {
        clearSaveTimer()
        return
      }
    }

    if (currentFingerprint === lastSavedFingerprint) {
      return
    }

    const elapsed = Date.now() - lastSavedAt
    if (elapsed >= saveIntervalMs) {
      clearSaveTimer()
      void persistCurrent(false)
      return
    }

    if (saveTimer === null) {
      saveTimer = setTimeout(() => {
        saveTimer = null
        void persistCurrent(false)
      }, saveIntervalMs - elapsed)
    }
  }

  function hasAllExpectedTelemetry(snapshot: HubSnapshot): boolean {
    const candidatePorts =
      explicitPorts ??
      PORT_NAMES.filter((port) => snapshot.motors[port] !== undefined)

    // For explicit ports, wait for every *connected* requested motor to emit
    // telemetry (missing ports are handled by `evaluateAngleRestore`).
    const connectedPorts = candidatePorts.filter(
      (port) => snapshot.motors[port] !== undefined
    )

    if (connectedPorts.length === 0) {
      return true
    }

    return connectedPorts.every(
      (port) => snapshot.motors[port]?.hasTelemetry === true
    )
  }

  function flushPendingSave(snapshot: HubSnapshot) {
    if (
      saveTimer === null ||
      !allowAutoSave ||
      restoreInProgress ||
      waitingForBootTelemetry
    ) {
      clearSaveTimer()
      return
    }
    clearSaveTimer()
    const motors = getTrackedEligibleMotors(snapshot, explicitPorts)
    if (motors.length === 0) {
      return
    }
    for (const motor of motors) {
      if (
        !motor.hasTelemetry ||
        motor.busy ||
        Math.abs(motor.speed) > stationarySpeedDegS
      ) {
        return
      }
    }
    const record = buildStoredRecord(motors)
    if (!record) {
      return
    }
    const fingerprint = serializeMotorRecords(record.motors)
    if (fingerprint === lastSavedFingerprint) {
      return
    }
    lastSavedFingerprint = fingerprint
    lastSavedAt = Date.now()
    void store.save(hubId!, record)
  }

  async function runRestore(cycleId: number) {
    if (disposed || cycleId !== restoreCycleId) {
      return
    }
    clearBootTimer()
    waitingForBootTelemetry = false
    restoreInProgress = true

    // Load saved angles first; the microtask yield also lets native telemetry
    // emitted in the same tick populate motor `deviceId` before evaluation.
    let saved: StoredHubAngles | null = null
    try {
      saved = await store.load(hubId!)
    } catch {
      saved = null
    }

    if (disposed || cycleId !== restoreCycleId) {
      return
    }
    if (
      hub.snapshot.connectionState !== "connected" ||
      !hub.snapshot.programRunning
    ) {
      finishCycle(cycleId, {
        status: "disconnected",
        restoredPorts: [],
        details: [],
      })
      return
    }

    const snapshot = hub.snapshot
    const liveMotors: Partial<Record<PortName, LiveMotorBootState>> = {}
    for (const port of PORT_NAMES) {
      const motor = snapshot.motors[port]
      if (!motor || !motor.hasTelemetry) {
        continue
      }
      liveMotors[port] = {
        bootRawAngle: wrap180(motor.angle + (motor.rawOffset ?? 0)),
        ...(motor.deviceId !== undefined ? { deviceId: motor.deviceId } : {}),
      }
    }

    const evaluation = evaluateAngleRestore(saved, liveMotors, {
      ports: explicitPorts,
      toleranceDeg,
      policy,
    })

    const restoredDetails = evaluation.details.filter(
      (detail) =>
        detail.status === "restored" && detail.restoredAngle !== undefined
    )

    if (restoredDetails.length > 0) {
      try {
        await Promise.all(
          restoredDetails.map((detail) =>
            hub.motor(detail.port).resetAngle(detail.restoredAngle!)
          )
        )
      } catch {
        if (disposed || cycleId !== restoreCycleId) {
          return
        }
        finishCycle(cycleId, {
          status: "disconnected",
          restoredPorts: [],
          details: evaluation.details,
        })
        return
      }
    }

    if (disposed || cycleId !== restoreCycleId) {
      return
    }

    baselineFingerprint = captureSnapshotFingerprint(
      hub.snapshot,
      explicitPorts
    )
    hasChangedSinceRestore = false
    allowAutoSave =
      evaluation.status === "restored" || evaluation.status === "partial"

    if (allowAutoSave) {
      const record = buildStoredRecord(
        getTrackedEligibleMotors(hub.snapshot, explicitPorts)
      )
      if (record) {
        const fingerprint = serializeMotorRecords(record.motors)
        lastSavedFingerprint = fingerprint
        const hadDrift = restoredDetails.some(
          (detail) => (detail.driftDeg ?? 0) !== 0
        )
        if (hadDrift) {
          lastSavedAt = Date.now()
          await store.save(hubId!, record)
        }
      }
    }

    finishCycle(cycleId, evaluation)
  }

  function startRestoreCycle(createNewPromise: boolean) {
    clearBootTimer()
    clearSaveTimer()
    restoreCycleId += 1
    const cycleId = restoreCycleId
    restoreInProgress = false
    waitingForBootTelemetry = false
    allowAutoSave = false
    hasChangedSinceRestore = false

    if (createNewPromise) {
      readyPromise = new Promise<AngleRestoreResult>((resolve) => {
        resolveReady = resolve
      })
    }

    const snapshot = hub.snapshot
    if (snapshot.connectionState !== "connected") {
      finishCycle(cycleId, {
        status: "disconnected",
        restoredPorts: [],
        details: [],
      })
      return
    }

    waitingForBootTelemetry = true
    bootTimer = setTimeout(() => {
      bootTimer = null
      if (!waitingForBootTelemetry || cycleId !== restoreCycleId) {
        return
      }
      finishCycle(cycleId, {
        status: "timeout",
        restoredPorts: [],
        details: [],
      })
    }, bootTimeoutMs)

    if (snapshot.programRunning && hasAllExpectedTelemetry(snapshot)) {
      void runRestore(cycleId)
    }
  }

  const unsubscribe = hub.subscribe((snapshot) => {
    if (disposed) {
      return
    }

    if (snapshot.connectionState === "disconnected") {
      flushPendingSave(snapshot)
      if (waitingForBootTelemetry || restoreInProgress) {
        finishCycle(restoreCycleId, {
          status: "disconnected",
          restoredPorts: [],
          details: [],
        })
      }
      prevProgramRunning = false
      return
    }

    const wasRunning = prevProgramRunning
    prevProgramRunning = snapshot.programRunning

    if (wasRunning && !snapshot.programRunning) {
      flushPendingSave(snapshot)
      return
    }

    if (!wasRunning && snapshot.programRunning) {
      startRestoreCycle(true)
      return
    }

    if (waitingForBootTelemetry && snapshot.programRunning) {
      if (hasAllExpectedTelemetry(snapshot)) {
        void runRestore(restoreCycleId)
      }
      return
    }

    if (snapshot.programRunning && !restoreInProgress) {
      scheduleAutoSave()
    }
  })

  startRestoreCycle(false)

  return {
    get ready() {
      return readyPromise
    },
    get lastResult() {
      return lastResult
    },
    async saveNow() {
      clearSaveTimer()
      allowAutoSave = true
      hasChangedSinceRestore = true
      await persistCurrent(true)
    },
    async clear() {
      clearSaveTimer()
      lastSavedFingerprint = ""
      await store.clear(hubId)
    },
    dispose() {
      if (disposed) {
        return
      }
      disposed = true
      clearBootTimer()
      clearSaveTimer()
      unsubscribe()
      if (waitingForBootTelemetry || restoreInProgress) {
        waitingForBootTelemetry = false
        restoreInProgress = false
        resolveReady({
          status: "disconnected",
          restoredPorts: [],
          details: [],
        })
      }
    },
  }
}
