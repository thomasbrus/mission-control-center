import * as React from "react"
import { createRoot } from "react-dom/client"
import {
  checkDirection,
  checkPattern,
  checkServer,
  mount,
} from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { describe, expect, test } from "vitest"

import { Joystick } from "../src/components/joystick"
import { joystick } from "../src/components/joystick-primitive"
import { SteeringDial } from "../src/components/steering-dial"
import { steeringDial } from "../src/components/steering-dial-primitive"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true
globalThis.IS_REACT_ACT_ENVIRONMENT = true

describe("steeringDial primitive", () => {
  test("passes slider pattern, keyboard navigation, and spring reset", async () => {
    const view = mount(
      steeringDial,
      { min: -90, max: 90, step: 15 },
      `<root><control aria-label="Steering"></control></root>`
    )
    try {
      await view.keys("Tab", "ArrowRight", "ArrowRight")
      expect(view.state.value).toBe(30)
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        source: "keyboard",
      })

      await view.keys("End")
      expect(view.state.value).toBe(90)

      await view.keys("Home")
      expect(view.state.value).toBe(-90)

      await view.keys("Escape")
      expect(view.state.value).toBe(0)

      await checkPattern(view.root, "slider")
    } finally {
      view.unmount()
    }
  })

  test("renders on the server and works in both directions", async () => {
    checkServer(
      steeringDial,
      { min: -60, max: 60 },
      `<root><control aria-label="Steering"></control></root>`
    )
    await checkDirection(
      steeringDial,
      { min: -60, max: 60 },
      `<root><control aria-label="Steering"></control></root>`
    )
  })
})

describe("joystick primitive", () => {
  test("supports keyboard 2D axes, unit circle clamping, and Escape centering", async () => {
    const view = mount(
      joystick,
      { step: 0.25 },
      `<root><surface><thumb aria-label="Drive joystick"></thumb></surface></root>`
    )
    try {
      await view.keys("Tab", "ArrowUp", "ArrowRight")
      expect(view.state.value.y).toBeCloseTo(0.25, 2)
      expect(view.state.value.x).toBeCloseTo(0.25, 2)

      view.api.setAxes(2, 2)
      expect(
        Math.hypot(view.state.value.x, view.state.value.y)
      ).toBeLessThanOrEqual(1.001)

      await view.keys("Escape")
      expect(view.state.value).toEqual({ x: 0, y: 0 })
    } finally {
      view.unmount()
    }
  })

  test("renders on the server and works in both directions", async () => {
    checkServer(
      joystick,
      {},
      `<root><surface><thumb aria-label="Drive joystick"></thumb></surface></root>`
    )
    await checkDirection(
      joystick,
      {},
      `<root><surface><thumb aria-label="Drive joystick"></thumb></surface></root>`
    )
  })
})

describe("agent readiness", () => {
  const agent = createAgent()

  test("an agent can inspect and operate Joystick and SteeringDial", async () => {
    const steered: number[] = []
    const driven: Array<{ x: number; y: number }> = []
    const container = document.createElement("div")
    document.body.append(container)
    const root = createRoot(container)

    try {
      await React.act(async () => {
        root.render(
          <div>
            <SteeringDial
              ariaLabel="Front wheels steering"
              min={-60}
              max={60}
              step={10}
              onValueChange={(v) => steered.push(v)}
            />
            <Joystick
              ariaLabel="Crawler arcade joystick"
              onValueChange={(v) => driven.push(v)}
            />
          </div>
        )
      })

      const entries = agent
        .snapshot()
        .filter(
          (entry) =>
            !entry.offPage &&
            entry.component !== "more" &&
            entry.component !== "closed"
        )

      for (const entry of entries) {
        expect(
          entry.label,
          `${entry.component} ${entry.ref} has no name`
        ).toBeTruthy()
      }

      const labels = entries.map((entry) => entry.label)
      expect(labels).toContain("Front wheels steering")
      expect(labels).toContain("Crawler arcade joystick")

      const result = await React.act(async () =>
        agent.act({
          steps: [
            { ref: "Front wheels steering", action: "setValue", args: [30] },
            {
              ref: "Crawler arcade joystick",
              action: "setAxes",
              args: [0.5, 0.75],
            },
            { ref: "Crawler arcade joystick", action: "center", args: [] },
          ],
        })
      )
      expect(result.ok, result.error?.message).toBe(true)
      expect(steered).toContain(30)
      expect(driven.some((p) => p.x === 0.5 && p.y === 0.75)).toBe(true)
      expect(driven.at(-1)).toEqual({ x: 0, y: 0 })

      const dialEl = container.querySelector(
        '[aria-label="Front wheels steering"]'
      )
      expect(dialEl?.getAttribute("aria-valuenow")).toBe("30")
    } finally {
      await React.act(async () => {
        root.unmount()
      })
      container.remove()
    }
  })
})
