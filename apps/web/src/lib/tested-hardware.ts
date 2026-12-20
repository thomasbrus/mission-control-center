import { m } from "../paraglide/messages"

export interface HardwareEntry {
  readonly name: string
  readonly tested: boolean
}

export const TESTED_FIRMWARE = "Pybricks v4.1 (beta)"

export function getTrackedHubs(): readonly HardwareEntry[] {
  return [
    { name: m.hub_type_move(), tested: false },
    { name: m.hub_type_city(), tested: false },
    { name: m.hub_type_technic(), tested: true },
    { name: m.hub_type_inventor(), tested: true },
    { name: m.hub_type_prime(), tested: true },
    { name: m.hub_type_essential(), tested: false },
    { name: m.hub_type_ev3(), tested: false },
  ]
}

export function getTrackedMotors(): readonly HardwareEntry[] {
  return [
    {
      name: m.onboarding_device_motors_without_rotation_sensors(),
      tested: false,
    },
    { name: m.onboarding_device_motors_with_rotation_sensors(), tested: true },
    { name: m.onboarding_device_pf_motor(), tested: false },
  ]
}

export function getTrackedSensors(): readonly HardwareEntry[] {
  return [
    { name: m.onboarding_device_tilt_sensor(), tested: false },
    { name: m.onboarding_device_infrared_sensor(), tested: false },
    { name: m.onboarding_device_color_distance_sensor(), tested: true },
    { name: m.onboarding_device_color_sensor(), tested: true },
    { name: m.onboarding_device_ultrasonic_sensor(), tested: true },
    { name: m.onboarding_device_force_sensor(), tested: true },
    { name: m.onboarding_device_color_light_matrix(), tested: false },
    { name: m.onboarding_device_light(), tested: false },
    { name: m.onboarding_device_remote(), tested: false },
  ]
}

export function getTrackedDevices(): readonly HardwareEntry[] {
  return [...getTrackedMotors(), ...getTrackedSensors()]
}

export function getTestedHubs(): readonly HardwareEntry[] {
  return getTrackedHubs().filter((hub) => hub.tested)
}

export function getTestedDevices(): readonly HardwareEntry[] {
  return getTrackedDevices().filter((device) => device.tested)
}

export function getTestedMotors(): readonly HardwareEntry[] {
  return getTrackedMotors().filter((motor) => motor.tested)
}

export function getTestedSensors(): readonly HardwareEntry[] {
  return getTrackedSensors().filter((sensor) => sensor.tested)
}
