export const MOTOR_SPEED_DEADBAND_DEG_S = 5

/**
 * Snaps small motor speed readings near zero (rotation sensor quantization /
 * gear backlash jitter at rest) to 0 for dashboard display while preserving
 * raw client telemetry.
 */
export function normalizeDisplaySpeed(
  speed: number,
  deadband = MOTOR_SPEED_DEADBAND_DEG_S
): number {
  return Math.abs(speed) <= deadband ? 0 : speed
}

export function formatDisplaySpeed(
  speed: number,
  deadband = MOTOR_SPEED_DEADBAND_DEG_S
): string {
  const displaySpeed = normalizeDisplaySpeed(speed, deadband)
  return `${displaySpeed > 0 ? `+${displaySpeed}` : displaySpeed}°/s`
}

export const FULL_TURN_DEG = 360
export const HALF_TURN_DEG = FULL_TURN_DEG / 2

/**
 * Wraps the accumulated rotation angle into -180° to 179°, the range Pybricks
 * uses for the absolute marker angle. Motors start at that marker angle, so
 * this is the physical shaft position until the angle is reset.
 */
export function toMotorPosition(rotationAngle: number): number {
  const shifted = (rotationAngle + HALF_TURN_DEG) % FULL_TURN_DEG
  return ((shifted + FULL_TURN_DEG) % FULL_TURN_DEG) - HALF_TURN_DEG
}
