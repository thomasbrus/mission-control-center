import {
  createInitialSnapshot,
  DEVICE_TYPE,
  PORT_NAMES,
} from "@workspace/client"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

import {
  collectHubDevices,
  DeviceGrid,
  findDeviceCategoryByAnchorId,
} from "../src/components/device-grids"
import { ColorSensorCard } from "../src/components/color-sensor-card"
import { ColorDistanceSensorCard } from "../src/components/color-distance-sensor-card"
import { SensorColorReadout } from "../src/components/sensor-color-readout"
import { GamepadDriveProvider } from "../src/components/gamepad-drive-provider"
import { GamepadPanel } from "../src/components/gamepad-panel"
import { HeaderActions } from "../src/components/header-actions"
import { HubCard } from "../src/components/hub-card"
import { HubConsolePanel } from "../src/components/hub-console-panel"
import { MotorCard } from "../src/components/motor-card"
import { HubPorts } from "../src/components/hub-ports"
import { StatusLight } from "../src/components/status-light"
import {
  MotorTelemetryChart,
  toPositionSamples,
} from "../src/components/telemetry-chart"
import { getDeviceAnchorId } from "../src/lib/device-anchor"
import {
  connectSimulatedHub,
  disconnectAllHubs,
  getHubRegistrySnapshot,
  resetHubRegistryForTests,
} from "../src/lib/hub-registry"

afterEach(async () => {
  await disconnectAllHubs()
  resetHubRegistryForTests()
})

it("orders mixed devices by hub and port, including when filtered to sensors", async () => {
  await connectSimulatedHub(false)
  await connectSimulatedHub(false)
  const { hubs } = getHubRegistrySnapshot()
  const devices = collectHubDevices(hubs)
  const { container, rerender } = render(
    <DeviceGrid devices={devices} histories={{}} />
  )
  const cardIds = () =>
    Array.from(container.querySelectorAll("[data-slot=card][id]")).map(
      (card) => card.id
    )

  expect(cardIds()).toEqual(
    hubs.flatMap((entry) =>
      PORT_NAMES.map((port) => getDeviceAnchorId(entry.id, port))
    )
  )

  rerender(<DeviceGrid devices={devices} histories={{}} category="sensors" />)
  expect(cardIds()).toEqual([
    getDeviceAnchorId(hubs[0]!.id, "B"),
    getDeviceAnchorId(hubs[0]!.id, "D"),
    getDeviceAnchorId(hubs[0]!.id, "E"),
    getDeviceAnchorId(hubs[0]!.id, "F"),
    getDeviceAnchorId(hubs[1]!.id, "C"),
    getDeviceAnchorId(hubs[1]!.id, "D"),
    getDeviceAnchorId(hubs[1]!.id, "E"),
    getDeviceAnchorId(hubs[1]!.id, "F"),
  ])
})

it.each([
  [0, 100, 100, "rgb(255, 0, 0)", "0%"],
  [180, 100, 100, "rgb(0, 255, 255)", "50%"],
  [360, 100, 0, "rgb(0, 0, 0)", "100%"],
])(
  "displays measured HSV color and hue position (%s degrees)",
  (h, s, v, color, position) => {
    render(<SensorColorReadout port="D" h={h} s={s} v={v} />)
    expect(
      screen.getByLabelText(
        `Port D measured color: hue ${h} degrees, saturation ${s}%, value ${v}%`
      )
    ).toHaveStyle({ backgroundColor: color })
    expect(
      screen.getByRole("img", { name: `Port D hue scale: ${h} degrees` })
        .firstChild
    ).toHaveStyle({ left: position })
  }
)

