import {
  LEGO_DEVICE_TYPE_ID,
  PYBRICKS_COMMAND,
  PYBRICKS_EVENT,
  PYBRICKS_STATUS_FLAG,
  PYBRICKS_TELEMETRY_MANUFACTURER,
} from "../ble/constants"
import { PROTOCOL_VERSION, RUNTIME_HASH } from "../generated/runtime"
import {
  FrameParser,
  encodeTelemetryPacket,
  type TelemetryPacket,
} from "../protocol/codec"
import {
  ACK_STATUS,
  DEVICE_TYPE,
  HOST_OPCODE,
  HUB_TYPE,
  MOTOR_STATE_FLAG,
  SENSOR_COLOR,
  type DeviceTypeCode,
  type SensorColorCode,
} from "../protocol/constants"
import { MockTransport } from "../transport/mock"

export interface SimulatedLifecycleTiming {
  /** Delay for BLE connect/pairing before runtime check begins (ms). */
  connectMs?: number
  /** Delay for fast-path runtime check before responding to START_USER_PROGRAM (ms). */
  checkMs?: number
  /** Delay for stopping a running program (ms). */
  stopMs?: number
  /** Delay for program metadata erase/commit writes (ms). */
  metaWriteMs?: number
  /** Extra delay per RAM upload chunk during auto-flash (ms). */
  uploadChunkMs?: number
  /** Delay for booting the freshly flashed runtime and emitting HELLO (ms). */
  startMs?: number
}

export interface SimulatedHubOptions {
  deviceId?: string
  name?: string
  /** If true, first StartUserProgram times out or mismatches hash to exercise auto-flash. */
  requireFlash?: boolean
  writeLatencyMs?: number
  /** Optional simulated latencies for connection and flashing lifecycle steps (defaults to 0ms). */
  lifecycleTiming?: SimulatedLifecycleTiming
  maxWriteSize?: number
  watchdogTimeoutMs?: number
  devices?: DeviceTypeCode[]
  /** Optional initial physical rotor angles (in degrees) per port index. */
  initialMotorAngles?: readonly number[]
  /** Optional native LEGO device IDs per port index for motors (defaults to Technic Large / SPIKE Medium). */
  motorDeviceIds?: readonly number[]
  /** Optional simulated Force Sensor input (0..10 N, or null for idle). */
  forceSource?: () => number | null
  /** Optional simulated Ultrasonic Sensor distance (0..2000 mm, or null for smooth wave). */
  ultrasonicSource?: () => number | null
  /** Optional simulated Color Sensor hue/saturation/value/reflection/colorCode. */
  colorSource?: () => {
    h: number
    s: number
    v: number
    reflection: number
    colorCode: SensorColorCode
  } | null
  /** Optional simulated Color and Distance Sensor reading. */
  colorDistanceSource?: () => {
    h: number
    s: number
    v: number
    reflection: number
    distancePct: number
    colorCode: SensorColorCode
  } | null
}

interface SimMotor {
  angle: number
  physicalAngle: number
  speed: number
  targetSpeed: number
  load: number
  stalled: boolean
  activeSeq: number
  remainingAngle: number
  trackTargetAngle: number | null
  stallMode: boolean
  stallDutyLimit: number | null
}

function wrap180(deg: number): number {
  const mod = (((Math.round(deg) + 180) % 360) + 360) % 360
  const wrapped = mod - 180
  return wrapped === 0 ? 0 : wrapped
}

const textEncoder = new TextEncoder()

function wrapAppData(packet: TelemetryPacket): Uint8Array {
  const payload = encodeTelemetryPacket(packet)
  const out = new Uint8Array(1 + payload.length)
  out[0] = PYBRICKS_EVENT.WRITE_APP_DATA
  out.set(payload, 1)
  return out
}

function wrapStatusReport(flags: number): Uint8Array {
  const out = new Uint8Array(5)
  const view = new DataView(out.buffer)
  view.setUint8(0, PYBRICKS_EVENT.STATUS_REPORT)
  view.setUint32(1, flags >>> 0, true)
  return out
}

function wrapStdout(text: string): Uint8Array {
  const bytes = textEncoder.encode(text)
  const out = new Uint8Array(1 + bytes.length)
  out[0] = PYBRICKS_EVENT.WRITE_STDOUT
  out.set(bytes, 1)
  return out
}

interface RawNativeTelemetryItem {
  deviceId: number
  location: number
  mode: number
  payload: Uint8Array
}

