import { m } from "../../paraglide/messages"
import type { GamepadInputSource } from "./types"

export type GamepadLayout = "xbox" | "playstation" | "nintendo"

export const DEFAULT_GAMEPAD_LAYOUT: GamepadLayout = "xbox"

interface GamepadButtonDescriptor {
  readonly label: () => string
  readonly shortLabel?: () => string
}

const STANDARD_AXIS_LABELS: Partial<Record<number, () => string>> = {
  0: m.gamepad_axis_left_x,
  1: m.gamepad_axis_left_y,
  2: m.gamepad_axis_right_x,
  3: m.gamepad_axis_right_y,
}

const SHARED_BUTTON_DESCRIPTORS: Partial<
  Record<number, GamepadButtonDescriptor>
> = {
  10: { label: m.gamepad_button_l3 },
  11: { label: m.gamepad_button_r3 },
  12: { label: m.gamepad_button_dpad_up },
  13: { label: m.gamepad_button_dpad_down },
  14: { label: m.gamepad_button_dpad_left },
  15: { label: m.gamepad_button_dpad_right },
}

const BUTTON_DESCRIPTORS_BY_LAYOUT: Record<
  GamepadLayout,
  Partial<Record<number, GamepadButtonDescriptor>>
> = {
  xbox: {
    ...SHARED_BUTTON_DESCRIPTORS,
    0: { label: m.gamepad_button_a },
    1: { label: m.gamepad_button_b },
    2: { label: m.gamepad_button_x },
    3: { label: m.gamepad_button_y },
    4: { label: m.gamepad_button_lb },
    5: { label: m.gamepad_button_rb },
    6: { label: m.gamepad_button_lt },
    7: { label: m.gamepad_button_rt },
    8: { label: m.gamepad_button_view },
    9: { label: m.gamepad_button_menu },
    16: { label: m.gamepad_button_home },
  },
  playstation: {
    ...SHARED_BUTTON_DESCRIPTORS,
    0: { label: m.gamepad_button_ps_cross, shortLabel: () => "×" },
    1: { label: m.gamepad_button_ps_circle, shortLabel: () => "○" },
    2: { label: m.gamepad_button_ps_square, shortLabel: () => "□" },
    3: { label: m.gamepad_button_ps_triangle, shortLabel: () => "△" },
    4: { label: m.gamepad_button_ps_l1 },
    5: { label: m.gamepad_button_ps_r1 },
    6: { label: m.gamepad_button_ps_l2 },
    7: { label: m.gamepad_button_ps_r2 },
    8: { label: m.gamepad_button_ps_share },
    9: { label: m.gamepad_button_ps_options },
    16: { label: m.gamepad_button_ps_home },
  },
  nintendo: {
    ...SHARED_BUTTON_DESCRIPTORS,
    0: { label: m.gamepad_button_b },
    1: { label: m.gamepad_button_a },
    2: { label: m.gamepad_button_y },
    3: { label: m.gamepad_button_x },
    4: { label: m.gamepad_button_nintendo_l },
    5: { label: m.gamepad_button_nintendo_r },
    6: { label: m.gamepad_button_nintendo_zl },
    7: { label: m.gamepad_button_nintendo_zr },
    8: { label: m.gamepad_button_nintendo_minus, shortLabel: () => "-" },
    9: { label: m.gamepad_button_nintendo_plus, shortLabel: () => "+" },
    16: { label: m.gamepad_button_home },
  },
}

const STANDARD_BUTTON_INDICES = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16,
] as const

const XBOX_VENDOR_PATTERN = /(?:vendor:\s*045e\b|^045e-[0-9a-f]{4}-)/i
const SONY_VENDOR_PATTERN = /(?:vendor:\s*054c\b|^054c-[0-9a-f]{4}-)/i
const NINTENDO_VENDOR_PATTERN = /(?:vendor:\s*057e\b|^057e-[0-9a-f]{4}-)/i

const XBOX_NAME_PATTERN = /\bxbox\b|\bxinput\b|\bx-box\b/i
const PLAYSTATION_NAME_PATTERN =
  /playstation|dualshock|dualsense|\bsixaxis\b|\bps[345]\b|^wireless controller\b/i
const NINTENDO_NAME_PATTERN = /nintendo|joy-?con|pro controller|\bswitch\b/i

export function detectGamepadLayout(gamepadId?: string | null): GamepadLayout {
  if (!gamepadId) {
    return DEFAULT_GAMEPAD_LAYOUT
  }

  if (XBOX_VENDOR_PATTERN.test(gamepadId)) {
    return "xbox"
  }
  if (SONY_VENDOR_PATTERN.test(gamepadId)) {
    return "playstation"
  }
  if (NINTENDO_VENDOR_PATTERN.test(gamepadId)) {
    return "nintendo"
  }

  if (XBOX_NAME_PATTERN.test(gamepadId)) {
    return "xbox"
  }
  if (PLAYSTATION_NAME_PATTERN.test(gamepadId)) {
    return "playstation"
  }
  if (NINTENDO_NAME_PATTERN.test(gamepadId)) {
    return "nintendo"
  }

  return DEFAULT_GAMEPAD_LAYOUT
}

export function formatGamepadName(rawId: string): string {
  const cleaned = rawId
    .replace(/\s*\([^)]*Vendor:[^)]*\)/gi, "")
    .replace(/\s*\(STANDARD GAMEPAD[^)]*\)/gi, "")
    .replace(/\s*-\s*STANDARD GAMEPAD/gi, "")
    .trim()
  return cleaned || rawId
}

export function getStandardAxes(): ReadonlyArray<{
  index: number
  label: string
}> {
  return Object.entries(STANDARD_AXIS_LABELS).flatMap(([index, label]) =>
    label ? [{ index: Number(index), label: label() }] : []
  )
}

export function getGamepadButtonLabel(
  index: number,
  layout: GamepadLayout = DEFAULT_GAMEPAD_LAYOUT
): string {
  return (
    BUTTON_DESCRIPTORS_BY_LAYOUT[layout][index]?.label() ??
    m.gamepad_input_button_fallback({ index })
  )
}

export function getGamepadButtonShortLabel(
  index: number,
  layout: GamepadLayout = DEFAULT_GAMEPAD_LAYOUT
): string {
  const descriptor = BUTTON_DESCRIPTORS_BY_LAYOUT[layout][index]
  if (!descriptor) {
    return m.gamepad_input_button_fallback({ index })
  }
  return (descriptor.shortLabel ?? descriptor.label)()
}

export function getStandardButtons(
  layout: GamepadLayout = DEFAULT_GAMEPAD_LAYOUT
): ReadonlyArray<{
  index: number
  label: string
}> {
  return STANDARD_BUTTON_INDICES.map((index) => ({
    index,
    label: getGamepadButtonLabel(index, layout),
  }))
}

export function formatInputSource(
  input?: GamepadInputSource,
  layout: GamepadLayout = DEFAULT_GAMEPAD_LAYOUT
): string {
  if (!input) {
    return m.gamepad_input_unassigned()
  }
  if (input.kind === "axis") {
    const base =
      STANDARD_AXIS_LABELS[input.index]?.() ??
      m.gamepad_input_axis_fallback({ index: input.index })
    return input.inverted ? m.gamepad_input_inverted({ label: base }) : base
  }
  return getGamepadButtonLabel(input.index, layout)
}
