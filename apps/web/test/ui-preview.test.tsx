import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, expect, it } from "vitest"

import { collectHubDevices } from "../src/components/device-grids"
import { GamepadPanel } from "../src/components/gamepad-panel"
import { HubConsolePanel } from "../src/components/hub-console-panel"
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

it("labels the gamepad mapping preview without enabling device controls", async () => {
  await connectSimulatedHub(false)
  const { hubs } = getHubRegistrySnapshot()
  const markup = renderToStaticMarkup(
    <GamepadPanel devices={collectHubDevices(hubs)} />
  )

  expect(markup).toContain("does not connect a gamepad or control devices")
  expect(markup).toContain('aria-label="Gamepad control 1"')
  expect(markup).toContain('aria-label="Motor or sensor 1"')
  expect(markup).toContain("Mappings are temporary")
})
