import { useId } from "react"
import {
  HUB_TYPE,
  LEGO_DEVICE_TYPE_ID,
  type HubTypeCode,
} from "@workspace/client"

export interface HubButtonSchematicProps {
  isLit: boolean
  rgbCss: string
  glowIntensity: number
  className?: string
}

/**
 * Schematic of the LEGO hub status light: a circular matte center button
 * seated in a flush bezel with a glowing RGB ring around its perimeter.
 */
export function HubButtonSchematic({
  isLit,
  rgbCss,
  glowIntensity,
  className = "size-24 overflow-visible",
}: HubButtonSchematicProps) {
  const uid = useId().replace(/:/g, "")
  const glowGradId = `hub-glow-${uid}`
  const ringGradId = `hub-ring-${uid}`
  const capLitGradId = `hub-cap-lit-${uid}`
  const capOffGradId = `hub-cap-off-${uid}`

  return (
    <svg viewBox="0 0 112 112" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={glowGradId} cx="50%" cy="50%" r="50%">
          <stop offset="48%" stopColor={rgbCss} stopOpacity="0.62" />
          <stop offset="72%" stopColor={rgbCss} stopOpacity="0.24" />
          <stop offset="100%" stopColor={rgbCss} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={ringGradId} cx="50%" cy="50%" r="52%">
          <stop offset="78%" stopColor="#ffffff" stopOpacity="0.96" />
          <stop offset="92%" stopColor={rgbCss} stopOpacity="0.98" />
          <stop offset="100%" stopColor={rgbCss} stopOpacity="0.65" />
        </radialGradient>
        <radialGradient id={capLitGradId} cx="50%" cy="50%" r="54%">
          <stop offset="0%" stopColor={rgbCss} stopOpacity="0.22" />
          <stop offset="72%" stopColor={rgbCss} stopOpacity="0.34" />
          <stop offset="100%" stopColor={rgbCss} stopOpacity="0.52" />
        </radialGradient>
        <radialGradient id={capOffGradId} cx="38%" cy="34%" r="68%">
          <stop offset="0%" stopColor="var(--card)" stopOpacity="1" />
          <stop offset="100%" stopColor="var(--secondary)" stopOpacity="1" />
        </radialGradient>
      </defs>

      {/* Soft ambient bloom radiating from the glowing ring */}
      {isLit && (
        <circle
          cx="56"
          cy="56"
          r="52"
          fill={`url(#${glowGradId})`}
          opacity={Math.min(1, glowIntensity)}
        />
      )}

      {/* Flush outer bezel groove */}
      <circle
        cx="56"
        cy="56"
        r="35.5"
        fill="var(--background)"
        stroke="var(--foreground)"
        strokeOpacity="0.28"
        strokeWidth="1.4"
      />

      {/* Illuminated RGB ring around the circular button */}
      <circle
        cx="56"
        cy="56"
        r="31.5"
        fill="none"
        stroke={isLit ? `url(#${ringGradId})` : "var(--muted-foreground)"}
        strokeOpacity={isLit ? 1 : 0.22}
        strokeWidth={isLit ? "5.2" : "4"}
      />

      {/* Crisp bright white/colored rim highlight along the LED gap */}
      {isLit && (
        <circle
          cx="56"
          cy="56"
          r="30"
          fill="none"
          stroke="#ffffff"
          strokeOpacity={Math.min(0.92, 0.45 + glowIntensity * 0.47)}
          strokeWidth="1.5"
        />
      )}

      {/* Matte circular button cap */}
      <circle
        cx="56"
        cy="56"
        r="27.5"
        fill={`url(#${isLit ? capLitGradId : capOffGradId})`}
        stroke={isLit ? rgbCss : "var(--foreground)"}
        strokeOpacity={isLit ? 0.65 : 0.34}
        strokeWidth="1.3"
      />

      {/* Subtle top-left bevel sheen on the matte cap */}
      <path
        d="M 41 42 A 21 21 0 0 1 62 36"
        fill="none"
        stroke="#ffffff"
        strokeOpacity={isLit ? 0.52 : 0.2}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

export interface BatteryPackSchematicProps {
  percentage: number
  hubType?: HubTypeCode
  className?: string
}

/**
 * Orthographic schematic of a LEGO hub battery pack:
 * - Rechargeable Li-ion pack (45610) for SPIKE Prime / Robot Inventor / Essential
 * - 6-cell AA/AAA battery tray for Technic / City / Move hubs
 * with smooth proportional charge fill and polarity/latch details.
 */
export function BatteryPackSchematic({
  percentage,
  hubType = HUB_TYPE.TECHNIC_HUB,
  className = "h-14 w-full",
}: BatteryPackSchematicProps) {
  const uid = useId().replace(/:/g, "")
  const fillGradId = `bat-fill-${uid}`
  const pct = Math.max(0, Math.min(100, percentage))

  const isLiIon =
    hubType === HUB_TYPE.PRIME_HUB ||
    hubType === HUB_TYPE.INVENTOR_HUB ||
    hubType === HUB_TYPE.ESSENTIAL_HUB

  const tone =
    pct <= 20
      ? { top: "#f87171", bottom: "#dc2626", stroke: "#ef4444" }
      : pct <= 45
        ? { top: "#fbbf24", bottom: "#d97706", stroke: "#f59e0b" }
        : { top: "#34d399", bottom: "#059669", stroke: "#10b981" }

  const cellCount = 6
  const exactCells = (pct / 100) * cellCount

  return (
    <svg
      viewBox="0 0 196 64"
      className={className}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={fillGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={tone.top} stopOpacity="0.96" />
          <stop offset="100%" stopColor={tone.bottom} stopOpacity="0.92" />
        </linearGradient>
      </defs>

      {/* Top & bottom LEGO snap-latch tabs */}
      <rect
        x="26"
        y="4"
        width="18"
        height="4"
        rx="1.2"
        fill="var(--secondary)"
        stroke="var(--foreground)"
        strokeOpacity="0.34"
        strokeWidth="1.1"
      />
      <rect
        x="140"
        y="4"
        width="18"
        height="4"
        rx="1.2"
        fill="var(--secondary)"
        stroke="var(--foreground)"
        strokeOpacity="0.34"
        strokeWidth="1.1"
      />
      <rect
        x="26"
        y="56"
        width="18"
        height="4"
        rx="1.2"
        fill="var(--secondary)"
        stroke="var(--foreground)"
        strokeOpacity="0.34"
        strokeWidth="1.1"
      />
      <rect
        x="140"
        y="56"
        width="18"
        height="4"
        rx="1.2"
        fill="var(--secondary)"
        stroke="var(--foreground)"
        strokeOpacity="0.34"
        strokeWidth="1.1"
      />

      {/* Positive terminal contact block on the right */}
      <path
        d="M180 21 H188 A4 4 0 0 1 192 25 V39 A4 4 0 0 1 188 43 H180 Z"
        fill="var(--secondary)"
        stroke="var(--foreground)"
        strokeOpacity="0.42"
        strokeWidth="1.4"
      />
      <line
        x1="185"
        y1="26"
        x2="185"
        y2="38"
        stroke="var(--foreground)"
        strokeOpacity="0.3"
        strokeWidth="1.4"
        strokeLinecap="round"
      />

      {/* Outer LEGO battery pack chassis */}
      <rect
        x="6"
        y="8"
        width="174"
        height="48"
        rx="7"
        fill="var(--card)"
        stroke="var(--foreground)"
        strokeOpacity="0.45"
        strokeWidth="1.6"
      />

      {/* Recessed inner energy bay */}
      <rect
        x="13"
        y="14"
        width="160"
        height="36"
        rx="4"
        fill="var(--background)"
        stroke="var(--border)"
        strokeWidth="1.1"
      />

      {isLiIon ? (
        <g>
          {/* Continuous rechargeable Li-ion energy bar */}
          {pct > 0 && (
            <rect
              x="16"
              y="17"
              width={Math.max(4, (pct / 100) * 154)}
              height="30"
              rx="2.5"
              fill={`url(#${fillGradId})`}
            />
          )}
          {/* Subtle top specular strip */}
          {pct > 0 && (
            <rect
              x="16"
              y="17"
              width={Math.max(4, (pct / 100) * 154)}
              height="6"
              rx="2"
              fill="#ffffff"
              opacity="0.22"
            />
          )}
          {/* Technical 25% / 50% / 75% calibration ticks */}
          {[54.5, 93, 131.5].map((tx) => (
            <g key={tx}>
              <line
                x1={tx}
                y1="14"
                x2={tx}
                y2="20"
                stroke="var(--foreground)"
                strokeOpacity="0.32"
                strokeWidth="1.1"
              />
              <line
                x1={tx}
                y1="44"
                x2={tx}
                y2="50"
                stroke="var(--foreground)"
                strokeOpacity="0.32"
                strokeWidth="1.1"
              />
            </g>
          ))}
        </g>
      ) : (
        <g>
          {/* 6 individual cylindrical AA/AAA cell slots with proportional edge fill */}
          {Array.from({ length: cellCount }, (_, idx) => {
            const cellX = 17 + idx * 25.5
            const cellW = 22
            const cellFill = Math.max(0, Math.min(1, exactCells - idx))
            const fillW = cellFill * cellW

            return (
              <g key={idx}>
                {/* Unfilled cell well */}
                <rect
                  x={cellX}
                  y="17.5"
                  width={cellW}
                  height="29"
                  rx="2.5"
                  fill="var(--secondary)"
                  fillOpacity="0.65"
                  stroke="var(--border)"
                  strokeWidth="0.9"
                />
                {/* Proportional charge fill */}
                {cellFill > 0 && (
                  <>
                    <rect
                      x={cellX}
                      y="17.5"
                      width={Math.max(2.5, fillW)}
                      height="29"
                      rx="2.2"
                      fill={`url(#${fillGradId})`}
                    />
                    <rect
                      x={cellX}
                      y="17.5"
                      width={Math.max(2.5, fillW)}
                      height="5.5"
                      rx="1.8"
                      fill="#ffffff"
                      opacity="0.22"
                    />
                  </>
                )}
                {/* Subtle cell cap notch at top */}
                <rect
                  x={cellX + 7}
                  y="15.5"
                  width="8"
                  height="2"
                  rx="0.8"
                  fill="var(--foreground)"
                  fillOpacity="0.22"
                />
              </g>
            )
          })}
        </g>
      )}
    </svg>
  )
}

export interface MotorSchematicProps {
  angleDeg: number
  stalled?: boolean
  deviceId?: number
  className?: string
}

/**
 * Orthographic front schematic of a LEGO Powered Up / Technic motor showing
 * its housing, Technic pin holes, zero-point alignment mark, and rotating
 * output hub with cross-axle socket.
 */
export function MotorSchematic({
  angleDeg,
  stalled = false,
  deviceId,
  className = "size-24",
}: MotorSchematicProps) {
  const normalizedAngle = ((angleDeg % 360) + 360) % 360
  const isLinearTechnic =
    deviceId === LEGO_DEVICE_TYPE_ID.TECHNIC_L_MOTOR ||
    deviceId === LEGO_DEVICE_TYPE_ID.TECHNIC_XL_MOTOR
  const isSmallAngular = deviceId === LEGO_DEVICE_TYPE_ID.SPIKE_S_MOTOR
  const isLargeAngular =
    deviceId === LEGO_DEVICE_TYPE_ID.SPIKE_L_MOTOR ||
    deviceId === LEGO_DEVICE_TYPE_ID.TECHNIC_L_ANGULAR_MOTOR
  const isBoostOrBrick =
    deviceId === LEGO_DEVICE_TYPE_ID.INTERACTIVE_MOTOR ||
    deviceId === LEGO_DEVICE_TYPE_ID.MOVE_HUB_MOTOR ||
    deviceId === LEGO_DEVICE_TYPE_ID.LPF2_MMOTOR ||
    deviceId === LEGO_DEVICE_TYPE_ID.LPF2_TRAIN

  const accentStroke = stalled ? "var(--destructive)" : "var(--primary)"
  const rotorRadius = isSmallAngular ? 24 : 28

  return (
    <svg viewBox="0 0 112 112" className={className} aria-hidden="true">
      {/* Motor housing silhouette */}
      {isLinearTechnic ? (
        <g>
          {/* Technic L / XL inline motor front flange */}
          <rect
            x="16"
            y="16"
            width="80"
            height="80"
            rx="12"
            fill="var(--card)"
            stroke={stalled ? "var(--destructive)" : "var(--foreground)"}
            strokeOpacity={stalled ? 0.9 : 0.42}
            strokeWidth="1.6"
          />
          {/* 4 corner Technic pin holes */}
          {[
            [27, 27],
            [85, 27],
            [27, 85],
            [85, 85],
          ].map(([cx, cy]) => (
            <g key={`${cx}-${cy}`}>
              <circle
                cx={cx}
                cy={cy}
                r="5.2"
                fill="var(--background)"
                stroke="var(--foreground)"
                strokeOpacity="0.38"
                strokeWidth="1.2"
              />
              <circle
                cx={cx}
                cy={cy}
                r="2.8"
                fill="none"
                stroke="var(--border)"
                strokeWidth="0.9"
              />
            </g>
          ))}
        </g>
      ) : isBoostOrBrick ? (
        <g>
          {/* BOOST Interactive / Medium brick motor */}
          <rect
            x="14"
            y="20"
            width="84"
            height="72"
            rx="8"
            fill="var(--card)"
            stroke={stalled ? "var(--destructive)" : "var(--foreground)"}
            strokeOpacity={stalled ? 0.9 : 0.42}
            strokeWidth="1.6"
          />
          {/* Top studs */}
          {[28, 44, 68, 84].map((sx) => (
            <rect
              key={sx}
              x={sx - 4}
              y="15"
              width="8"
              height="5"
              rx="1.5"
              fill="var(--secondary)"
              stroke="var(--foreground)"
              strokeOpacity="0.32"
              strokeWidth="1.1"
            />
          ))}
        </g>
      ) : (
        <g>
          {/* Angular motor (SPIKE Small/Medium/Large, Technic Medium/Large Angular) */}
          <rect
            x={isLargeAngular ? 12 : 16}
            y={isSmallAngular ? 18 : 14}
            width={isLargeAngular ? 88 : 80}
            height={isSmallAngular ? 76 : 84}
            rx="14"
            fill="var(--card)"
            stroke={stalled ? "var(--destructive)" : "var(--foreground)"}
            strokeOpacity={stalled ? 0.9 : 0.42}
            strokeWidth="1.6"
          />
          {/* Corner Technic pin holes */}
          {[
            [25, 25],
            [87, 25],
            [25, 87],
            [87, 87],
          ].map(([cx, cy]) => (
            <circle
              key={`${cx}-${cy}`}
              cx={cx}
              cy={cy}
              r="4.4"
              fill="var(--background)"
              stroke="var(--foreground)"
              strokeOpacity="0.34"
              strokeWidth="1.1"
            />
          ))}
        </g>
      )}

      {/* Outer rotor bezel ring */}
      <circle
        cx="56"
        cy="56"
        r={rotorRadius + 5.5}
        fill="var(--background)"
        stroke={stalled ? "var(--destructive)" : "var(--border)"}
        strokeWidth="1.5"
      />

      {/* Degree graduation ticks around bezel (every 30°) */}
      {Array.from({ length: 12 }, (_, idx) => {
        const deg = idx * 30
        const major = idx % 3 === 0
        return (
          <line
            key={deg}
            x1="56"
            y1={56 - (rotorRadius + 4.8)}
            x2="56"
            y2={56 - (rotorRadius + (major ? 1.2 : 2.6))}
            stroke="var(--foreground)"
            strokeOpacity={major ? 0.5 : 0.22}
            strokeWidth={major ? "1.4" : "1"}
            transform={`rotate(${deg} 56 56)`}
          />
        )
      })}

      {/* Fixed housing zero-point alignment tick at 12 o'clock (real LEGO motor cue) */}
      <rect
        x="54.2"
        y={56 - rotorRadius - 10}
        width="3.6"
        height="5.5"
        rx="1.2"
        fill={accentStroke}
      />

      {/* Rotating output rotor disc */}
      <g transform={`rotate(${normalizedAngle} 56 56)`}>
        <circle
          cx="56"
          cy="56"
          r={rotorRadius}
          fill="var(--secondary)"
          stroke="var(--foreground)"
          strokeOpacity="0.45"
          strokeWidth="1.4"
        />

        {/* 4 Technic pin holes on angular motor rotor face */}
        {!isSmallAngular &&
          !isBoostOrBrick &&
          [0, 90, 180, 270].map((deg) => (
            <circle
              key={deg}
              cx="56"
              cy={56 - (rotorRadius - 9.5)}
              r="3.8"
              fill="var(--background)"
              stroke="var(--foreground)"
              strokeOpacity="0.36"
              strokeWidth="1"
              transform={`rotate(${deg} 56 56)`}
            />
          ))}

        {/* Rotor zero-point alignment mark (aligns with housing tick at 0°) */}
        <line
          x1="56"
          y1={56 - rotorRadius + 1.5}
          x2="56"
          y2={56 - rotorRadius + 6.5}
          stroke={accentStroke}
          strokeWidth="2.8"
          strokeLinecap="round"
        />

        {/* Authentic LEGO Technic cross-axle (+) socket */}
        <path
          d="M52.5 45.5 H59.5 V52.5 H66.5 V59.5 H59.5 V66.5 H52.5 V59.5 H45.5 V52.5 H52.5 Z"
          fill="var(--background)"
          stroke="var(--foreground)"
          strokeOpacity="0.55"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  )
}

export interface ForceSensorSchematicProps {
  forceN: number
  distanceMm: number
  touched: boolean
  pressed: boolean
  className?: string
}

/**
 * Side-orthographic schematic of the LEGO Technic / SPIKE Force Sensor (37312)
 * with its stepped Technic housing, side pin holes, guide collar, and black
 * Technic cross-axle (+) plunger that depresses linearly over 8 mm of travel.
 */
export function ForceSensorSchematic({
  forceN,
  touched,
  pressed,
  className = "h-28 w-26",
}: ForceSensorSchematicProps) {
  const ratio = Math.max(0, Math.min(1, forceN / 10))
  const travelPx = ratio * 18
  const plungerTopY = 10 + travelPx
  const statusColor = pressed
    ? "#f43f5e"
    : touched
      ? "#f59e0b"
      : "var(--muted-foreground)"

  return (
    <svg viewBox="0 0 112 112" className={className} aria-hidden="true">
      {/* Travel scale ticks (0, 4, 8 mm) on left */}
      <g opacity="0.7">
        <line
          x1="14"
          y1="14"
          x2="20"
          y2="14"
          stroke="var(--foreground)"
          strokeOpacity="0.4"
          strokeWidth="1.1"
        />
        <line
          x1="16"
          y1="23"
          x2="20"
          y2="23"
          stroke="var(--foreground)"
          strokeOpacity="0.28"
          strokeWidth="1"
        />
        <line
          x1="14"
          y1="32"
          x2="20"
          y2="32"
          stroke="var(--foreground)"
          strokeOpacity="0.4"
          strokeWidth="1.1"
        />
        <line
          x1="17"
          y1="14"
          x2="17"
          y2="32"
          stroke="var(--foreground)"
          strokeOpacity="0.2"
          strokeWidth="1"
          strokeDasharray="2 2"
        />
      </g>

      {/* Live travel displacement indicator bar */}
      {ratio > 0 && (
        <line
          x1="17"
          y1="14"
          x2="17"
          y2={14 + travelPx}
          stroke={statusColor}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      )}

      {/* Moving black Technic cross-axle plunger assembly */}
      <g>
        {/* Plunger shaft entering the guide collar */}
        <rect
          x="45"
          y={plungerTopY + 12}
          width="22"
          height={Math.max(4, 38 - (plungerTopY + 12))}
          fill="#27272a"
          stroke="var(--foreground)"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
        {/* Flanged black plunger cap with cross-axle tip profile */}
        <rect
          x="38"
          y={plungerTopY}
          width="36"
          height="13"
          rx="2.5"
          fill="#18181b"
          stroke={pressed ? "#fb7185" : touched ? "#fbbf24" : "#52525b"}
          strokeWidth="1.5"
        />
        {/* Cross-axle (+) relief lines on the cap */}
        <line
          x1="56"
          y1={plungerTopY + 2}
          x2="56"
          y2={plungerTopY + 11}
          stroke="#71717a"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <line
          x1="44"
          y1={plungerTopY + 6.5}
          x2="68"
          y2={plungerTopY + 6.5}
          stroke="#52525b"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </g>

      {/* Dark-gray stepped collar bezel */}
      <rect
        x="34"
        y="36"
        width="44"
        height="10"
        rx="2"
        fill="var(--secondary)"
        stroke="var(--foreground)"
        strokeOpacity="0.42"
        strokeWidth="1.4"
      />

      {/* Main white/card LEGO Force Sensor housing body */}
      <rect
        x="24"
        y="46"
        width="64"
        height="50"
        rx="6"
        fill="var(--card)"
        stroke="var(--foreground)"
        strokeOpacity="0.45"
        strokeWidth="1.6"
      />

      {/* Lower dark housing seam (two-tone LEGO sensor body) */}
      <path
        d="M24 78 H88 V90 A6 6 0 0 1 82 96 H30 A6 6 0 0 1 24 90 Z"
        fill="var(--secondary)"
        stroke="var(--foreground)"
        strokeOpacity="0.32"
        strokeWidth="1.1"
      />

      {/* Two Technic mounting pin holes on sensor body */}
      {[38, 74].map((cx) => (
        <g key={cx}>
          <circle
            cx={cx}
            cy="63"
            r="6.2"
            fill="var(--background)"
            stroke="var(--foreground)"
            strokeOpacity="0.4"
            strokeWidth="1.3"
          />
          <circle
            cx={cx}
            cy="63"
            r="3.2"
            fill="none"
            stroke="var(--border)"
            strokeWidth="0.9"
          />
        </g>
      ))}

      {/* Internal force bar indicator along the lower body */}
      <rect
        x="36"
        y="84"
        width="40"
        height="5"
        rx="2.5"
        fill="var(--background)"
        stroke="var(--border)"
        strokeWidth="0.9"
      />
      {ratio > 0 && (
        <rect
          x="36"
          y="84"
          width={Math.max(4, ratio * 40)}
          height="5"
          rx="2.5"
          fill={statusColor}
        />
      )}

      {/* Bottom Powered Up cable strain relief */}
      <path
        d="M50 96 H62 V103 A2 2 0 0 1 60 105 H52 A2 2 0 0 1 50 103 Z"
        fill="var(--secondary)"
        stroke="var(--foreground)"
        strokeOpacity="0.35"
        strokeWidth="1.2"
      />
    </svg>
  )
}

export interface ColorSensorSchematicProps {
  liveRgb: string
  hasColor: boolean
  disabled?: boolean
  className?: string
}

/**
 * Front orthographic schematic of the LEGO Technic / SPIKE Color Sensor (37308)
 * with its 3x2 Technic frame, side mounting holes, dark optical window,
 * 3-segment white LED illumination ring, and central photodiode lens.
 */
export function ColorSensorSchematic({
  liveRgb,
  hasColor,
  disabled = false,
  className = "size-24",
}: ColorSensorSchematicProps) {
  const uid = useId().replace(/:/g, "")
  const lensGradId = `color-lens-${uid}`

  return (
    <svg viewBox="0 0 112 112" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={lensGradId} cx="38%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.85" />
          <stop
            offset="36%"
            stopColor={hasColor && !disabled ? liveRgb : "#3f3f46"}
            stopOpacity="0.95"
          />
          <stop offset="100%" stopColor="#090d16" stopOpacity="0.96" />
        </radialGradient>
      </defs>

      {/* Outer LEGO Technic Color Sensor housing (chamfered 37308 silhouette) */}
      <rect
        x="12"
        y="16"
        width="88"
        height="80"
        rx="12"
        fill="var(--card)"
        stroke="var(--foreground)"
        strokeOpacity="0.45"
        strokeWidth="1.6"
      />

      {/* Side Technic mounting ribs / notches */}
      <line
        x1="12"
        y1="40"
        x2="18"
        y2="40"
        stroke="var(--foreground)"
        strokeOpacity="0.32"
        strokeWidth="1.3"
      />
      <line
        x1="12"
        y1="72"
        x2="18"
        y2="72"
        stroke="var(--foreground)"
        strokeOpacity="0.32"
        strokeWidth="1.3"
      />
      <line
        x1="94"
        y1="40"
        x2="100"
        y2="40"
        stroke="var(--foreground)"
        strokeOpacity="0.32"
        strokeWidth="1.3"
      />
      <line
        x1="94"
        y1="72"
        x2="100"
        y2="72"
        stroke="var(--foreground)"
        strokeOpacity="0.32"
        strokeWidth="1.3"
      />

      {/* Recessed dark front optical faceplate */}
      <rect
        x="20"
        y="24"
        width="72"
        height="64"
        rx="9"
        fill="#0b101b"
        stroke="var(--foreground)"
        strokeOpacity="0.32"
        strokeWidth="1.3"
      />

      {/* Circular optical aperture ring */}
      <circle
        cx="56"
        cy="56"
        r="26"
        fill="#070a12"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="1.2"
      />

      {/* Authentic 3-segment white LED illumination ring */}
      <circle
        cx="56"
        cy="56"
        r="21.5"
        fill="none"
        stroke="#f8fafc"
        strokeWidth="3.2"
        strokeDasharray="28 17"
        strokeLinecap="round"
        opacity={disabled ? 0.14 : 0.9}
        transform="rotate(-30 56 56)"
      />

      {/* Central optical glass lens reflecting live color */}
      <circle
        cx="56"
        cy="56"
        r="15"
        fill={`url(#${lensGradId})`}
        stroke={hasColor && !disabled ? liveRgb : "rgba(255,255,255,0.28)"}
        strokeOpacity={hasColor && !disabled ? 0.85 : 0.4}
        strokeWidth="1.3"
      />

      {/* Glass specular highlight */}
      <ellipse
        cx="50"
        cy="50"
        rx="4.2"
        ry="2.4"
        transform="rotate(-32 50 50)"
        fill="#ffffff"
        opacity="0.58"
      />
    </svg>
  )
}

export interface ColorDistanceSensorSchematicProps {
  liveRgb: string
  hasColor: boolean
  distancePct: number
  disabled?: boolean
  className?: string
}

/**
 * Orthographic schematic of the LEGO BOOST Color and Distance Sensor (88007)
 * showing its 2x4 brick silhouette with top studs, dual-aperture front visor
 * (clear RGB dome + IR emitter/receiver), and live proximity beam.
 */
export function ColorDistanceSensorSchematic({
  liveRgb,
  hasColor,
  distancePct,
  disabled = false,
  className = "h-28 w-26",
}: ColorDistanceSensorSchematicProps) {
  const uid = useId().replace(/:/g, "")
  const lensGradId = `cd-dome-${uid}`
  const targetY = 50 - (Math.max(0, Math.min(100, distancePct)) / 100) * 36

  return (
    <svg viewBox="0 0 112 112" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={lensGradId} cx="38%" cy="32%" r="65%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.88" />
          <stop
            offset="40%"
            stopColor={hasColor && !disabled ? liveRgb : "#3f3f46"}
            stopOpacity="0.95"
          />
          <stop offset="100%" stopColor="#090d16" stopOpacity="0.95" />
        </radialGradient>
      </defs>

      {/* IR proximity beam cone */}
      <polygon
        points={`72,62 56,${targetY} 88,${targetY}`}
        fill="#10b981"
        opacity={disabled ? 0.04 : 0.16}
      />

      {/* Target object reflection bar */}
      {!disabled && distancePct < 100 && (
        <line
          x1="52"
          y1={targetY}
          x2="92"
          y2={targetY}
          stroke="#34d399"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      )}

      {/* Top LEGO brick studs (characteristic of BOOST 88007) */}
      {[28, 47, 65, 84].map((sx) => (
        <rect
          key={sx}
          x={sx - 5.5}
          y="58"
          width="11"
          height="5"
          rx="1.5"
          fill="var(--secondary)"
          stroke="var(--foreground)"
          strokeOpacity="0.34"
          strokeWidth="1.1"
        />
      ))}

      {/* BOOST 2x4 brick housing */}
      <rect
        x="14"
        y="63"
        width="84"
        height="40"
        rx="6"
        fill="var(--card)"
        stroke="var(--foreground)"
        strokeOpacity="0.45"
        strokeWidth="1.6"
      />

      {/* Recessed dark front optical visor */}
      <rect
        x="20"
        y="69"
        width="72"
        height="28"
        rx="5"
        fill="#0b101b"
        stroke="var(--foreground)"
        strokeOpacity="0.3"
        strokeWidth="1.1"
      />

      {/* Left aperture: domed RGB color lens */}
      <circle
        cx="40"
        cy="83"
        r="10.5"
        fill={`url(#${lensGradId})`}
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="1.2"
      />
      <ellipse
        cx="36.5"
        cy="79.5"
        rx="2.8"
        ry="1.8"
        transform="rotate(-30 36.5 79.5)"
        fill="#ffffff"
        opacity="0.58"
      />

      {/* Right aperture: IR emitter & receiver */}
      <circle
        cx="72"
        cy="83"
        r="10.5"
        fill="#070a12"
        stroke={disabled ? "rgba(148,163,184,0.3)" : "#10b981"}
        strokeWidth="1.6"
      />
      <circle
        cx="72"
        cy="83"
        r="4"
        fill={disabled ? "#3f3f46" : "#10b981"}
        opacity="0.9"
      />
    </svg>
  )
}

export interface UltrasonicSensorSchematicProps {
  distanceMm: number
  outOfRange: boolean
  disabled?: boolean
  className?: string
}

/**
 * Orthographic schematic of the LEGO Technic / SPIKE Ultrasonic Distance Sensor (37316)
 * featuring its iconic dual-transducer "owl eyes" mask, 4-segment illuminated
 * white/cyan LED eye rings, acoustic grille detail, and live sonar echo bar.
 */
export function UltrasonicSensorSchematic({
  distanceMm,
  outOfRange,
  disabled = false,
  className = "h-28 w-26",
}: UltrasonicSensorSchematicProps) {
  const targetY = outOfRange
    ? 12
    : 56 - Math.max(0, Math.min(1, distanceMm / 2000)) * 42
  const eyeLit = !disabled && !outOfRange

  return (
    <svg viewBox="0 0 112 112" className={className} aria-hidden="true">
      {/* Sonar range arcs */}
      <path
        d="M 28 54 A 30 30 0 0 1 84 54"
        fill="none"
        stroke="#06b6d4"
        strokeOpacity="0.22"
        strokeWidth="1.1"
        strokeDasharray="3 3"
      />
      <path
        d="M 18 40 A 42 42 0 0 1 94 40"
        fill="none"
        stroke="#06b6d4"
        strokeOpacity="0.16"
        strokeWidth="1.1"
        strokeDasharray="3 3"
      />
      <path
        d="M 10 25 A 54 54 0 0 1 102 25"
        fill="none"
        stroke="#06b6d4"
        strokeOpacity="0.11"
        strokeWidth="1.1"
        strokeDasharray="3 3"
      />

      {/* Target echo bar */}
      {eyeLit && (
        <g>
          <line
            x1="28"
            y1={targetY}
            x2="84"
            y2={targetY}
            stroke="#22d3ee"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <line
            x1="22"
            y1={targetY}
            x2="90"
            y2={targetY}
            stroke="#22d3ee"
            strokeWidth="6"
            strokeLinecap="round"
            opacity="0.2"
          />
        </g>
      )}

      {/* Iconic dual-eye figure-8 white/card outer housing (37316) */}
      <path
        d="M34 62 H78 A21 21 0 0 1 78 104 H34 A21 21 0 0 1 34 62 Z"
        fill="var(--card)"
        stroke="var(--foreground)"
        strokeOpacity="0.45"
        strokeWidth="1.6"
      />

      {/* Dark recessed dual-eye faceplate mask */}
      <path
        d="M35 67 H77 A16 16 0 0 1 77 99 H35 A16 16 0 0 1 35 67 Z"
        fill="#0b101b"
        stroke="var(--foreground)"
        strokeOpacity="0.28"
        strokeWidth="1.1"
      />

      {/* Left & right ultrasonic transducers + 2-segment LED eye rings each */}
      {[36, 76].map((cx) => (
        <g key={cx}>
          {/* Upper LED eye arc */}
          <path
            d={`M ${cx - 10.5} 78 A 12 12 0 0 1 ${cx + 10.5} 78`}
            fill="none"
            stroke={eyeLit ? "#e0f2fe" : "#475569"}
            strokeWidth="2.4"
            strokeLinecap="round"
            opacity={eyeLit ? 0.95 : 0.35}
          />
          {/* Lower LED eye arc */}
          <path
            d={`M ${cx - 10.5} 88 A 12 12 0 0 0 ${cx + 10.5} 88`}
            fill="none"
            stroke={eyeLit ? "#22d3ee" : "#475569"}
            strokeWidth="2.4"
            strokeLinecap="round"
            opacity={eyeLit ? 0.9 : 0.35}
          />
          {/* Acoustic transducer grille */}
          <circle
            cx={cx}
            cy="83"
            r="8.2"
            fill="#1e293b"
            stroke="rgba(148,163,184,0.38)"
            strokeWidth="1"
          />
          {/* Fine mesh cross lines */}
          <line
            x1={cx - 5.5}
            y1="83"
            x2={cx + 5.5}
            y2="83"
            stroke="rgba(203,213,225,0.28)"
            strokeWidth="0.9"
          />
          <line
            x1={cx}
            y1="77.5"
            x2={cx}
            y2="88.5"
            stroke="rgba(203,213,225,0.28)"
            strokeWidth="0.9"
          />
          <circle cx={cx} cy="83" r="3" fill="#0f172a" />
        </g>
      ))}
    </svg>
  )
}

export type DeviceSchematicKind =
  | "motor"
  | "force"
  | "color"
  | "ultrasonic"
  | "color-distance"
  | "empty"

/**
 * Compact 20x20 schematic icon for port bays and lists, matching the
 * orthographic language of the full hardware schematics.
 */
export function DeviceSchematicIcon({
  kind,
  className = "size-4 shrink-0",
}: {
  kind: DeviceSchematicKind
  className?: string
}) {
  if (kind === "motor") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <rect
          x="1"
          y="1"
          width="22"
          height="22"
          rx="4.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <circle
          cx="12"
          cy="12"
          r="6.2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <path
          d="M12 8.5 V15.5 M8.5 12 H15.5"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    )
  }

  if (kind === "force") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <rect
          x="6.5"
          y="1.5"
          width="11"
          height="5"
          rx="1.2"
          fill="currentColor"
        />
        <line
          x1="12"
          y1="6.5"
          x2="12"
          y2="10.5"
          stroke="currentColor"
          strokeWidth="2.4"
        />
        <rect
          x="1"
          y="10.5"
          width="22"
          height="12"
          rx="2.8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <circle cx="7.5" cy="16.5" r="1.6" fill="currentColor" />
        <circle cx="16.5" cy="16.5" r="1.6" fill="currentColor" />
      </svg>
    )
  }

  if (kind === "color") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <rect
          x="1"
          y="2.5"
          width="22"
          height="19"
          rx="3.8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <circle
          cx="12"
          cy="12"
          r="5.6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray="6 3"
        />
        <circle cx="12" cy="12" r="2.4" fill="currentColor" />
      </svg>
    )
  }

  if (kind === "ultrasonic") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <rect
          x="1"
          y="5.5"
          width="22"
          height="13"
          rx="6.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <circle
          cx="8"
          cy="12"
          r="3.2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <circle
          cx="16"
          cy="12"
          r="3.2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      </svg>
    )
  }

  if (kind === "color-distance") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <rect
          x="1"
          y="6.5"
          width="22"
          height="14"
          rx="2.8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <line
          x1="6"
          y1="4"
          x2="9.5"
          y2="4"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <line
          x1="14.5"
          y1="4"
          x2="18"
          y2="4"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="8" cy="13.5" r="2.6" fill="currentColor" />
        <circle
          cx="16"
          cy="13.5"
          r="2.6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect
        x="1"
        y="1"
        width="22"
        height="22"
        rx="4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeDasharray="3.5 3"
        opacity="0.5"
      />
    </svg>
  )
}