function wrapNativeTelemetry(
  items: readonly RawNativeTelemetryItem[]
): Uint8Array {
  let totalBytes = 1
  for (const item of items) {
    totalBytes += 2 + 6 + item.payload.length
  }
  const out = new Uint8Array(totalBytes)
  const view = new DataView(out.buffer)
  out[0] = PYBRICKS_EVENT.WRITE_TELEMETRY
  let offset = 1
  for (const item of items) {
    const msgSize = 6 + item.payload.length
    view.setUint16(offset, msgSize, true)
    offset += 2
    view.setUint8(offset, PYBRICKS_TELEMETRY_MANUFACTURER.LEGO)
    view.setUint16(offset + 1, item.deviceId, true)
    view.setUint16(offset + 3, item.location, true)
    view.setUint8(offset + 5, item.mode)
    out.set(item.payload, offset + 6)
    offset += msgSize
  }
  return out
}

/**
 * Creates a MockTransport wired to an in-memory Pybricks hub simulator.
 * Exercises the real binary protocol, auto-flash handshake, watchdog, motor preemption, and telemetry.
 */
export function createSimulatedTransport(
  options: SimulatedHubOptions = {}
): MockTransport {
  const devices: DeviceTypeCode[] = options.devices ?? [
    DEVICE_TYPE.MOTOR,
    DEVICE_TYPE.COLOR_DISTANCE_SENSOR,
    DEVICE_TYPE.MOTOR,
    DEVICE_TYPE.COLOR_SENSOR,
    DEVICE_TYPE.ULTRASONIC_SENSOR,
    DEVICE_TYPE.FORCE_SENSOR,
  ]
  const watchdogTimeoutMs = options.watchdogTimeoutMs ?? 500
  const lifecycleTiming = options.lifecycleTiming ?? {}
  const sleep = (ms: number): Promise<void> =>
    ms > 0
      ? new Promise((resolve) => setTimeout(resolve, ms))
      : Promise.resolve()
  let hasFlashed = !(options.requireFlash ?? false)
  let justFlashed = false
  let uploadedSize = 0
  let running = false
  let lastRxAt = Date.now()
  let watchdogTripped = false
  let tickTimer: ReturnType<typeof setInterval> | null = null
  let simTimeSec = 0
  let simForceN = 0

  const parser = new FrameParser()
  const motors: Array<SimMotor | null> = devices.map((d, idx) =>
    d === DEVICE_TYPE.MOTOR
      ? {
          angle: wrap180(options.initialMotorAngles?.[idx] ?? 0),
          physicalAngle: options.initialMotorAngles?.[idx] ?? 0,
          speed: 0,
          targetSpeed: 0,
          load: 0,
          stalled: false,
          activeSeq: 0,
          remainingAngle: 0,
          trackTargetAngle: null,
          stallMode: false,
          stallDutyLimit: null,
        }
      : null
  )

  const emitAck = (
    transport: MockTransport,
    seq: number,
    status: (typeof ACK_STATUS)[keyof typeof ACK_STATUS],
    errorCode = 0
  ) => {
    if (seq === 0) {
      return
    }
    transport.emitNotification(
      wrapAppData({ type: "ack", seq, status, errorCode })
    )
  }

  const preemptMotor = (transport: MockTransport, idx: number) => {
    const m = motors[idx]
    if (m) {
      m.trackTargetAngle = null
      m.stallMode = false
      m.stallDutyLimit = null
      m.stalled = false
      if (m.activeSeq !== 0) {
        const prevSeq = m.activeSeq
        m.activeSeq = 0
        m.remainingAngle = 0
        emitAck(transport, prevSeq, ACK_STATUS.CANCELLED)
      }
    }
  }

  const stopLoop = () => {
    running = false
    if (tickTimer) {
      clearInterval(tickTimer)
      tickTimer = null
    }
  }

  const startProgram = (transport: MockTransport) => {
    stopLoop()
    parser.reset()

    if (!hasFlashed) {
      // Simulate stale runtime hash to trigger auto-flash fallback
      transport.emitNotification(
        wrapAppData({
          type: "hello",
          protocolVersion: PROTOCOL_VERSION,
          runtimeHash: 0x00000001,
          hubType: HUB_TYPE.TECHNIC_HUB,
          portCount: devices.length,
          devices,
        })
      )
      return
    }

    running = true
    lastRxAt = Date.now()
    watchdogTripped = false

    transport.emitNotification(
      wrapStatusReport(PYBRICKS_STATUS_FLAG.USER_PROGRAM_RUNNING)
    )

    transport.emitNotification(
      wrapStdout("[sim] Pybricks runtime v1 booted (TechnicHub)\n")
    )

    transport.emitNotification(
      wrapAppData({
        type: "hello",
        protocolVersion: PROTOCOL_VERSION,
        runtimeHash: RUNTIME_HASH,
        hubType: HUB_TYPE.TECHNIC_HUB,
        portCount: devices.length,
        devices,
      })
    )

    transport.emitNotification(
      wrapAppData({
        type: "hub_battery",
        voltageMv: 7820,
        percentage: 76,
      })
    )

    motors.forEach((m, idx) => {
      if (m) {
        // Mirror Pybricks Motor(port, reset_angle=True) reading raw physical [-180, 179] on boot
        m.angle = wrap180(m.physicalAngle)
        m.speed = 0
        m.targetSpeed = 0
        m.stalled = false
        m.activeSeq = 0
        m.remainingAngle = 0
        m.trackTargetAngle = null
        m.stallMode = false
        m.stallDutyLimit = null
        transport.emitNotification(
          wrapAppData({
            type: "motor_limits",
            port: idx,
            speed: 1000,
            acceleration: 2000,
            torque: 350,
          })
        )
      }
    })

    const dtSec = 0.05
    const SIM_COLOR_CYCLE: ReadonlyArray<{
      h: number
      s: number
      v: number
      reflection: number
      colorCode: SensorColorCode
    }> = [
      { h: 0, s: 92, v: 88, reflection: 62, colorCode: SENSOR_COLOR.RED },
      { h: 48, s: 94, v: 96, reflection: 84, colorCode: SENSOR_COLOR.YELLOW },
      { h: 135, s: 82, v: 74, reflection: 51, colorCode: SENSOR_COLOR.GREEN },
      { h: 214, s: 90, v: 82, reflection: 44, colorCode: SENSOR_COLOR.BLUE },
      { h: 0, s: 4, v: 96, reflection: 95, colorCode: SENSOR_COLOR.WHITE },
    ]
    let tickCount = 0
    tickTimer = setInterval(() => {
      if (!running || !transport.connected) {
        stopLoop()
        return
      }
      simTimeSec += dtSec
      tickCount += 1

      if (tickCount === 1 || tickCount % 20 === 0) {
        transport.emitNotification(
          wrapAppData({
            type: "hub_battery",
            voltageMv: 7820,
            percentage: 76,
          })
        )
      }

      if (!watchdogTripped && Date.now() - lastRxAt > watchdogTimeoutMs) {
        watchdogTripped = true
        motors.forEach((m, idx) => {
          if (m) {
            preemptMotor(transport, idx)
            m.targetSpeed = 0
            m.speed = 0
          }
        })
        transport.emitNotification(
          wrapStdout("[sim] Watchdog tripped — braking motors\n")
        )
        transport.emitNotification(wrapAppData({ type: "watchdog_tripped" }))
      }

      // Subtle IMU drift/motion
      const pitch = Math.round(Math.sin(simTimeSec * 0.7) * 4)
      const roll = Math.round(Math.cos(simTimeSec * 0.5) * 3)
      const heading = Math.round(((simTimeSec * 6) % 360) - 180)
      transport.emitNotification(
        wrapAppData({ type: "hub_imu", pitch, roll, heading })
      )

      motors.forEach((m, idx) => {
        if (!m) {
          return
        }
        if (m.activeSeq !== 0) {
          const step =
            Math.sign(m.remainingAngle) * Math.abs(m.targetSpeed) * dtSec
          if (Math.abs(step) >= Math.abs(m.remainingAngle)) {
            m.angle += m.remainingAngle
            m.physicalAngle += m.remainingAngle
            m.remainingAngle = 0
            m.speed = 0
            m.targetSpeed = 0
            if (m.stallMode) {
              m.stalled = true
              m.stallMode = false
            }
            const doneSeq = m.activeSeq
            m.activeSeq = 0
            emitAck(transport, doneSeq, ACK_STATUS.DONE)
          } else {
            m.angle += step
            m.physicalAngle += step
            m.remainingAngle -= step
            m.speed = Math.sign(m.remainingAngle) * Math.abs(m.targetSpeed)
          }
        } else if (m.trackTargetAngle !== null) {
          const diff = m.trackTargetAngle - m.angle
          const maxStep = 900 * dtSec
          if (Math.abs(diff) <= 0.5) {
            m.physicalAngle += m.trackTargetAngle - m.angle
            m.angle = m.trackTargetAngle
            m.speed = 0
          } else {
            const step = Math.sign(diff) * Math.min(Math.abs(diff), maxStep)
            m.angle += step
            m.physicalAngle += step
            m.speed = step / dtSec
          }
        } else {
          m.speed += (m.targetSpeed - m.speed) * 0.45
          if (Math.abs(m.speed) < 1) {
            m.speed = 0
          }
          const delta = m.speed * dtSec
          m.angle += delta
          m.physicalAngle += delta
        }

        const torqueCap =
          m.stallDutyLimit !== null
            ? Math.max(1, Math.round((350 * m.stallDutyLimit) / 100))
            : 350
        m.load = m.stalled
          ? torqueCap
          : Math.min(torqueCap, Math.round(Math.abs(m.speed) * 0.12))
        if (m.stalled && !m.stallMode) {
          m.stallDutyLimit = null
        }
        const flags =
          (m.stalled ? MOTOR_STATE_FLAG.STALLED : 0) |
          (m.activeSeq !== 0 ? MOTOR_STATE_FLAG.BUSY : 0)

        transport.emitNotification(
          wrapAppData({
            type: "motor_state",
            port: idx,
            angle: Math.round(m.angle),
            speed: Math.round(m.speed),
            load: m.load,
            flags,
            stalled: m.stalled,
            busy: m.activeSeq !== 0,
          })
        )
      })

      const targetForce = options.forceSource?.()
      const desiredForce =
        targetForce !== null && targetForce !== undefined
          ? Math.min(10, Math.max(0, targetForce))
          : 0
      simForceN += (desiredForce - simForceN) * 0.35
      if (Math.abs(simForceN - desiredForce) < 0.05) {
        simForceN = desiredForce
      }

      const forceTenths = Math.round(simForceN * 10)
      const distTenths = Math.round(simForceN * 0.8 * 10)

      const colorIdx = Math.floor(simTimeSec / 3.5) % SIM_COLOR_CYCLE.length
      const defaultColor = SIM_COLOR_CYCLE[colorIdx]!
      const simColor = options.colorSource?.() ?? defaultColor

      const defaultUltraMm = Math.round(420 + Math.sin(simTimeSec * 0.9) * 340)
      const simUltraMm = options.ultrasonicSource?.() ?? defaultUltraMm

      const defaultCdPct = Math.round(50 + Math.sin(simTimeSec * 1.15) * 40)
      const simCd = options.colorDistanceSource?.() ?? {
        ...SIM_COLOR_CYCLE[(colorIdx + 2) % SIM_COLOR_CYCLE.length]!,
        distancePct: defaultCdPct,
      }

      devices.forEach((dtype, idx) => {
        if (dtype === DEVICE_TYPE.FORCE_SENSOR) {
          transport.emitNotification(
            wrapAppData({
              type: "force_sensor_state",
              port: idx,
              forceN: Number((forceTenths / 10).toFixed(1)),
              distanceMm: Number((distTenths / 10).toFixed(1)),
              touched: simForceN >= 0.1,
              pressed: simForceN >= 0.5,
            })
          )
        } else if (dtype === DEVICE_TYPE.COLOR_SENSOR && tickCount % 2 === 0) {
          transport.emitNotification(
            wrapAppData({
              type: "color_sensor_state",
              port: idx,
              h: simColor.h,
              s: simColor.s,
              v: simColor.v,
              reflection: simColor.reflection,
              colorCode: simColor.colorCode,
            })
          )
        } else if (dtype === DEVICE_TYPE.ULTRASONIC_SENSOR) {
          transport.emitNotification(
            wrapAppData({
              type: "ultrasonic_sensor_state",
              port: idx,
              distanceMm: simUltraMm,
              presence: false,
            })
          )
        } else if (
          dtype === DEVICE_TYPE.COLOR_DISTANCE_SENSOR &&
          tickCount % 2 === 0
        ) {
          transport.emitNotification(
            wrapAppData({
              type: "color_distance_sensor_state",
              port: idx,
              h: simCd.h,
              s: simCd.s,
              v: simCd.v,
              reflection: simCd.reflection,
              distancePct: simCd.distancePct,
              colorCode: simCd.colorCode,
            })
          )
        }
      })

      const nativeItems: RawNativeTelemetryItem[] = []
      motors.forEach((m, idx) => {
        if (!m) {
          return
        }
        const payload = new Uint8Array(7)
        const view = new DataView(payload.buffer)
        view.setInt32(0, Math.round(m.angle), true)
        view.setInt16(4, Math.round(m.speed), true)
        view.setUint8(
          6,
          (m.activeSeq === 0 ? 0x01 : 0) | (m.stalled ? 0x02 : 0)
        )
        nativeItems.push({
          deviceId:
            options.motorDeviceIds?.[idx] ??
            (idx === 0
              ? LEGO_DEVICE_TYPE_ID.TECHNIC_L_MOTOR
              : LEGO_DEVICE_TYPE_ID.SPIKE_M_MOTOR),
          location: idx,
          mode: 0,
          payload,
        })
      })
      if (nativeItems.length > 0) {
        transport.emitNotification(wrapNativeTelemetry(nativeItems))
      }
    }, 50)
  }

  const transport = new MockTransport({
    deviceId: options.deviceId,
    name: options.name ?? "Simulated Technic Hub",
    connectLatencyMs: lifecycleTiming.connectMs ?? 0,
    writeLatencyMs: options.writeLatencyMs ?? 4,
    maxWriteSize: options.maxWriteSize ?? 256,
    onWrite: async (data, t) => {
      const cmd = data[0]
      switch (cmd) {
        case PYBRICKS_COMMAND.START_USER_PROGRAM: {
          const delayMs = justFlashed
            ? (lifecycleTiming.startMs ?? 0)
            : (lifecycleTiming.checkMs ?? 0)
          justFlashed = false
          await sleep(delayMs)
          if (!t.connected) {
            return
          }
          startProgram(t)
          break
        }
        case PYBRICKS_COMMAND.STOP_USER_PROGRAM: {
          await sleep(lifecycleTiming.stopMs ?? 0)
          if (!t.connected) {
            return
          }
          stopLoop()
          t.emitNotification(wrapStatusReport(0))
          break
        }
        case PYBRICKS_COMMAND.WRITE_USER_PROGRAM_META: {
          await sleep(lifecycleTiming.metaWriteMs ?? 0)
          if (!t.connected) {
            return
          }
          if (data.length >= 5) {
            const view = new DataView(
              data.buffer,
              data.byteOffset,
              data.byteLength
            )
            const size = view.getUint32(1, true)
            if (size === 0) {
              uploadedSize = 0
            } else if (uploadedSize >= size) {
              hasFlashed = true
              justFlashed = true
              t.emitNotification(
                wrapStdout(`[sim] Flashed ${size} bytes to slot 0\n`)
              )
            }
          }
          break
        }
        case PYBRICKS_COMMAND.WRITE_USER_RAM: {
          await sleep(lifecycleTiming.uploadChunkMs ?? 0)
          if (!t.connected) {
            return
          }
          if (data.length > 5) {
            uploadedSize += data.length - 5
          }
          break
        }
        case PYBRICKS_COMMAND.WRITE_STDIN: {
          if (!running) {
            return
          }
          const frames = parser.push(data.subarray(1))
          for (const frame of frames) {
            lastRxAt = Date.now()
            watchdogTripped = false
            const view = new DataView(
              frame.payload.buffer,
              frame.payload.byteOffset,
              frame.payload.byteLength
            )
            switch (frame.opcode) {
              case HOST_OPCODE.PING:
                break
              case HOST_OPCODE.SHUTDOWN:
                emitAck(t, frame.seq, ACK_STATUS.ACK)
                t.emitNotification(wrapStdout("[sim] Hub shutting down\n"))
                stopLoop()
                setTimeout(() => t.simulateDisconnect(), 30)
                break
              case HOST_OPCODE.LIGHT_ON:
                emitAck(t, frame.seq, ACK_STATUS.ACK)
                break
              case HOST_OPCODE.LIGHT_OFF:
                emitAck(t, frame.seq, ACK_STATUS.ACK)
                break
              case HOST_OPCODE.MOTOR_RUN: {
                const portIdx = view.getUint8(0)
                const speed = view.getInt16(1, true)
                const m = motors[portIdx]
                if (!m) {
                  emitAck(t, frame.seq, ACK_STATUS.ERR, 2)
                  break
                }
                preemptMotor(t, portIdx)
                m.targetSpeed = speed
                emitAck(t, frame.seq, ACK_STATUS.ACK)
                break
              }
              case HOST_OPCODE.MOTOR_DC: {
                const portIdx = view.getUint8(0)
                const duty = view.getInt8(1)
                const m = motors[portIdx]
                if (!m) {
                  emitAck(t, frame.seq, ACK_STATUS.ERR, 2)
                  break
                }
                preemptMotor(t, portIdx)
                m.targetSpeed = duty * 8
                emitAck(t, frame.seq, ACK_STATUS.ACK)
                break
              }
              case HOST_OPCODE.MOTOR_STOP: {
                const portIdx = view.getUint8(0)
                const m = motors[portIdx]
                if (!m) {
                  emitAck(t, frame.seq, ACK_STATUS.ERR, 2)
                  break
                }
                preemptMotor(t, portIdx)
                m.targetSpeed = 0
                m.speed = 0
                emitAck(t, frame.seq, ACK_STATUS.ACK)
                break
              }
              case HOST_OPCODE.MOTOR_RUN_ANGLE: {
                const portIdx = view.getUint8(0)
                const speed = view.getInt16(1, true)
                const angle = view.getInt32(3, true)
                const m = motors[portIdx]
                if (!m) {
                  emitAck(t, frame.seq, ACK_STATUS.ERR, 2)
                  break
                }
                preemptMotor(t, portIdx)
                m.activeSeq = frame.seq
                m.targetSpeed = Math.max(100, Math.abs(speed))
                m.remainingAngle = angle
                emitAck(t, frame.seq, ACK_STATUS.ACK)
                break
              }
              case HOST_OPCODE.MOTOR_RESET_ANGLE: {
                const portIdx = view.getUint8(0)
                const angle = view.getInt32(1, true)
                const m = motors[portIdx]
                if (!m) {
                  emitAck(t, frame.seq, ACK_STATUS.ERR, 2)
                  break
                }
                m.angle = angle
                emitAck(t, frame.seq, ACK_STATUS.ACK)
                break
              }
              case HOST_OPCODE.MOTOR_TRACK_TARGET: {
                const portIdx = view.getUint8(0)
                const targetAngle = view.getInt32(1, true)
                const m = motors[portIdx]
                if (!m) {
                  emitAck(t, frame.seq, ACK_STATUS.ERR, 2)
                  break
                }
                preemptMotor(t, portIdx)
                m.trackTargetAngle = targetAngle
                emitAck(t, frame.seq, ACK_STATUS.ACK)
                break
              }
              case HOST_OPCODE.MOTOR_RUN_TARGET: {
                const portIdx = view.getUint8(0)
                const speed = view.getInt16(1, true)
                const targetAngle = view.getInt32(3, true)
                const m = motors[portIdx]
                if (!m) {
                  emitAck(t, frame.seq, ACK_STATUS.ERR, 2)
                  break
                }
                preemptMotor(t, portIdx)
                m.activeSeq = frame.seq
                m.targetSpeed = Math.max(100, Math.abs(speed))
                m.remainingAngle = targetAngle - m.angle
                emitAck(t, frame.seq, ACK_STATUS.ACK)
                break
              }
              case HOST_OPCODE.MOTOR_RUN_UNTIL_STALLED: {
                const portIdx = view.getUint8(0)
                const speed = view.getInt16(1, true)
                const dutyLimit = view.getUint8(4)
                const m = motors[portIdx]
                if (!m) {
                  emitAck(t, frame.seq, ACK_STATUS.ERR, 2)
                  break
                }
                preemptMotor(t, portIdx)
                m.activeSeq = frame.seq
                m.stallMode = true
                m.stallDutyLimit =
                  dutyLimit > 0 && dutyLimit < 100 ? dutyLimit : null
                m.targetSpeed = Math.max(100, Math.abs(speed))
                // Simulate a physical end-stop at +/-90 degrees from zero
                const virtualStop = speed >= 0 ? 90 : -90
                m.remainingAngle = virtualStop - m.angle
                emitAck(t, frame.seq, ACK_STATUS.ACK)
                break
              }
              default:
                emitAck(t, frame.seq, ACK_STATUS.ERR, 3)
            }
          }
          break
        }
      }
    },
  })

  transport.onDisconnect(() => {
    stopLoop()
  })

  return transport
}
