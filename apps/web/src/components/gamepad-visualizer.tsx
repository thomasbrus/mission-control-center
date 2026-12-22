import { Text } from "@workspace/ui/components/text"
import { useId } from "react"
import { cn } from "@workspace/ui/lib/utils"
import { Gamepad2Icon, RadioIcon } from "lucide-react"

import type { GamepadSnapshot } from "../lib/gamepad/engine"
import {
  detectGamepadLayout,
  formatGamepadName,
  getGamepadButtonLabel,
  getGamepadButtonShortLabel,
  type GamepadLayout,
} from "../lib/gamepad/labels"
import type { GamepadInputSource } from "../lib/gamepad/types"
import { m } from "../paraglide/messages"

export { formatGamepadName }

export interface GamepadVisualizerProps {
  gamepad: GamepadSnapshot | null
  mappedInputs?: readonly GamepadInputSource[]
  focusedInputs?: readonly GamepadInputSource[]
  capturing?: boolean
  driving?: boolean
  className?: string
}

function getButtonValue(
  gamepad: GamepadSnapshot | null,
  index: number
): number {
  const btn = gamepad?.buttons[index]
  if (!btn) return 0
  return btn.value > 0 ? btn.value : btn.pressed ? 1 : 0
}

function isButtonPressed(
  gamepad: GamepadSnapshot | null,
  index: number
): boolean {
  const btn = gamepad?.buttons[index]
  if (!btn) return false
  return btn.pressed || btn.value > 0.15
}

function hasInput(
  list: readonly GamepadInputSource[] | undefined,
  kind: "axis" | "button",
  index: number
): boolean {
  if (!list) return false
  return list.some((item) => item.kind === kind && item.index === index)
}

function FaceButtonGlyph({
  index,
  layout,
  color,
}: {
  index: 0 | 1 | 2 | 3
  layout: GamepadLayout
  color: string
}) {
  if (layout === "playstation") {
    const ariaLabel = getGamepadButtonLabel(index, layout)
    const strokeProps = {
      fill: "none",
      stroke: color,
      strokeWidth: 1.85,
      strokeLinecap: "round" as const,
      strokeLinejoin: "round" as const,
    }
    switch (index) {
      case 0:
        return (
          <g role="img" aria-label={ariaLabel} {...strokeProps}>
            <line x1="-5.2" y1="-5.2" x2="5.2" y2="5.2" />
            <line x1="5.2" y1="-5.2" x2="-5.2" y2="5.2" />
          </g>
        )
      case 1:
        return (
          <g role="img" aria-label={ariaLabel} {...strokeProps}>
            <circle cx="0" cy="0" r="5.6" />
          </g>
        )
      case 2:
        return (
          <g role="img" aria-label={ariaLabel} {...strokeProps}>
            <rect x="-5" y="-5" width="10" height="10" rx="0.8" />
          </g>
        )
      case 3:
        return (
          <g role="img" aria-label={ariaLabel} {...strokeProps}>
            <polygon points="0,-6.1 5.7,4.3 -5.7,4.3" />
          </g>
        )
    }
  }

  return (
    <text
      x="0"
      y="0.5"
      textAnchor="middle"
      dominantBaseline="central"
      fontSize="12.5"
      fontWeight="700"
      fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
      fill={color}
    >
      {getGamepadButtonShortLabel(index, layout)}
    </text>
  )
}

