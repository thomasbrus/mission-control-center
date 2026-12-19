import { createInitialSnapshot, DEVICE_TYPE } from "@workspace/client"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it } from "vitest"

import {
  collectHubDevices,
  findDeviceCategoryByAnchorId,
} from "../src/components/device-grids"
import { GamepadPanel } from "../src/components/gamepad-panel"
import { HeaderActions } from "../src/components/header-actions"
import { HubCard } from "../src/components/hub-card"
import { HubConsolePanel } from "../src/components/hub-console-panel"
import { MotorCard } from "../src/components/motor-card"
import { HubPorts } from "../src/components/hub-ports"
import { StatusLight } from "../src/components/status-light"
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
  render(<GamepadPanel hubs={hubs} devices={collectHubDevices(hubs)} />)

  expect(
    screen.getByText(/Press any button on your controller/i)
  ).toBeInTheDocument()
  expect(screen.getByRole("button", { name: "Drive" })).toBeInTheDocument()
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
    [`Decrease motor ${motor.port} runAngle speed`, "Decrease speed"],
    [`Increase motor ${motor.port} runAngle speed`, "Increase speed"],
    [`Decrease motor ${motor.port} runAngle degrees`, "Decrease angle"],
    [`Increase motor ${motor.port} runAngle degrees`, "Increase angle"],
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
    findDeviceCategoryByAnchorId(devices, getDeviceAnchorId(hubs[0]!.id, "C"))
  ).toBe("sensor")
  expect(findDeviceCategoryByAnchorId(devices, "nonexistent")).toBeNull()
})