it("shows HSV for both color sensors without recoloring reflection telemetry", () => {
  const snapshot = createInitialSnapshot("Test Hub", 0, 1, 0, [
    DEVICE_TYPE.COLOR_SENSOR,
    DEVICE_TYPE.COLOR_DISTANCE_SENSOR,
  ])
  const color = {
    ...snapshot.colorSensors.A!,
    h: 0,
    s: 100,
    v: 57,
    reflection: 40,
    colorName: "Red",
  }
  const distance = { ...snapshot.colorDistanceSensors.B!, h: 14, s: 100, v: 57 }
  const renderCards = (h: number) => (
    <>
      <ColorSensorCard
        sensor={{ ...color, h }}
        samples={[
          { t: 0, reflection: 40, v: 57 },
          { t: 1, reflection: 45, v: 57 },
        ]}
      />
      <ColorDistanceSensorCard sensor={distance} samples={[]} />
    </>
  )
  const { rerender } = render(renderCards(0))
  expect(
    screen.getByRole("img", { name: "Port A hue scale: 0 degrees" })
  ).toBeInTheDocument()
  expect(
    screen.getByRole("img", { name: "Port B hue scale: 14 degrees" })
  ).toBeInTheDocument()
  const chart = screen.getByRole("img", {
    name: "Color sensor port A live reflection telemetry chart",
  })
  const strokes = () =>
    Array.from(chart.querySelectorAll("[stroke]")).map((element) =>
      element.getAttribute("stroke")
    )
  const original = strokes()
  expect(original).toContain("var(--muted-foreground)")
  rerender(renderCards(120))
  expect(strokes()).toEqual(original)
  expect(
    screen.getByRole("img", { name: "Port A hue scale: 120 degrees" })
  ).toBeInTheDocument()
  expect(
    within(screen.getByRole("meter", { name: "Surface Reflection" })).getByText(
      "40%"
    )
  ).toBeInTheDocument()
})

it("renders a separate console for each hub", async () => {
  await connectSimulatedHub(false)
  await connectSimulatedHub(false)
  const { hubs } = getHubRegistrySnapshot()
  render(<HubConsolePanel hubs={hubs} />)

  expect(screen.getByText("Demo Technic Hub Console")).toBeInTheDocument()
  expect(screen.getByText("Demo Crane Hub Console")).toBeInTheDocument()
  expect(screen.queryByText("Select hub console")).not.toBeInTheDocument()
})

it("keeps each hub's status button gradients and colors independent", async () => {
  await connectSimulatedHub(false)
  await connectSimulatedHub(false)
  const { hubs } = getHubRegistrySnapshot()
  const first = hubs[0]!
  const second = hubs[1]!
  const { container } = render(
    <>
      <StatusLight
        hub={first.hub}
        light={{ ...first.snapshot.light, on: true, h: 0, s: 100, v: 100 }}
      />
      <StatusLight
        hub={second.hub}
        light={{ ...second.snapshot.light, on: true, h: 120, s: 100, v: 100 }}
      />
      <StatusLight
        hub={second.hub}
        light={{ ...second.snapshot.light, on: false }}
      />
    </>
  )

  const schematics = Array.from(
    container.querySelectorAll('svg[viewBox="0 0 112 112"]')
  )
  expect(schematics).toHaveLength(3)

  const gradientIds = schematics.flatMap((svg) =>
    Array.from(svg.querySelectorAll("radialGradient, linearGradient")).map(
      (el) => el.id
    )
  )
  expect(gradientIds).toHaveLength(12)
  expect(new Set(gradientIds).size).toBe(gradientIds.length)

  for (const [index, svg] of schematics.entries()) {
    const ids = Array.from(
      svg.querySelectorAll("radialGradient, linearGradient")
    ).map((el) => el.id)
    const urls = Array.from(
      svg.querySelectorAll("[fill^='url(#'], [stroke^='url(#']")
    ).flatMap((el) =>
      [el.getAttribute("fill"), el.getAttribute("stroke")]
        .filter((value): value is string => Boolean(value?.startsWith("url(#")))
        .map((value) => value.slice(5, -1))
    )
    if (index === 2) {
      expect(urls).toEqual([ids[3]])
    } else {
      expect(urls).toEqual([ids[0], ids[1], ids[2]])
    }
  }
  expect(schematics[0]?.innerHTML).toContain('stop-color="rgb(255 0 0)"')
  expect(schematics[1]?.innerHTML).toContain('stop-color="rgb(0 255 0)"')
})