export function GamepadVisualizer({
  gamepad,
  mappedInputs,
  focusedInputs,
  capturing = false,
  driving = false,
  className,
}: GamepadVisualizerProps) {
  const idPrefix = useId()
  const connected = gamepad !== null
  const layout = detectGamepadLayout(gamepad?.id)
  const ltLabel = getGamepadButtonShortLabel(6, layout)
  const rtLabel = getGamepadButtonShortLabel(7, layout)
  const lbLabel = getGamepadButtonShortLabel(4, layout)
  const rbLabel = getGamepadButtonShortLabel(5, layout)

  const lx = gamepad?.axes[0] ?? 0
  const ly = gamepad?.axes[1] ?? 0
  const rx = gamepad?.axes[2] ?? 0
  const ry = gamepad?.axes[3] ?? 0

  const lStickMoved = Math.hypot(lx, ly) > 0.12
  const rStickMoved = Math.hypot(rx, ry) > 0.12

  const ltVal = getButtonValue(gamepad, 6)
  const rtVal = getButtonValue(gamepad, 7)
  const lbPressed = isButtonPressed(gamepad, 4)
  const rbPressed = isButtonPressed(gamepad, 5)
  const l3Pressed = isButtonPressed(gamepad, 10)
  const r3Pressed = isButtonPressed(gamepad, 11)

  const dpadUp = isButtonPressed(gamepad, 12)
  const dpadDown = isButtonPressed(gamepad, 13)
  const dpadLeft = isButtonPressed(gamepad, 14)
  const dpadRight = isButtonPressed(gamepad, 15)

  const btnA = isButtonPressed(gamepad, 0)
  const btnB = isButtonPressed(gamepad, 1)
  const btnX = isButtonPressed(gamepad, 2)
  const btnY = isButtonPressed(gamepad, 3)

  const btnBack = isButtonPressed(gamepad, 8)
  const btnStart = isButtonPressed(gamepad, 9)
  const btnHome = isButtonPressed(gamepad, 16)

  const isMappedBtn = (idx: number) => hasInput(mappedInputs, "button", idx)
  const isFocusedBtn = (idx: number) => hasInput(focusedInputs, "button", idx)
  const isMappedStick = (axA: number, axB: number, clickIdx: number) =>
    hasInput(mappedInputs, "axis", axA) ||
    hasInput(mappedInputs, "axis", axB) ||
    hasInput(mappedInputs, "button", clickIdx)
  const isFocusedStick = (axA: number, axB: number, clickIdx: number) =>
    hasInput(focusedInputs, "axis", axA) ||
    hasInput(focusedInputs, "axis", axB) ||
    hasInput(focusedInputs, "button", clickIdx)

  const buttonFill = (pressed: boolean, focused: boolean) => {
    if (pressed) return "var(--primary)"
    if (focused) return "color-mix(in oklab, var(--primary) 26%, var(--card))"
    return "var(--card)"
  }

  const buttonStroke = (
    pressed: boolean,
    focused: boolean,
    mapped: boolean
  ) => {
    if (pressed || focused) return "var(--primary)"
    if (mapped) return "color-mix(in oklab, var(--primary) 65%, var(--border))"
    return "var(--border)"
  }

  const buttonText = (pressed: boolean) =>
    pressed ? "var(--primary-foreground)" : "var(--foreground)"

  const leftStickMapped = isMappedStick(0, 1, 10)
  const leftStickFocused = isFocusedStick(0, 1, 10)
  const rightStickMapped = isMappedStick(2, 3, 11)
  const rightStickFocused = isFocusedStick(2, 3, 11)

  const ltClipId = `${idPrefix}-lt-clip`
  const rtClipId = `${idPrefix}-rt-clip`
  const shellGradId = `${idPrefix}-shell-grad`

  return (
    <div
      className={cn(
        "instrument-screen relative overflow-hidden rounded-lg p-4 transition-all",
        driving && "ring-1 ring-primary/40",
        capturing && "ring-2 ring-primary",
        className
      )}
    >
      {capturing && (
        <div className="mb-3 flex items-center justify-center gap-2 rounded-md border border-primary/40 bg-primary/12 px-3 py-1.5 text-sm font-medium text-foreground">
          <RadioIcon className="size-4 animate-pulse text-primary" />
          {m.gamepad_visualizer_listening()}
        </div>
      )}

      <div className="mx-auto w-full max-w-[520px]">
        <svg
          viewBox="0 0 560 310"
          className={cn(
            "block h-auto w-full transition-opacity duration-300 select-none",
            !connected && "opacity-80"
          )}
          role="img"
          aria-label={
            connected
              ? m.gamepad_visualizer_preview_aria({
                  name: formatGamepadName(gamepad.id),
                })
              : m.gamepad_visualizer_waiting_aria()
          }
        >
          <defs>
            <linearGradient id={shellGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--card)" />
              <stop offset="100%" stopColor="var(--secondary)" />
            </linearGradient>
            <clipPath id={ltClipId}>
              <rect x="124" y="10" width="72" height="22" rx="7" />
            </clipPath>
            <clipPath id={rtClipId}>
              <rect x="364" y="10" width="72" height="22" rx="7" />
            </clipPath>
          </defs>

          {/* Left Trigger (LT / L2 - button 6) */}
          <g>
            <rect
              x="124"
              y="10"
              width="72"
              height="22"
              rx="7"
              fill={
                isFocusedBtn(6)
                  ? "color-mix(in oklab, var(--primary) 18%, var(--card))"
                  : "var(--card)"
              }
              stroke={buttonStroke(
                ltVal > 0.05,
                isFocusedBtn(6),
                isMappedBtn(6)
              )}
              strokeWidth={ltVal > 0.05 || isFocusedBtn(6) ? 2 : 1.5}
            />
            <g clipPath={`url(#${ltClipId})`}>
              <rect
                x="124"
                y={10 + 22 * (1 - ltVal)}
                width="72"
                height={22 * ltVal}
                fill="var(--primary)"
              />
            </g>
            <text
              x="160"
              y="25"
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              fill={
                ltVal > 0.55 ? "var(--primary-foreground)" : "var(--foreground)"
              }
            >
              {ltVal > 0.02
                ? `${ltLabel} ${Math.round(ltVal * 100)}%`
                : ltLabel}
            </text>
          </g>

          {/* Right Trigger (RT / R2 - button 7) */}
          <g>
            <rect
              x="364"
              y="10"
              width="72"
              height="22"
              rx="7"
              fill={
                isFocusedBtn(7)
                  ? "color-mix(in oklab, var(--primary) 18%, var(--card))"
                  : "var(--card)"
              }
              stroke={buttonStroke(
                rtVal > 0.05,
                isFocusedBtn(7),
                isMappedBtn(7)
              )}
              strokeWidth={rtVal > 0.05 || isFocusedBtn(7) ? 2 : 1.5}
            />
            <g clipPath={`url(#${rtClipId})`}>
              <rect
                x="364"
                y={10 + 22 * (1 - rtVal)}
                width="72"
                height={22 * rtVal}
                fill="var(--primary)"
              />
            </g>
            <text
              x="400"
              y="25"
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              fill={
                rtVal > 0.55 ? "var(--primary-foreground)" : "var(--foreground)"
              }
            >
              {rtVal > 0.02
                ? `${rtLabel} ${Math.round(rtVal * 100)}%`
                : rtLabel}
            </text>
          </g>

          {/* Left Bumper (LB / L1 - button 4), contoured seamlessly into the left shoulder */}
          <g>
            <path
              d="M 108 70 C 111 59, 117 51, 125 46 Q 139 40, 160 40 L 194 40 Q 202 40, 202 48 L 202 64 L 108 72 Z"
              fill={buttonFill(lbPressed, isFocusedBtn(4))}
              stroke={buttonStroke(lbPressed, isFocusedBtn(4), isMappedBtn(4))}
              strokeWidth={lbPressed || isFocusedBtn(4) ? 2 : 1.5}
              strokeLinejoin="round"
            />
            <text
              x="160"
              y="52"
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              fill={buttonText(lbPressed)}
            >
              {lbLabel}
            </text>
          </g>

          {/* Right Bumper (RB / R1 - button 5), contoured seamlessly into the right shoulder */}
          <g>
            <path
              d="M 452 70 C 449 59, 443 51, 435 46 Q 421 40, 400 40 L 366 40 Q 358 40, 358 48 L 358 64 L 452 72 Z"
              fill={buttonFill(rbPressed, isFocusedBtn(5))}
              stroke={buttonStroke(rbPressed, isFocusedBtn(5), isMappedBtn(5))}
              strokeWidth={rbPressed || isFocusedBtn(5) ? 2 : 1.5}
              strokeLinejoin="round"
            />
            <text
              x="400"
              y="52"
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              fill={buttonText(rbPressed)}
            >
              {rbLabel}
            </text>
          </g>

          {/* Main Controller Shell */}
          <path
            d="M 152 58 L 408 58 C 448 58, 476 80, 488 124 L 508 214 C 516 252, 498 292, 464 294 C 436 296, 414 274, 396 244 C 384 226, 368 224, 344 224 L 216 224 C 192 224, 176 226, 164 244 C 146 274, 124 296, 96 294 C 62 292, 44 252, 52 214 L 72 124 C 84 80, 112 58, 152 58 Z"
            fill={`url(#${shellGradId})`}
            stroke="var(--border)"
            strokeWidth="2"
            strokeLinejoin="round"
          />

          {/* Subtle Inner Contour */}
          <path
            d="M 154 66 L 406 66 C 441 66, 468 85, 479 127 L 498 214 C 505 247, 490 282, 463 284 C 440 286, 421 267, 404 238 C 390 216, 372 214, 344 214 L 216 214 C 188 214, 170 216, 156 238 C 139 267, 120 286, 97 284 C 70 282, 55 247, 62 214 L 81 127 C 92 85, 119 66, 154 66 Z"
            fill="none"
            stroke="var(--border)"
            strokeWidth="1"
            opacity="0.45"
          />

          {/* Left Analog Stick (Axes 0 & 1, Click = button 10) */}
          <g transform="translate(154, 130)">
            <circle
              cx="0"
              cy="0"
              r="34"
              fill="var(--well-bg)"
              stroke={buttonStroke(
                lStickMoved || l3Pressed,
                leftStickFocused,
                leftStickMapped
              )}
              strokeWidth={
                lStickMoved || l3Pressed || leftStickFocused ? 2 : 1.5
              }
            />
            <line
              x1="-26"
              y1="0"
              x2="26"
              y2="0"
              stroke="var(--border)"
              strokeWidth="1"
              opacity="0.6"
            />
            <line
              x1="0"
              y1="-26"
              x2="0"
              y2="26"
              stroke="var(--border)"
              strokeWidth="1"
              opacity="0.6"
            />
            {lStickMoved && (
              <line
                x1="0"
                y1="0"
                x2={lx * 15}
                y2={ly * 15}
                stroke="var(--primary)"
                strokeWidth="2"
                strokeLinecap="round"
              />
            )}
            <g transform={`translate(${lx * 15}, ${ly * 15})`}>
              <circle
                cx="0"
                cy="0"
                r="18"
                fill={
                  l3Pressed
                    ? "var(--primary)"
                    : lStickMoved
                      ? "color-mix(in oklab, var(--primary) 24%, var(--card))"
                      : "var(--card)"
                }
                stroke={
                  lStickMoved || l3Pressed || leftStickFocused
                    ? "var(--primary)"
                    : "var(--border)"
                }
                strokeWidth="2"
              />
              <circle
                cx="0"
                cy="0"
                r="11"
                fill="none"
                stroke={
                  l3Pressed ? "var(--primary-foreground)" : "var(--border)"
                }
                strokeWidth="1.2"
                opacity="0.65"
              />
              <text
                x="0"
                y="4"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                fill={
                  l3Pressed ? "var(--primary-foreground)" : "var(--foreground)"
                }
              >
                L
              </text>
            </g>
          </g>

          {/* D-Pad (Up=12, Down=13, Left=14, Right=15) */}
          <g transform="translate(216, 174)">
            <circle
              cx="0"
              cy="0"
              r="30"
              fill="var(--well-bg)"
              stroke="var(--border)"
              strokeWidth="1.2"
              opacity="0.7"
            />
            {/* Center hub */}
            <rect
              x="-8"
              y="-8"
              width="16"
              height="16"
              fill="var(--card)"
              stroke="var(--border)"
              strokeWidth="1"
            />
            {/* Up (12) */}
            <path
              d="M -8 -8 L -8 -23 C -8 -25, -6 -26, -4 -26 L 4 -26 C 6 -26, 8 -25, 8 -23 L 8 -8 Z"
              fill={buttonFill(dpadUp, isFocusedBtn(12))}
              stroke={buttonStroke(dpadUp, isFocusedBtn(12), isMappedBtn(12))}
              strokeWidth="1.5"
            />
            {/* Down (13) */}
            <path
              d="M -8 8 L 8 8 L 8 23 C 8 25, 6 26, 4 26 L -4 26 C -6 26, -8 25, -8 23 Z"
              fill={buttonFill(dpadDown, isFocusedBtn(13))}
              stroke={buttonStroke(dpadDown, isFocusedBtn(13), isMappedBtn(13))}
              strokeWidth="1.5"
            />
            {/* Left (14) */}
            <path
              d="M -8 -8 L -23 -8 C -25 -8, -26 -6, -26 -4 L -26 4 C -26 6, -25 8, -23 8 L -8 8 Z"
              fill={buttonFill(dpadLeft, isFocusedBtn(14))}
              stroke={buttonStroke(dpadLeft, isFocusedBtn(14), isMappedBtn(14))}
              strokeWidth="1.5"
            />
            {/* Right (15) */}
            <path
              d="M 8 -8 L 23 -8 C 25 -8, 26 -6, 26 -4 L 26 4 C 26 6, 25 8, 23 8 L 8 8 Z"
              fill={buttonFill(dpadRight, isFocusedBtn(15))}
              stroke={buttonStroke(
                dpadRight,
                isFocusedBtn(15),
                isMappedBtn(15)
              )}
              strokeWidth="1.5"
            />
          </g>

          {/* Center System Buttons (View=8, Home=16, Menu=9) */}
          <g>
            {/* View / Share (8) */}
            <rect
              x="232"
              y="108"
              width="20"
              height="12"
              rx="6"
              fill={buttonFill(btnBack, isFocusedBtn(8))}
              stroke={buttonStroke(btnBack, isFocusedBtn(8), isMappedBtn(8))}
              strokeWidth="1.5"
            />
            {/* Home / Guide (16) */}
            <circle
              cx="280"
              cy="114"
              r="13"
              fill={buttonFill(btnHome, isFocusedBtn(16))}
              stroke={buttonStroke(btnHome, isFocusedBtn(16), isMappedBtn(16))}
              strokeWidth="1.8"
            />
            <circle
              cx="280"
              cy="114"
              r="5"
              fill={
                btnHome
                  ? "var(--primary-foreground)"
                  : connected
                    ? "var(--primary)"
                    : "var(--muted-foreground)"
              }
            />
            {/* Menu / Options (9) */}
            <rect
              x="308"
              y="108"
              width="20"
              height="12"
              rx="6"
              fill={buttonFill(btnStart, isFocusedBtn(9))}
              stroke={buttonStroke(btnStart, isFocusedBtn(9), isMappedBtn(9))}
              strokeWidth="1.5"
            />
          </g>

          {/* Right Analog Stick (Axes 2 & 3, Click = button 11) */}
          <g transform="translate(344, 174)">
            <circle
              cx="0"
              cy="0"
              r="34"
              fill="var(--well-bg)"
              stroke={buttonStroke(
                rStickMoved || r3Pressed,
                rightStickFocused,
                rightStickMapped
              )}
              strokeWidth={
                rStickMoved || r3Pressed || rightStickFocused ? 2 : 1.5
              }
            />
            <line
              x1="-26"
              y1="0"
              x2="26"
              y2="0"
              stroke="var(--border)"
              strokeWidth="1"
              opacity="0.6"
            />
            <line
              x1="0"
              y1="-26"
              x2="0"
              y2="26"
              stroke="var(--border)"
              strokeWidth="1"
              opacity="0.6"
            />
            {rStickMoved && (
              <line
                x1="0"
                y1="0"
                x2={rx * 15}
                y2={ry * 15}
                stroke="var(--primary)"
                strokeWidth="2"
                strokeLinecap="round"
              />
            )}
            <g transform={`translate(${rx * 15}, ${ry * 15})`}>
              <circle
                cx="0"
                cy="0"
                r="18"
                fill={
                  r3Pressed
                    ? "var(--primary)"
                    : rStickMoved
                      ? "color-mix(in oklab, var(--primary) 24%, var(--card))"
                      : "var(--card)"
                }
                stroke={
                  rStickMoved || r3Pressed || rightStickFocused
                    ? "var(--primary)"
                    : "var(--border)"
                }
                strokeWidth="2"
              />
              <circle
                cx="0"
                cy="0"
                r="11"
                fill="none"
                stroke={
                  r3Pressed ? "var(--primary-foreground)" : "var(--border)"
                }
                strokeWidth="1.2"
                opacity="0.65"
              />
              <text
                x="0"
                y="4"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                fill={
                  r3Pressed ? "var(--primary-foreground)" : "var(--foreground)"
                }
              >
                R
              </text>
            </g>
          </g>

          {/* Face Buttons (A=0, B=1, X=2, Y=3) */}
          <g transform="translate(406, 130)">
            {/* Y (3) - Top */}
            <g transform="translate(0, -26)">
              <circle
                cx="0"
                cy="0"
                r="14"
                fill={buttonFill(btnY, isFocusedBtn(3))}
                stroke={buttonStroke(btnY, isFocusedBtn(3), isMappedBtn(3))}
                strokeWidth={btnY || isFocusedBtn(3) ? 2 : 1.5}
              />
              <FaceButtonGlyph
                index={3}
                layout={layout}
                color={buttonText(btnY)}
              />
            </g>
            {/* B (1) - Right */}
            <g transform="translate(26, 0)">
              <circle
                cx="0"
                cy="0"
                r="14"
                fill={buttonFill(btnB, isFocusedBtn(1))}
                stroke={buttonStroke(btnB, isFocusedBtn(1), isMappedBtn(1))}
                strokeWidth={btnB || isFocusedBtn(1) ? 2 : 1.5}
              />
              <FaceButtonGlyph
                index={1}
                layout={layout}
                color={buttonText(btnB)}
              />
            </g>
            {/* A (0) - Bottom */}
            <g transform="translate(0, 26)">
              {!connected && (
                <circle
                  cx="0"
                  cy="0"
                  r="19"
                  fill="none"
                  stroke="var(--primary)"
                  strokeWidth="2"
                  className="animate-pulse"
                  opacity="0.7"
                />
              )}
              <circle
                cx="0"
                cy="0"
                r="14"
                fill={buttonFill(btnA, isFocusedBtn(0))}
                stroke={
                  !connected
                    ? "var(--primary)"
                    : buttonStroke(btnA, isFocusedBtn(0), isMappedBtn(0))
                }
                strokeWidth={btnA || isFocusedBtn(0) || !connected ? 2 : 1.5}
              />
              <FaceButtonGlyph
                index={0}
                layout={layout}
                color={buttonText(btnA)}
              />
            </g>
            {/* X (2) - Left */}
            <g transform="translate(-26, 0)">
              <circle
                cx="0"
                cy="0"
                r="14"
                fill={buttonFill(btnX, isFocusedBtn(2))}
                stroke={buttonStroke(btnX, isFocusedBtn(2), isMappedBtn(2))}
                strokeWidth={btnX || isFocusedBtn(2) ? 2 : 1.5}
              />
              <FaceButtonGlyph
                index={2}
                layout={layout}
                color={buttonText(btnX)}
              />
            </g>
          </g>
        </svg>

        {/* Prominent standby callout below the SVG so the full controller stays visible */}
        {!connected && (
          <div className="mt-4 flex items-center gap-3 rounded-lg bg-gradient-to-r from-primary/[0.09] via-transparent to-transparent p-3.5 dark:from-primary/18">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
              <Gamepad2Icon className="size-4" />
            </div>
            <Text as="p" variant="heading" className="min-w-0">
              {m.gamepad_visualizer_wakeup_title()}
            </Text>
          </div>
        )}
      </div>
    </div>
  )
}
