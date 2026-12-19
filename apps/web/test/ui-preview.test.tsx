import { createInitialSnapshot, DEVICE_TYPE } from "@workspace/client"
import { renderToStaticMarkup } from "react-dom/server"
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
import { PortBayStrip } from "../src/components/port-bay-strip"
import { StatusLightBulb } from "../src/components/status-light-bulb"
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
  const markup = renderToStaticMarkup(<HubConsolePanel hubs={hubs} />)

  expect(markup).toContain("Demo Technic Hub Console")
  expect(markup).toContain("Demo Crane Hub Console")
  expect(markup).not.toContain("Select hub console")
})

it("keeps each hub's status button gradients and colors independent", async () => {
  await connectSimulatedHub(false)
  await connectSimulatedHub(false)
  const { hubs } = getHubRegistrySnapshot()
  const first = hubs[0]
  const second = hubs[1]
  const markup = renderToStaticMarkup(
    <>
      <StatusLightBulb
        hub={first.hub}
        light={{ ...first.snapshot.light, on: true, h: 0, s: 100, v: 100 }}
      />
      <StatusLightBulb
        hub={second.hub}
        light={{ ...second.snapshot.light, on: true, h: 120, s: 100, v: 100 }}
      />
      <StatusLightBulb
        hub={second.hub}
        light={{ ...second.snapshot.light, on: false }}
      />
    </>
  )
  const schematics = [
    ...markup.matchAll(/<svg viewBox="0 0 112 112".*?<\/svg>/g),
  ].map(([svg]) => svg)
  expect(schematics).toHaveLength(3)

  const gradientIds = schematics.flatMap((svg) =>
    [...svg.matchAll(/<(?:radial|linear)Gradient id="([^"]+)"/g)].map(
      (match) => match[1]
    )
  )
  expect(gradientIds).toHaveLength(12)
  expect(new Set(gradientIds).size).toBe(gradientIds.length)

  for (const [index, svg] of schematics.entries()) {
    const ids = [
      ...svg.matchAll(/<(?:radial|linear)Gradient id="([^"]+)"/g),
    ].map((match) => match[1])
    const urls = [...svg.matchAll(/url\(#([^)]+)\)/g)].map((match) => match[1])
    if (index === 2) {
      // Off state uses only the unlit cap gradient
      expect(urls).toEqual([ids[3]])
    } else {
      // Lit state uses glow, ring, and lit cap gradients
      expect(urls).toEqual([ids[0], ids[1], ids[2]])
    }
  }
  expect(schematics[0]).toContain('stop-color="rgb(255 0 0)"')
  expect(schematics[1]).toContain('stop-color="rgb(0 255 0)"')
})

it("renders the gamepad panel with controller wake-up prompt, Drive button, and no storage jargon", async () => {
  await connectSimulatedHub(false)
  const { hubs } = getHubRegistrySnapshot()
  const markup = renderToStaticMarkup(
    <GamepadPanel hubs={hubs} devices={collectHubDevices(hubs)} />
  )

  expect(markup).toContain("Press any button on your controller")
  expect(markup).toContain(">Drive</button>")
  expect(markup).not.toContain('aria-label="Gamepad mode"')
  expect(markup).not.toContain("Stop motors")
  expect(markup).toContain("Add control")
  expect(markup).not.toContain("IndexedDB")
  expect(markup).not.toContain("In-memory")
})

it("connects icon buttons to descriptive tooltips", async () => {
  await connectSimulatedHub(false)
  const { hubs } = getHubRegistrySnapshot()
  const entry = hubs[0]
  const motor = collectHubDevices(hubs).motors[0]
  const markup = renderToStaticMarkup(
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
    [
      `Toggle ${entry.displayName} details`,
      "Collapse",
    ],
    [`More actions for ${entry.displayName}`, "More"],
    ["Toggle hub status light", "Toggle light"],
    [`Decrease motor ${motor.port} runAngle speed`, "Decrease speed"],
    [`Increase motor ${motor.port} runAngle speed`, "Increase speed"],
    [`Decrease motor ${motor.port} runAngle degrees`, "Decrease angle"],
    [`Increase motor ${motor.port} runAngle degrees`, "Increase angle"],
  ]) {
    const button = [...markup.matchAll(/<button\b[^>]*>.*?<\/button>/g)]
      .map(([tag]) => tag)
      .find((tag) => tag.includes(`aria-label="${label}"`))
    expect(button, label).toBeDefined()
    expect(button, label).toContain("<svg")
    const id = button?.match(/aria-describedby="([^"]+)"/)?.[1]
    expect(id, label).toBeTruthy()
    const tooltipStart = markup.indexOf(`id="${id}"`)
    expect(tooltipStart, label).toBeGreaterThanOrEqual(0)
    const tooltipEnd = markup.indexOf("</div>", tooltipStart)
    expect(markup.slice(tooltipStart, tooltipEnd), label).toContain(
      `>${tooltip}<`
    )
  }
})