it("renders the gamepad panel with controller wake-up prompt, Drive button, and no storage jargon", async () => {
  await connectSimulatedHub(false)
  const { hubs } = getHubRegistrySnapshot()
  render(
    <GamepadDriveProvider hubs={hubs}>
      <GamepadPanel hubs={hubs} devices={collectHubDevices(hubs)} />
    </GamepadDriveProvider>
  )

  expect(
    screen.getByText(/Press any button on your controller/i)
  ).toBeInTheDocument()
  expect(screen.getByRole("button", { name: "Drive" })).toBeEnabled()
  expect(
    screen.getByRole("button", { name: "Speed Control" })
  ).toBeInTheDocument()
  expect(
    screen.getByRole("button", { name: "Servo Control" })
  ).toBeInTheDocument()
  expect(screen.queryByText("No controller")).not.toBeInTheDocument()
  expect(screen.queryByLabelText("Gamepad mode")).not.toBeInTheDocument()
  expect(
    screen.queryByRole("button", { name: /Stop motors/i })
  ).not.toBeInTheDocument()
  expect(
    screen.getByRole("button", { name: /Add control/i })
  ).toBeInTheDocument()
  expect(screen.queryByText(/IndexedDB/i)).not.toBeInTheDocument()
  expect(screen.queryByText(/In-memory/i)).not.toBeInTheDocument()
})

it("connects icon buttons to descriptive tooltips", async () => {
  await connectSimulatedHub(false)
  const { hubs } = getHubRegistrySnapshot()
  const entry = hubs[0]!
  const motor = collectHubDevices(hubs).motors[0]!
  render(
    <>
      <HeaderActions
        hubs={hubs}
        connecting={false}
        darkMode={false}
        onDarkModeChange={() => {}}
      />
      <HubCard entry={entry} collapsible />
      <MotorCard motor={motor.motor} state={motor.state} samples={[]} />
    </>
  )

  for (const [label, tooltip] of [
    ["More add hub options", "More options"],
    [`Toggle ${entry.displayName} details`, "Collapse"],
    [`More actions for ${entry.displayName}`, "More"],
    ["Toggle hub status light", "Toggle light"],
    [`Decrease motor ${motor.port} run to target speed`, "Decrease speed"],
    [`Increase motor ${motor.port} run to target speed`, "Increase speed"],
    [`Decrease motor ${motor.port} run until stalled speed`, "Decrease speed"],
    [`Decrease motor ${motor.port} target angle`, "Decrease target"],
    [`Run motor ${motor.port} 90° counterclockwise`, "Counterclockwise"],
    [`Run motor ${motor.port} 90° clockwise`, "Clockwise"],
    [`Increase motor ${motor.port} target angle`, "Increase target"],
  ] as const) {
    const button = screen.getByRole("button", { name: label })
    expect(button.querySelector("svg"), label).not.toBeNull()
    const describedBy = button.getAttribute("aria-describedby")
    expect(describedBy, label).toBeTruthy()
    const tooltipEl = describedBy ? document.getElementById(describedBy) : null
    expect(tooltipEl, label).toHaveTextContent(tooltip)
  }
})

it("collapses and expands a collapsible hub card on click", async () => {
  const user = userEvent.setup()
  await connectSimulatedHub(false)
  const { hubs } = getHubRegistrySnapshot()
  const entry = hubs[0]!
  render(<HubCard entry={entry} collapsible />)

  const toggleButton = screen.getByRole("button", {
    name: `Toggle ${entry.displayName} details`,
  })
  expect(toggleButton).toHaveAttribute("aria-expanded", "true")

  await user.click(toggleButton)
  expect(toggleButton).toHaveAttribute("aria-expanded", "false")

  await user.click(toggleButton)
  expect(toggleButton).toHaveAttribute("aria-expanded", "true")
})

it("does not add colored left borders to hub cards", async () => {
  await connectSimulatedHub(false)
  const { hubs } = getHubRegistrySnapshot()
  const { container } = render(
    <>
      <HubCard entry={hubs[0]!} />
      <HubCard entry={hubs[0]!} collapsible />
    </>
  )

  expect(container.innerHTML).not.toContain("border-left")
})

