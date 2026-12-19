import { PYBRICKS_COMMAND, PYBRICKS_EVENT } from "../ble/constants"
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
  type DeviceTypeCode,
} from "../protocol/constants"
import { MockTransport } from "../transport/mock"

export interface SimulatedHubOptions {
  name?: string
  /** If true, first StartUserProgram times out or mismatches hash to exercise auto-flash. */
  requireFlash?: boolean
  writeLatencyMs?: number
  maxWriteSize?: number
  watchdogTimeoutMs?: number
  devices?: DeviceTypeCode[]
}

interface SimMotor {
  angle: number
  speed: number
  targetSpeed: number
  load: number
  stalled: boolean
  activeSeq: number
  remainingAngle: number
}

const textEncoder = new TextEncoder()

function wrapAppData(packet: TelemetryPacket): Uint8Array {
  const payload = encodeTelemetryPacket(packet)
  const out = new Uint8Array(1 + payload.length)
  out[0] = PYBRICKS_EVENT.WRITE_APP_DATA
  out.set(payload, 1)
  return out
}

function wrapStdout(text: string): Uint8Array {
  const bytes = textEncoder.encode(text)
  const out = new Uint8Array(1 + bytes.length)
  out[0] = PYBRICKS_EVENT.WRITE_STDOUT
  out.set(bytes, 1)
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
    DEVICE_TYPE.MOTOR,
    DEVICE_TYPE.NONE,
    DEVICE_TYPE.NONE,
  ]
  const watchdogTimeoutMs = options.watchdogTimeoutMs ?? 500
  let hasFlashed = !(options.requireFlash ?? false)
  let uploadedSize = 0
  let running = false
  let lastRxAt = Date.now()
  let watchdogTripped = false
  let tickTimer: ReturnType<typeof setInterval> | null = null
  let simTimeSec = 0

  const parser = new FrameParser()
  const motors: Array<SimMotor | null> = devices.map((d) =>
    d === DEVICE_TYPE.MOTOR
      ? {
          angle: 0,
          speed: 0,
          targetSpeed: 0,
          load: 0,
          stalled: false,
          activeSeq: 0,
          remainingAngle: 0,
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
    if (m && m.activeSeq !== 0) {
      const prevSeq = m.activeSeq
      m.activeSeq = 0
      m.remainingAngle = 0
      emitAck(transport, prevSeq, ACK_STATUS.CANCELLED)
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
    tickTimer = setInterval(() => {
      if (!running || !transport.connected) {
        stopLoop()
        return
      }
      simTimeSec += dtSec

      if (!watchdogTripped && Date.now() - lastRxAt > watchdogTimeoutMs) {
        watchdogTripped = true
        motors.forEach((m, idx) => {
          if (m) {
            preemptMotor(transport, idx)
            m.targetSpeed = 0
            m.speed = 0
          }
        })
        transport.emitNotification(wrapStdout("[sim] Watchdog tripped — braking motors\n"))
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
          const step = Math.sign(m.remainingAngle) * Math.abs(m.targetSpeed) * dtSec
          if (Math.abs(step) >= Math.abs(m.remainingAngle)) {
            m.angle += m.remainingAngle
            m.remainingAngle = 0
            m.speed = 0
            m.targetSpeed = 0
            const doneSeq = m.activeSeq
            m.activeSeq = 0
            emitAck(transport, doneSeq, ACK_STATUS.DONE)
          } else {
            m.angle += step
            m.remainingAngle -= step
            m.speed = Math.sign(m.remainingAngle) * Math.abs(m.targetSpeed)
          }
        } else {
          m.speed += (m.targetSpeed - m.speed) * 0.45
          if (Math.abs(m.speed) < 1) {
            m.speed = 0
          }
          m.angle += m.speed * dtSec
        }

        m.load = Math.round(Math.abs(m.speed) * 0.12)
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
    }, 50)
  }

  const transport = new MockTransport({
    name: options.name ?? "Simulated Technic Hub",
    writeLatencyMs: options.writeLatencyMs ?? 4,
    maxWriteSize: options.maxWriteSize ?? 256,
    onWrite: (data, t) => {
      const cmd = data[0]
      switch (cmd) {
        case PYBRICKS_COMMAND.START_USER_PROGRAM: {
          startProgram(t)
          break
        }
        case PYBRICKS_COMMAND.STOP_USER_PROGRAM: {
          stopLoop()
          break
        }
        case PYBRICKS_COMMAND.WRITE_USER_PROGRAM_META: {
          if (data.length >= 5) {
            const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
            const size = view.getUint32(1, true)
            if (size === 0) {
              uploadedSize = 0
            } else if (uploadedSize >= size) {
              hasFlashed = true
              t.emitNotification(
                wrapStdout(`[sim] Flashed ${size} bytes to slot 0\n`)
              )
            }
          }
          break
        }
        case PYBRICKS_COMMAND.WRITE_USER_RAM: {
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
