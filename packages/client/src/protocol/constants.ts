export const FRAME_SYNC = 0xaa
export const PROTOCOL_VERSION = 1

export const HOST_OPCODE = {
  PING: 0x01,
  SHUTDOWN: 0x10,
  LIGHT_ON: 0x20,
  LIGHT_OFF: 0x21,
  MOTOR_RUN: 0x30,
  MOTOR_DC: 0x31,
  MOTOR_STOP: 0x32,
  MOTOR_RUN_ANGLE: 0x33,
  MOTOR_RESET_ANGLE: 0x34,
} as const

export type HostOpcode = (typeof HOST_OPCODE)[keyof typeof HOST_OPCODE]

export const STOP_MODE = {
  coast: 0,
  brake: 1,
  hold: 2,
} as const

export type StopModeName = keyof typeof STOP_MODE
export type StopModeCode = (typeof STOP_MODE)[StopModeName]

export const TELEMETRY_PACKET = {
  HELLO: 0x01,
  ACK: 0x02,
  WATCHDOG_TRIPPED: 0x03,
  HUB_BATTERY: 0x10,
  HUB_IMU: 0x11,
  MOTOR_LIMITS: 0x20,
  MOTOR_STATE: 0x21,
} as const

export type TelemetryPacketId =
  (typeof TELEMETRY_PACKET)[keyof typeof TELEMETRY_PACKET]

export const ACK_STATUS = {
  ACK: 0,
  DONE: 1,
  ERR: 2,
  CANCELLED: 3,
} as const

export type AckStatusCode = (typeof ACK_STATUS)[keyof typeof ACK_STATUS]

export const HUB_TYPE = {
  UNKNOWN: 0,
  CITY_HUB: 1,
  TECHNIC_HUB: 2,
  MOVE_HUB: 3,
  PRIME_HUB: 4,
  INVENTOR_HUB: 5,
  ESSENTIAL_HUB: 6,
} as const

export type HubTypeCode = (typeof HUB_TYPE)[keyof typeof HUB_TYPE]

export const DEVICE_TYPE = {
  NONE: 0,
  MOTOR: 1,
  DCMOTOR: 2,
  UNKNOWN: 255,
} as const

export type DeviceTypeCode = (typeof DEVICE_TYPE)[keyof typeof DEVICE_TYPE]

export const MOTOR_STATE_FLAG = {
  STALLED: 1 << 0,
  BUSY: 1 << 1,
} as const

export const PORT_NAMES = ["A", "B", "C", "D", "E", "F"] as const
export type PortName = (typeof PORT_NAMES)[number]

export function portNameToIndex(port: PortName): number {
  const index = PORT_NAMES.indexOf(port)
  if (index === -1) {
    throw new Error(`Invalid port name: ${String(port)}`)
  }
  return index
}

export function portIndexToName(index: number): PortName {
  const name = PORT_NAMES[index]
  if (!name) {
    throw new Error(`Invalid port index: ${index}`)
  }
  return name
}