it("renders links only for ports with connected motors or sensors", async () => {
  const snapshot = createInitialSnapshot("Test Hub", 0, 1, 0, [
    DEVICE_TYPE.MOTOR,
    DEVICE_TYPE.NONE,
    DEVICE_TYPE.FORCE_SENSOR,
    DEVICE_TYPE.UNKNOWN,
  ])
  const hubId = "ble+hub/1=="
  const { container } = render(<HubPorts hubId={hubId} snapshot={snapshot} />)

  const motorAnchor = getDeviceAnchorId(hubId, "A")
  const emptyAnchor = getDeviceAnchorId(hubId, "B")
  const forceAnchor = getDeviceAnchorId(hubId, "C")
  const unknownAnchor = getDeviceAnchorId(hubId, "D")

  expect(motorAnchor).toMatch(/^[A-Za-z0-9_-]+$/)

  const links = screen.getAllByRole("link")
  expect(links).toHaveLength(2)
  expect(links.map((link) => link.getAttribute("href"))).toEqual([
    `/motors-sensors#${motorAnchor}`,
    `/motors-sensors#${forceAnchor}`,
  ])
  for (const link of links) {
    expect(link).toHaveClass("bg-card")
    expect(link).not.toHaveClass("border-dashed")
  }

  expect(container.innerHTML).not.toContain(emptyAnchor)
  expect(container.innerHTML).not.toContain(unknownAnchor)

  const disabledTiles = container.querySelectorAll("div[data-disabled]")
  expect(disabledTiles).toHaveLength(2)
  for (const tile of disabledTiles) {
    expect(tile).toHaveClass("border-dashed")
  }

  await connectSimulatedHub(false)
  const { hubs } = getHubRegistrySnapshot()
  const devices = collectHubDevices(hubs)
  expect(
    findDeviceCategoryByAnchorId(devices, getDeviceAnchorId(hubs[0]!.id, "A"))
  ).toBe("motor")
  expect(
    findDeviceCategoryByAnchorId(devices, getDeviceAnchorId(hubs[0]!.id, "B"))
  ).toBe("sensor")
  expect(findDeviceCategoryByAnchorId(devices, "nonexistent")).toBeNull()
})

it("displays position and speed on hub motor port tiles", () => {
  const base = createInitialSnapshot("Test Hub", 0, 1, 0, [
    DEVICE_TYPE.MOTOR,
    DEVICE_TYPE.MOTOR,
    DEVICE_TYPE.NONE,
    DEVICE_TYPE.NONE,
  ])
  const snapshot = {
    ...base,
    motors: {
      ...base.motors,
      A: {
        ...base.motors.A!,
        speed: 250,
        angle: 405,
      },
      B: {
        ...base.motors.B!,
        speed: 2,
        angle: -120,
      },
    },
  }

  render(<HubPorts hubId="hub-1" snapshot={snapshot} />)

  expect(screen.getByText("45° (+250°/s)")).toBeInTheDocument()
  expect(screen.getByText("-120° (0°/s)")).toBeInTheDocument()
})

it("shows speed, position, and rotation angle, consolidates load in the meter, and exposes Speed | Position | Load chart tabs", async () => {
  const user = userEvent.setup()
  await connectSimulatedHub(false)
  const { hubs } = getHubRegistrySnapshot()
  const motor = collectHubDevices(hubs).motors[0]!
  const state = {
    ...motor.state,
    speed: 250,
    angle: 495,
    load: 70,
    limits: { speed: 1000, acceleration: 2000, torque: 350 },
  }
  const samples = [
    { t: 0, speed: 0, load: 20, angle: 90 },
    { t: 1, speed: 250, load: 70, angle: 135 },
  ]

  render(<MotorCard motor={motor.motor} state={state} samples={samples} />)

  expect(screen.getByText("Angle")).toBeInTheDocument()
  expect(screen.queryByText("Torque")).not.toBeInTheDocument()
  expect(screen.getByText("+250°/s")).toBeInTheDocument()
  expect(screen.getByText("135°")).toBeInTheDocument()
  expect(screen.getByText("495°")).toBeInTheDocument()
  expect(screen.getByText("70 mNm · 20%")).toBeInTheDocument()

  const speedTab = screen.getByRole("radio", { name: "Speed" })
  const positionTab = screen.getByRole("radio", { name: "Position" })
  const loadTab = screen.getByRole("radio", { name: "Load" })
  expect(speedTab).toHaveAttribute("aria-checked", "true")
  expect(
    screen.getByLabelText(`Motor port ${state.port} live speed telemetry chart`)
  ).toBeInTheDocument()

  await user.click(positionTab)
  expect(positionTab).toHaveAttribute("aria-checked", "true")
  expect(
    screen.getByLabelText(
      `Motor port ${state.port} live position telemetry chart`
    )
  ).toBeInTheDocument()

  await user.click(loadTab)
  expect(loadTab).toHaveAttribute("aria-checked", "true")
  expect(
    screen.getByLabelText(`Motor port ${state.port} live load telemetry chart`)
  ).toBeInTheDocument()
})

