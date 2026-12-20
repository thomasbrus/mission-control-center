import { useMemo, useState } from "react"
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
import { Text } from "@workspace/ui/components/text"
import { PowerIcon } from "lucide-react"

import { m } from "../paraglide/messages"
import { HubButtonSchematic } from "./lego-schematics"

interface StatusLightProps {
  hub: Hub
  light: HubLightSnapshot
  disabled?: boolean
}

function getPresetSwatches() {
  return [
    { label: m.status_light_preset_cyan(), hex: "#00c8ff" },
    { label: m.status_light_preset_emerald(), hex: "#22c55e" },
    { label: m.status_light_preset_amber(), hex: "#f59e0b" },
    { label: m.status_light_preset_red(), hex: "#ef4444" },
    { label: m.status_light_preset_magenta(), hex: "#d946ef" },
    { label: m.status_light_preset_white(), hex: "#ffffff" },
  ] as const
}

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
  const offset = vn - c
  return [
    Math.round((r + offset) * 255),
    Math.round((g + offset) * 255),
    Math.round((b + offset) * 255),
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

export function StatusLight({
  hub,
  light,
  disabled = false,
}: StatusLightProps) {
  const [hexValue, setHexValue] = useState(() => {
    const [r, g, b] = hsvToRgb(light.h, light.s, light.v)
    return rgbToHex(r, g, b)
  })
  const [isLit, setIsLit] = useState(light.on)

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
      <div className="instrument-screen relative flex flex-col items-center justify-center gap-2 overflow-hidden rounded-md p-3">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
          style={{
            opacity: glowIntensity * 0.22,
            background: `radial-gradient(circle at 50% 42%, ${rgbCss} 0%, transparent 64%)`,
          }}
        />

        <Tooltip>
          <TooltipTrigger
            render={
              <Toggle
                pressed={isLit}
                disabled={disabled}
                onPressedChange={handlePowerToggle}
                className="relative z-10 flex size-26 flex-col items-center justify-center rounded-md border-none bg-transparent p-0 hover:bg-transparent data-pressed:bg-transparent"
              />
            }
            aria-label={m.status_light_toggle_aria()}
          >
            <HubButtonSchematic
              isLit={isLit}
              rgbCss={rgbCss}
              glowIntensity={glowIntensity}
              className="size-24 overflow-visible"
            />
          </TooltipTrigger>
          <TooltipContent>{m.status_light_toggle_tooltip()}</TooltipContent>
        </Tooltip>

        <div className="relative z-10 flex items-center gap-1.5 font-mono text-xs text-foreground tabular-nums">
          <PowerIcon className="size-3" />
          <span className="uppercase">
            {isLit ? `${parsed.h}° · ${parsed.v}%` : m.status_light_off()}
          </span>
        </div>
      </div>

      <ColorPicker
        aria-label={m.status_light_color_aria()}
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
          <ColorPickerSwatches aria-label={m.status_light_presets_aria()}>
            {getPresetSwatches().map((preset) => (
              <ColorPickerSwatchItem
                key={preset.hex}
                value={preset.hex}
                aria-label={preset.label}
              />
            ))}
          </ColorPickerSwatches>
          <Text variant="mono">
            H {parsed.h}° · S {parsed.s}% · V {parsed.v}%
          </Text>
        </div>
      </ColorPicker>
    </div>
  )
}
