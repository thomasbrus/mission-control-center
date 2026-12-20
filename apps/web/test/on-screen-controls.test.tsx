import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { OnScreenControlWidget } from "../src/components/on-screen-controls"
import { createDefaultControl } from "../src/lib/gamepad/db"
import type {
  DifferentialControl,
  ServoControl,
  StepperControl,
  TwoPositionControl,
} from "../src/lib/gamepad/types"

describe("OnScreenControlWidget bespoke UI SDK controls", () => {
  it("renders SteeringDial for servo controls with keyboard and spring-return drag", async () => {
    const user = userEvent.setup()
    const servo: ServoControl = {
      ...(createDefaultControl(
        "p1",
        "servo",
        0,
        undefined,
        undefined,
        "on-screen"
      ) as ServoControl),
      name: "Front Axle",
      maxAngle: 90,
    }
    const onValuesChange = vi.fn()
    const onClear = vi.fn()

    render(
      <OnScreenControlWidget
        control={servo}
        onValuesChange={onValuesChange}
        onTrigger={vi.fn()}
        onClear={onClear}
      />
    )

    const dial = screen.getByRole("slider", { name: /Front Axle steering/i })
    expect(dial).toHaveAttribute("aria-valuemin", "-90")
    expect(dial).toHaveAttribute("aria-valuemax", "90")

    dial.focus()
    await user.keyboard("{ArrowRight}")
    expect(onValuesChange).toHaveBeenCalled()
    expect(onValuesChange.mock.calls.at(-1)?.[0]).toBeGreaterThan(0)

    await user.keyboard("{Escape}")
    expect(onClear).toHaveBeenCalled()
  })

  it("renders 2-axis Joystick for arcade differential controls", async () => {
    const user = userEvent.setup()
    const arcade: DifferentialControl = {
      ...(createDefaultControl(
        "p1",
        "differential",
        0,
        undefined,
        undefined,
        "on-screen"
      ) as DifferentialControl),
      name: "Rover",
      driveStyle: "arcade",
    }
    const onValuesChange = vi.fn()
    const onClear = vi.fn()

    render(
      <OnScreenControlWidget
        control={arcade}
        onValuesChange={onValuesChange}
        onTrigger={vi.fn()}
        onClear={onClear}
      />
    )

    const stick = screen.getByRole("slider", { name: /Rover joystick/i })
    stick.focus()
    await user.keyboard("{ArrowUp}")
    expect(onValuesChange).toHaveBeenCalled()
    expect(onValuesChange.mock.calls.at(-1)?.[0]).toBeGreaterThan(0)

    await user.keyboard("{Escape}")
    expect(onClear).toHaveBeenCalled()
  })

  it("renders dual vertical levers for tank differential controls", () => {
    const tank: DifferentialControl = {
      ...(createDefaultControl(
        "p1",
        "differential",
        0,
        undefined,
        undefined,
        "on-screen"
      ) as DifferentialControl),
      name: "Tracked",
      driveStyle: "tank",
    }

    render(
      <OnScreenControlWidget
        control={tank}
        onValuesChange={vi.fn()}
        onTrigger={vi.fn()}
        onClear={vi.fn()}
      />
    )

    const left = screen.getByRole("slider", { name: /Tracked left track/i })
    const right = screen.getByRole("slider", { name: /Tracked right track/i })
    expect(left).toBeInTheDocument()
    expect(right).toBeInTheDocument()
  })

  it("renders Toggle for single-button and SegmentedControl for two-button two-position controls", async () => {
    const user = userEvent.setup()
    const onTrigger = vi.fn()
    const single: TwoPositionControl = {
      ...(createDefaultControl(
        "p1",
        "two-position",
        0,
        undefined,
        undefined,
        "on-screen"
      ) as TwoPositionControl),
      name: "Claw",
      inputMode: "single-button",
    }

    const { rerender } = render(
      <OnScreenControlWidget
        control={single}
        feedback={{
          controlId: single.id,
          label: "Collapsed",
          value: 0,
          active: false,
        }}
        onValuesChange={vi.fn()}
        onTrigger={onTrigger}
        onClear={vi.fn()}
      />
    )

    const toggle = screen.getByRole("button", { name: /Claw position/i })
    expect(toggle).toHaveAttribute("aria-pressed", "false")
    await user.click(toggle)
    expect(onTrigger).toHaveBeenCalledWith("primary")

    const dual: TwoPositionControl = {
      ...single,
      inputMode: "two-buttons",
    }
    rerender(
      <OnScreenControlWidget
        control={dual}
        feedback={{
          controlId: dual.id,
          label: "Collapsed",
          value: 0,
          active: false,
        }}
        onValuesChange={vi.fn()}
        onTrigger={onTrigger}
        onClear={vi.fn()}
      />
    )

    const extendedRadio = screen.getByRole("radio", { name: /Extended/i })
    await user.click(extendedRadio)
    expect(onTrigger).toHaveBeenLastCalledWith("primary")
  })

  it("renders RotaryIndexerConsole for stepper controls and steps angle visually", async () => {
    const user = userEvent.setup()
    const onTrigger = vi.fn()
    const stepper: StepperControl = {
      ...(createDefaultControl(
        "p1",
        "stepper",
        0,
        undefined,
        undefined,
        "on-screen"
      ) as StepperControl),
      name: "Turret",
      inputMode: "two-buttons",
      stepAngle: 45,
    }

    render(
      <OnScreenControlWidget
        control={stepper}
        onValuesChange={vi.fn()}
        onTrigger={onTrigger}
        onClear={vi.fn()}
      />
    )

    const cw = screen.getByRole("button", {
      name: /Turret step forward 45 degrees/i,
    })
    const ccw = screen.getByRole("button", {
      name: /Turret step backward 45 degrees/i,
    })

    await user.click(cw)
    expect(onTrigger).toHaveBeenLastCalledWith("primary")
    expect(screen.getByText("+45°", { selector: "span" })).toBeInTheDocument()

    fireEvent.click(ccw)
    expect(onTrigger).toHaveBeenLastCalledWith("secondary")
    expect(screen.getByText("0°", { selector: "span" })).toBeInTheDocument()
  })
})