it("runs the motor to a target angle that defaults to 0°, and until stalled with a signed speed", async () => {
  const user = userEvent.setup()
  await connectSimulatedHub(false)
  const { hubs } = getHubRegistrySnapshot()
  const motor = collectHubDevices(hubs).motors[0]!
  const state = {
    ...motor.state,
    limits: { speed: 1000, acceleration: 2000, torque: 350 },
  }
  const runTarget = vi.spyOn(motor.motor, "runTarget")
  const runUntilStalled = vi.spyOn(motor.motor, "runUntilStalled")

  render(<MotorCard motor={motor.motor} state={state} samples={[]} />)

  expect(
    screen.getByRole("textbox", { name: `Motor ${state.port} target angle` })
  ).toHaveValue("0")
  await user.click(
    screen.getByRole("button", { name: `Run motor ${state.port} to target` })
  )
  expect(runTarget).toHaveBeenCalledWith(500, 0, "hold")

  const stallSpeed = screen.getByRole("textbox", {
    name: `Motor ${state.port} run until stalled speed`,
  })
  await user.clear(stallSpeed)
  await user.type(stallSpeed, "-40")
  await user.click(
    screen.getByRole("button", {
      name: `Run motor ${state.port} until stalled`,
    })
  )
  expect(runUntilStalled).toHaveBeenLastCalledWith(-400, "coast")
})

it("runs the motor by the step angle in either direction", async () => {
  const user = userEvent.setup()
  await connectSimulatedHub(false)
  const { hubs } = getHubRegistrySnapshot()
  const motor = collectHubDevices(hubs).motors[0]!
  const state = {
    ...motor.state,
    limits: { speed: 1000, acceleration: 2000, torque: 350 },
  }
  const runAngle = vi.spyOn(motor.motor, "runAngle")

  render(<MotorCard motor={motor.motor} state={state} samples={[]} />)

  await user.click(
    screen.getByRole("button", {
      name: `Run motor ${state.port} 90° counterclockwise`,
    })
  )
  expect(runAngle).toHaveBeenLastCalledWith(500, -90, "hold")
  await user.click(
    screen.getByRole("button", {
      name: `Run motor ${state.port} 90° clockwise`,
    })
  )
  expect(runAngle).toHaveBeenLastCalledWith(500, 90, "hold")
})

it("wraps rotation angles into positions with gaps at each wrap", () => {
  expect(
    toPositionSamples([
      { t: 0, angle: 100 },
      { t: 1, angle: 200 },
    ])
  ).toEqual([
    { t: 0, position: 100 },
    { t: 0.8, position: 180 },
    { t: 0.8, position: null },
    { t: 0.8, position: -180 },
    { t: 1, position: -160 },
  ])
  expect(
    toPositionSamples([
      { t: 0, angle: 180 },
      { t: 1, angle: 170 },
    ])
  ).toEqual([
    { t: 0, position: -180 },
    { t: 0, position: -180 },
    { t: 0, position: null },
    { t: 0, position: 180 },
    { t: 1, position: 170 },
  ])
  expect(
    toPositionSamples([
      { t: 0, angle: -350 },
      { t: 1, angle: -370 },
    ])
  ).toEqual([
    { t: 0, position: 10 },
    { t: 1, position: -10 },
  ])
})

it("renders the position chart across a wrap", () => {
  render(
    <MotorTelemetryChart
      samples={[
        { t: 0, speed: 500, load: 10, angle: 100 },
        { t: 1, speed: 500, load: 10, angle: 200 },
      ]}
      metric="position"
      maxSpeed={1000}
      maxTorque={100}
      port="A"
    />
  )
  expect(
    screen.getByLabelText("Motor port A live position telemetry chart")
  ).toBeInTheDocument()
})
