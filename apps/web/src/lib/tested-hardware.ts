export interface HardwareEntry {
  readonly name: string
  readonly tested: boolean
}

export const TESTED_FIRMWARE = "Pybricks v4.1 (beta)"

export const TRACKED_HUBS: readonly HardwareEntry[] = [
  { name: "SPIKE Prime", tested: true },
  { name: "Robot Inventor", tested: true },
  { name: "Technic Hub", tested: true },
  { name: "City Hub", tested: false },
  { name: "Move Hub", tested: false },
  { name: "Essential Hub", tested: false },
] as const

export const TRACKED_DEVICES: readonly HardwareEntry[] = [
  { name: "Encoded Motors", tested: true },
  { name: "Force Sensor", tested: true },
  { name: "Color & Distance Sensor", tested: true },
  { name: "Color Sensor", tested: false },
  { name: "Ultrasonic Sensor", tested: false },
] as const

export const TESTED_HUBS = TRACKED_HUBS.filter((hub) => hub.tested)
export const TESTED_DEVICES = TRACKED_DEVICES.filter((device) => device.tested)
