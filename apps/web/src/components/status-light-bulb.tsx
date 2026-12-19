import { useId, useMemo, useState } from "react"
import type { Hub, HubLightSnapshot } from "@workspace/client"
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaThumb,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatches,
  ColorPickerSwatchItem,
} from "@workspace/ui/components/color-picker"
import { Toggle } from "@workspace/ui/components/toggle"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import { PowerIcon } from "lucide-react"

interface StatusLightBulbProps {
  hub: Hub
  light: HubLightSnapshot
  disabled?: boolean
}

const PRESET_SWATCHES = [
  { label: "Cyan", hex: "#00c8ff" },
  { label: "Emerald", hex: "#22c55e" },
  { label: "Amber", hex: "#f59e0b" },
  { label: "Red", hex: "#ef4444" },
  { label: "Magenta", hex: "#d946ef" },
  { label: "White", hex: "#ffffff" },
] as const

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const sn = Math.max(0, Math.min(100, s)) / 100
  const vn = Math.max(0, Math.min(100, v)) / 100
  const c = vn * sn
  const hh = (((h % 360) + 360) % 360) / 60
  const x = c * (1 - Math.abs((hh % 2) - 1))
  let r = 0
  let g = 0
  let b = 0
  if (hh < 1) [r, g, b] = [c, x, 0]
  else if (hh < 2) [r, g, b] = [x, c, 0]
  else if (hh < 3) [r, g, b] = [0, c, x]
  else if (hh < 4) [r, g, b] = [0, x, c]
  else if (hh < 5) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  const m = vn - c
  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ]
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`
}

function hexToHsv(hex: string): { h: number; s: number; v: number } | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) {
    return null
  }
  const int = Number.parseInt(match[1]!, 16)
  const r = ((int >> 16) & 255) / 255
  const g = ((int >> 8) & 255) / 255
  const b = (int & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6)
    else if (max === g) h = 60 * ((b - r) / d + 2)
    else h = 60 * ((r - g) / d + 4)
  }
  if (h < 0) h += 360
  const s = max === 0 ? 0 : (d / max) * 100
  const v = max * 100
  return {
    h: Math.round(h),
    s: Math.round(s),
    v: Math.round(v),
  }
}

export function StatusLightBulb({
  hub,
  light,
  disabled = false,
}: StatusLightBulbProps) {
  const uid = useId().replace(/:/g, "")
  const [hexValue, setHexValue] = useState(() => {
    const [r, g, b] = hsvToRgb(light.h, light.s, light.v)
    return rgbToHex(r, g, b)
  })
  const [isLit, setIsLit] = useState(light.on || light.v > 0)

  const parsed = useMemo(
    () => hexToHsv(hexValue) ?? { h: light.h, s: light.s, v: light.v },
    [hexValue, light.h, light.s, light.v]
  )

  const [r, g, b] = useMemo(
    () => hsvToRgb(parsed.h, parsed.s, parsed.v),
    [parsed.h, parsed.s, parsed.v]
  )
  const glowIntensity = isLit ? Math.max(0.15, parsed.v / 100) : 0
  const rgbCss = `rgb(${r} ${g} ${b})`

  const handleColorChange = (nextHex: string) => {
    setHexValue(nextHex)
    const hsv = hexToHsv(nextHex)
    if (!hsv) {
      return
    }
    if (hsv.v === 0) {
      setIsLit(false)
      hub.light.off()
    } else {
      setIsLit(true)
      hub.light.on(hsv)
    }
  }

  const handlePowerToggle = (pressed: boolean) => {
    setIsLit(pressed)
    if (pressed) {
      const hsv = parsed.v > 0 ? parsed : { h: parsed.h, s: parsed.s, v: 100 }
      hub.light.on(hsv, { delivery: "queued" })
    } else {
      hub.light.off({ delivery: "queued" })
    }
  }

  return (
    <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
      <div className="instrument-screen relative flex flex-col items-center justify-between gap-2 overflow-hidden rounded-md p-3">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
          style={{
            opacity: glowIntensity * 0.22,
            background: `radial-gradient(circle at 50% 42%, ${rgbCss} 0%, transparent 64%)`,
          }}
        />

        <span className="relative z-10 text-[10px] font-medium tracking-widest text-muted-foreground uppercase">
          Hub LED
        </span>

        <Tooltip>
          <TooltipTrigger
            render={
              <Toggle
                pressed={isLit}
                disabled={disabled}
                onPressedChange={handlePowerToggle}
                className="relative z-10 flex size-24 flex-col items-center justify-center rounded-full border-none bg-transparent p-0 hover:bg-transparent data-pressed:bg-transparent"
              />
            }
            aria-label="Toggle hub status light"
          >
            <svg
              viewBox="0 0 100 112"
              className="size-24 overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <radialGradient
                  id={`bulb-glass-lit-${uid}`}
                  cx="40%"
                  cy="35%"
                  r="65%"
                >
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
                  <stop offset="38%" stopColor={rgbCss} stopOpacity="0.92" />
                  <stop offset="100%" stopColor={rgbCss} stopOpacity="0.4" />
                </radialGradient>
                <radialGradient
                  id={`bulb-glass-off-${uid}`}
                  cx="38%"
                  cy="32%"
                  r="65%"
                >
                  <stop offset="0%" stopColor="#52525b" stopOpacity="0.55" />
                  <stop offset="65%" stopColor="#27272a" stopOpacity="0.8" />
                  <stop offset="100%" stopColor="#18181b" stopOpacity="0.95" />
                </radialGradient>
                <linearGradient
                  id={`bulb-base-${uid}`}
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="0%"
                >
                  <stop offset="0%" stopColor="#3f3f46" />
                  <stop offset="45%" stopColor="#a1a1aa" />
                  <stop offset="100%" stopColor="#27272a" />
                </linearGradient>
              </defs>

              {isLit && (
                <circle
                  cx="50"
                  cy="42"
                  r="40"
                  fill={rgbCss}
                  opacity={glowIntensity * 0.32}
                  style={{ filter: "blur(10px)" }}
                />
              )}

              <path
                d="M50 10 C30 10 18 24 18 42 C18 54 25 63 31 70 C33 73 34 76 35 80 L65 80 C66 76 67 73 69 70 C75 63 82 54 82 42 C82 24 70 10 50 10 Z"
                fill={`url(#bulb-glass-${isLit ? "lit" : "off"}-${uid})`}
                stroke={
                  isLit ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.16)"
                }
                strokeWidth="1.5"
              />

              <path
                d="M42 78 L42 56 L46 49 L50 55 L54 49 L58 56 L58 78"
                fill="none"
                stroke={isLit ? "#ffffff" : "#52525b"}
                strokeWidth={isLit ? "2.2" : "1.5"}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={isLit ? 0.95 : 0.6}
              />

              <ellipse
                cx="37"
                cy="28"
                rx="6"
                ry="11"
                transform="rotate(-24 37 28)"
                fill="white"
                opacity={isLit ? 0.48 : 0.14}
              />

              <rect
                x="35"
                y="80"
                width="30"
                height="6"
                rx="2"
                fill={`url(#bulb-base-${uid})`}
              />
              <rect
                x="36.5"
                y="87"
                width="27"
                height="5"
                rx="2"
                fill={`url(#bulb-base-${uid})`}
              />
              <rect
                x="38"
                y="93"
                width="24"
                height="5"
                rx="2"
                fill={`url(#bulb-base-${uid})`}
              />
              <path d="M42 98 L58 98 L54 104 L46 104 Z" fill="#27272a" />
            </svg>
          </TooltipTrigger>
          <TooltipContent>Toggle light</TooltipContent>
        </Tooltip>

        <div className="relative z-10 flex items-center gap-1.5 font-mono text-[11px] text-foreground tabular-nums">
          <PowerIcon className="size-3" />
          <span>{isLit ? `${parsed.h}° · ${parsed.v}%` : "OFF"}</span>
        </div>
      </div>

      <ColorPicker
        aria-label="Hub status light color"
        space="hsv"
        format="hex"
        value={hexValue}
        disabled={disabled}
        onValueChange={handleColorChange}
      >
        <ColorPickerArea>
          <ColorPickerAreaThumb />
        </ColorPickerArea>
        <ColorPickerSlider channel="hue">
          <ColorPickerSliderThumb />
        </ColorPickerSlider>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ColorPickerSwatches aria-label="Status light presets">
            {PRESET_SWATCHES.map((preset) => (
              <ColorPickerSwatchItem
                key={preset.hex}
                value={preset.hex}
                aria-label={preset.label}
              />
            ))}
          </ColorPickerSwatches>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            H {parsed.h}° · S {parsed.s}% · V {parsed.v}%
          </span>
        </div>
      </ColorPicker>
    </div>
  )
}
