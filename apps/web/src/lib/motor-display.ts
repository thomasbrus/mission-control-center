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
