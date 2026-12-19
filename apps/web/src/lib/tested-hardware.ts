import { m } from "../paraglide/messages"

export interface HardwareEntry {
  readonly name: string
  readonly tested: boolean
}

export const TESTED_FIRMWARE = "Pybricks v4.1 (beta)"

export function getTrackedHubs(): readonly HardwareEntry[] {
  return [
    { name: m.hub_type_prime(), tested: true },
    { name: m.hub_type_inventor(), tested: true },
    { name: m.hub_type_technic(), tested: true },
    { name: m.hub_type_city(), tested: false },
    { name: m.hub_type_move(), tested: false },
    { name: m.hub_type_essential(), tested: false },
  ]
}

export function getTrackedDevices(): readonly HardwareEntry[] {
  return [
    { name: m.onboarding_device_motors_with_rotation_sensors(), tested: true },
    { name: m.onboarding_device_force_sensor(), tested: true },
    { name: m.onboarding_device_color_distance_sensor(), tested: true },
    { name: m.onboarding_device_color_sensor(), tested: false },
    { name: m.onboarding_device_ultrasonic_sensor(), tested: false },
  ]
}

export function getTestedHubs(): readonly HardwareEntry[] {
  return getTrackedHubs().filter((hub) => hub.tested)
}

export function getTestedDevices(): readonly HardwareEntry[] {
  return getTrackedDevices().filter((device) => device.tested)
}
