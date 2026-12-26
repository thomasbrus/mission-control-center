import {
  encodeLightOffPayload,
  encodeLightOnPayload,
  encodeMotorDcPayload,
  encodeMotorResetAnglePayload,
  encodeMotorRunAnglePayload,
  encodeMotorRunPayload,
  encodeMotorRunTargetPayload,
  encodeMotorRunUntilStalledPayload,
  encodeMotorStopPayload,
  encodeMotorTrackTargetPayload,
  type AckPacket,
} from "../protocol/codec"
import {
  HOST_OPCODE,
  portNameToIndex,
  type PortName,
  type StopModeName,
} from "../protocol/constants"
import type { CommandScheduler, DeliveryOptions } from "../protocol/scheduler"
import type { MotorLimitsSnapshot, SnapshotStore } from "./snapshot"

function wrap180(deg: number): number {
  const mod = (((Math.round(deg) + 180) % 360) + 360) % 360
  const wrapped = mod - 180
  return wrapped === 0 ? 0 : wrapped
}

export interface HsvColor {
  h: number
  s: number
  v: number
}

export class HubLight {
  private readonly scheduler: CommandScheduler
  private readonly store: SnapshotStore

  constructor(scheduler: CommandScheduler, store: SnapshotStore) {
    this.scheduler = scheduler
    this.store = store
  }

  on(color: HsvColor): void
  on(color: HsvColor, options: { delivery: "queued" }): Promise<AckPacket>
  on(color: HsvColor, options?: { delivery?: "coalesce" }): void
  on(color: HsvColor, options?: DeliveryOptions): void | Promise<AckPacket> {
    const payload = encodeLightOnPayload(color.h, color.s, color.v)
    this.store.update((prev) => ({
      ...prev,
      light: { on: true, h: color.h, s: color.s, v: color.v },
      lastUpdatedAt: Date.now(),
    }))
    if (options?.delivery === "queued") {
      return this.scheduler.enqueue("hub:light", HOST_OPCODE.LIGHT_ON, payload)
    }
    this.scheduler.coalesce("hub:light", HOST_OPCODE.LIGHT_ON, payload)
  }

  off(): void
  off(options: { delivery: "queued" }): Promise<AckPacket>
  off(options?: { delivery?: "coalesce" }): void
  off(options?: DeliveryOptions): void | Promise<AckPacket> {
    const payload = encodeLightOffPayload()
    this.store.update((prev) => ({
      ...prev,
      light: { ...prev.light, on: false },
      lastUpdatedAt: Date.now(),
    }))
    if (options?.delivery === "queued") {
      return this.scheduler.enqueue("hub:light", HOST_OPCODE.LIGHT_OFF, payload)
    }
    this.scheduler.coalesce("hub:light", HOST_OPCODE.LIGHT_OFF, payload)
  }
}

export class HubBattery {
  private readonly store: SnapshotStore

  constructor(store: SnapshotStore) {
    this.store = store
  }

  get voltageMv(): number {
    return this.store.getSnapshot().battery.voltageMv
  }

  get percentage(): number {
    return this.store.getSnapshot().battery.percentage
  }
}

export class HubImu {
  private readonly store: SnapshotStore

  constructor(store: SnapshotStore) {
    this.store = store
  }

  get pitch(): number {
    return this.store.getSnapshot().imu.pitch
  }

  get roll(): number {
    return this.store.getSnapshot().imu.roll
  }

  get heading(): number {
    return this.store.getSnapshot().imu.heading
  }
}

export class Motor {
  readonly port: PortName
  private readonly portIndex: number
  private readonly resourceKey: string
  private readonly scheduler: CommandScheduler
  private readonly store: SnapshotStore

  constructor(
    port: PortName,
    scheduler: CommandScheduler,
    store: SnapshotStore
  ) {
    this.port = port
    this.portIndex = portNameToIndex(port)
    this.resourceKey = `motor:${port}`
    this.scheduler = scheduler
    this.store = store
  }

  get angle(): number {
    return this.store.getSnapshot().motors[this.port]?.angle ?? 0
  }

  get speed(): number {
    return this.store.getSnapshot().motors[this.port]?.speed ?? 0
  }

  get load(): number {
    return this.store.getSnapshot().motors[this.port]?.load ?? 0
  }

  get stalled(): boolean {
    return this.store.getSnapshot().motors[this.port]?.stalled ?? false
  }

  get busy(): boolean {
    return this.store.getSnapshot().motors[this.port]?.busy ?? false
  }

  get limits(): MotorLimitsSnapshot | null {
    return this.store.getSnapshot().motors[this.port]?.limits ?? null
  }

  run(speed: number): void
  run(speed: number, options: { delivery: "queued" }): Promise<AckPacket>
  run(speed: number, options?: { delivery?: "coalesce" }): void
  run(speed: number, options?: DeliveryOptions): void | Promise<AckPacket> {
    const payload = encodeMotorRunPayload(this.portIndex, speed)
    if (options?.delivery === "queued") {
      return this.scheduler.enqueue(
        this.resourceKey,
        HOST_OPCODE.MOTOR_RUN,
        payload
      )
    }
    this.scheduler.coalesce(this.resourceKey, HOST_OPCODE.MOTOR_RUN, payload)
  }

