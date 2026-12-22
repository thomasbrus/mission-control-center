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
  MOTOR_TRACK_TARGET: 0x35,
  MOTOR_RUN_TARGET: 0x36,
  MOTOR_RUN_UNTIL_STALLED: 0x37,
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
  PORT_STATE: 0x12,
  MOTOR_LIMITS: 0x20,
  MOTOR_STATE: 0x21,
  FORCE_SENSOR_STATE: 0x30,
  COLOR_SENSOR_STATE: 0x31,
  ULTRASONIC_SENSOR_STATE: 0x32,
  COLOR_DISTANCE_SENSOR_STATE: 0x33,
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
  FORCE_SENSOR: 3,
  COLOR_SENSOR: 4,
  ULTRASONIC_SENSOR: 5,
  COLOR_DISTANCE_SENSOR: 6,
  UNKNOWN: 255,
} as const

export type DeviceTypeCode = (typeof DEVICE_TYPE)[keyof typeof DEVICE_TYPE]

export const FORCE_SENSOR_FLAG = {
  TOUCHED: 1 << 0,
  PRESSED: 1 << 1,
} as const

export const ULTRASONIC_SENSOR_FLAG = {
  PRESENCE: 1 << 0,
} as const

export const SENSOR_COLOR = {
  NONE: 0,
  BLACK: 1,
  WHITE: 2,
  RED: 3,
  ORANGE: 4,
  YELLOW: 5,
  GREEN: 6,
  CYAN: 7,
  BLUE: 8,
  VIOLET: 9,
  MAGENTA: 10,
  GRAY: 11,
} as const

export type SensorColorCode = (typeof SENSOR_COLOR)[keyof typeof SENSOR_COLOR]

const SENSOR_COLOR_NAMES: Record<number, string> = {
  [SENSOR_COLOR.NONE]: "None",
  [SENSOR_COLOR.BLACK]: "Black",
  [SENSOR_COLOR.WHITE]: "White",
  [SENSOR_COLOR.RED]: "Red",
  [SENSOR_COLOR.ORANGE]: "Orange",
  [SENSOR_COLOR.YELLOW]: "Yellow",
  [SENSOR_COLOR.GREEN]: "Green",
  [SENSOR_COLOR.CYAN]: "Cyan",
  [SENSOR_COLOR.BLUE]: "Blue",
  [SENSOR_COLOR.VIOLET]: "Violet",
  [SENSOR_COLOR.MAGENTA]: "Magenta",
  [SENSOR_COLOR.GRAY]: "Gray",
}

export function getSensorColorName(code: number): string {
  return SENSOR_COLOR_NAMES[code] ?? "None"
}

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