it("does not add colored left borders to hub cards", async () => {
  await connectSimulatedHub(false)
  const { hubs } = getHubRegistrySnapshot()
  const markup = renderToStaticMarkup(
    <>
      <HubCard entry={hubs[0]} />
      <HubCard entry={hubs[0]} collapsible />
    </>
  )

  expect(markup).not.toContain("border-left")
})

it("renders links only for ports with connected motors or sensors", async () => {
  const snapshot = createInitialSnapshot("Test Hub", 0, 1, 0, [
    DEVICE_TYPE.MOTOR,
    DEVICE_TYPE.NONE,
    DEVICE_TYPE.FORCE_SENSOR,
    DEVICE_TYPE.UNKNOWN,
  ])
  const hubId = "ble+hub/1=="
  const markup = renderToStaticMarkup(
    <PortBayStrip hubId={hubId} snapshot={snapshot} />
  )

  const motorAnchor = getDeviceAnchorId(hubId, "A")
  const emptyAnchor = getDeviceAnchorId(hubId, "B")
  const forceAnchor = getDeviceAnchorId(hubId, "C")
  const unknownAnchor = getDeviceAnchorId(hubId, "D")

  expect(motorAnchor).toMatch(/^[A-Za-z0-9_-]+$/)
  expect(markup).toContain(`href="/motors-sensors#${motorAnchor}"`)
  expect(markup).toContain(`href="/motors-sensors#${forceAnchor}"`)
  expect(markup).not.toContain(emptyAnchor)
  expect(markup).not.toContain(unknownAnchor)

  // Disabled/empty ports are marked disabled with dashed styling, while active ports are solid links
  const disabledTiles = [...markup.matchAll(/<div[^>]*data-disabled=""[^>]*>/g)]
  expect(disabledTiles).toHaveLength(2)
  for (const [tile] of disabledTiles) {
    expect(tile).toContain("border-dashed")
  }
  const activeLinks = [...markup.matchAll(/<a\b[^>]*href="\/motors-sensors#[^"]*"[^>]*>/g)]
  expect(activeLinks).toHaveLength(2)
  for (const [link] of activeLinks) {
    expect(link).toContain("bg-card")
    expect(link).not.toContain("border-dashed")
  }

  // Port badge and visual schematic sit side-by-side spanning two lines before title + description
  expect(markup).toContain("size-8 shrink-0 items-center justify-center")
  expect(markup).toContain("size-6 shrink-0")

  await connectSimulatedHub(false)
  const { hubs } = getHubRegistrySnapshot()
  const devices = collectHubDevices(hubs)
  expect(
    findDeviceCategoryByAnchorId(devices, getDeviceAnchorId(hubs[0].id, "A"))
  ).toBe("motor")
  expect(
    findDeviceCategoryByAnchorId(devices, getDeviceAnchorId(hubs[0].id, "C"))
  ).toBe("sensor")
  expect(findDeviceCategoryByAnchorId(devices, "nonexistent")).toBeNull()
})