  dc(duty: number): void
  dc(duty: number, options: { delivery: "queued" }): Promise<AckPacket>
  dc(duty: number, options?: { delivery?: "coalesce" }): void
  dc(duty: number, options?: DeliveryOptions): void | Promise<AckPacket> {
    const payload = encodeMotorDcPayload(this.portIndex, duty)
    if (options?.delivery === "queued") {
      return this.scheduler.enqueue(
        this.resourceKey,
        HOST_OPCODE.MOTOR_DC,
        payload
      )
    }
    this.scheduler.coalesce(this.resourceKey, HOST_OPCODE.MOTOR_DC, payload)
  }

  stop(mode: StopModeName = "brake"): Promise<AckPacket> {
    const payload = encodeMotorStopPayload(this.portIndex, mode)
    return this.scheduler.enqueue(
      this.resourceKey,
      HOST_OPCODE.MOTOR_STOP,
      payload
    )
  }

  runAngle(
    speed: number,
    angle: number,
    then: StopModeName = "hold"
  ): Promise<AckPacket> {
    const payload = encodeMotorRunAnglePayload(
      this.portIndex,
      speed,
      angle,
      then
    )
    return this.scheduler.enqueue(
      this.resourceKey,
      HOST_OPCODE.MOTOR_RUN_ANGLE,
      payload,
      { expectDone: true }
    )
  }

  resetAngle(angle = 0): Promise<AckPacket> {
    const targetAngle = Math.round(angle)
    const snap = this.store.getSnapshot().motors[this.port]
    const physicalRaw = wrap180((snap?.angle ?? 0) + (snap?.rawOffset ?? 0))
    const payload = encodeMotorResetAnglePayload(this.portIndex, targetAngle)
    return this.scheduler
      .enqueue(this.resourceKey, HOST_OPCODE.MOTOR_RESET_ANGLE, payload)
      .then((ack) => {
        const nextOffset = wrap180(physicalRaw - targetAngle)
        this.store.update((prev) => {
          const existing = prev.motors[this.port]
          if (!existing) {
            return prev
          }
          return {
            ...prev,
            motors: {
              ...prev.motors,
              [this.port]: {
                ...existing,
                angle: targetAngle,
                rawOffset: nextOffset,
              },
            },
            lastUpdatedAt: Date.now(),
          }
        })
        return ack
      })
  }

  trackTarget(targetAngle: number): void
  trackTarget(
    targetAngle: number,
    options: { delivery: "queued" }
  ): Promise<AckPacket>
  trackTarget(targetAngle: number, options?: { delivery?: "coalesce" }): void
  trackTarget(
    targetAngle: number,
    options?: DeliveryOptions
  ): void | Promise<AckPacket> {
    const payload = encodeMotorTrackTargetPayload(this.portIndex, targetAngle)
    if (options?.delivery === "queued") {
      return this.scheduler.enqueue(
        this.resourceKey,
        HOST_OPCODE.MOTOR_TRACK_TARGET,
        payload
      )
    }
    this.scheduler.coalesce(
      this.resourceKey,
      HOST_OPCODE.MOTOR_TRACK_TARGET,
      payload
    )
  }

  runTarget(
    speed: number,
    targetAngle: number,
    then?: StopModeName
  ): Promise<AckPacket>
  runTarget(
    speed: number,
    targetAngle: number,
    then: StopModeName,
    options: { delivery: "coalesce" }
  ): void
  runTarget(
    speed: number,
    targetAngle: number,
    then?: StopModeName,
    options?: { delivery?: "queued" }
  ): Promise<AckPacket>
  runTarget(
    speed: number,
    targetAngle: number,
    then: StopModeName = "hold",
    options?: DeliveryOptions
  ): void | Promise<AckPacket> {
    const payload = encodeMotorRunTargetPayload(
      this.portIndex,
      speed,
      targetAngle,
      then
    )
    if (options?.delivery === "coalesce") {
      this.scheduler.coalesce(
        this.resourceKey,
        HOST_OPCODE.MOTOR_RUN_TARGET,
        payload
      )
      return
    }
    return this.scheduler.enqueue(
      this.resourceKey,
      HOST_OPCODE.MOTOR_RUN_TARGET,
      payload,
      { expectDone: true }
    )
  }

  runUntilStalled(
    speed: number,
    then: StopModeName = "coast",
    dutyLimit = 0
  ): Promise<AckPacket> {
    const payload = encodeMotorRunUntilStalledPayload(
      this.portIndex,
      speed,
      then,
      dutyLimit
    )
    return this.scheduler.enqueue(
      this.resourceKey,
      HOST_OPCODE.MOTOR_RUN_UNTIL_STALLED,
      payload,
      { expectDone: true }
    )
  }
}
