import { createMemoryHistory, createRouter } from "@tanstack/react-router"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it } from "vitest"

import { getDeviceAnchorId } from "../src/lib/device-anchor"
import {
  connectSimulatedHub,
  disconnectAllHubs,
  disconnectHub,
  getHubRegistrySnapshot,
  resetHubRegistryForTests,
} from "../src/lib/hub-registry"
import { routeTree } from "../src/routeTree.gen"
import { renderApp } from "./render"

afterEach(async () => {
  Reflect.deleteProperty(navigator, "getGamepads")
  await disconnectAllHubs()
  resetHubRegistryForTests()
})

it("renders onboarding at the setup route without a hub", async () => {
  renderApp("/setup")

  expect(
    await screen.findByRole("complementary", { name: "Workspace navigation" })
  ).toBeInTheDocument()
  expect(
    screen.getByRole("link", { name: /Mission Control Center/i })
  ).toBeInTheDocument()
  expect(screen.getByText("Get started")).toBeInTheDocument()
  expect(
    screen.getByRole("heading", { level: 2, name: "Mission Control Center" })
  ).toBeInTheDocument()
  expect(
    screen.getByText(
      /Connect LEGO hubs running Pybricks to control motors, monitor live sensor telemetry, and drive your creation from your browser\./
    )
  ).toBeInTheDocument()
  expect(screen.getByText("Connect Your Hub")).toBeInTheDocument()
  const skipUploadCheckbox = screen.getByRole("checkbox", {
    name: "I already have the required control program on my hub.",
  })
  expect(skipUploadCheckbox).not.toBeChecked()
  expect(
    screen.getByRole("button", { name: /Start Demo/i })
  ).toBeInTheDocument()
  const hardware = screen.getByRole("table", { name: "Supported Hardware" })
  expect(within(hardware).getByRole("row", { name: /Hubs/ })).toHaveTextContent(
    /Technic Hub.*Robot Inventor Hub.*SPIKE Prime Hub/
  )
  expect(
    within(hardware).getByRole("row", { name: /Motors/ })
  ).toHaveTextContent("Motors with rotation sensors")
  expect(
    within(hardware).getByRole("row", { name: /Sensors/ })
  ).toHaveTextContent(
    /Color and Distance Sensor.*Color Sensor.*Ultrasonic Sensor.*Force Sensor/
  )
  expect(
    within(hardware).getByRole("row", { name: /Firmware/ })
  ).toHaveTextContent("Pybricks v4.1 (beta)")
  expect(
    screen.queryByRole("navigation", { name: "Sections" })
  ).not.toBeInTheDocument()
})

it.each(["/", "/hubs", "/motors-sensors", "/console", "/controls"])(
  "redirects %s to setup without a hub",
  async (path) => {
    const router = createRouter({
      routeTree,
      isServer: false,
      origin: "http://mission-control-center.localhost:3000",
      history: createMemoryHistory({ initialEntries: [path] }),
    })
    await router.load()

    expect(router.state.location.pathname).toBe("/setup")
  }
)

it("redirects setup to the workspace when a hub is present", async () => {
  await connectSimulatedHub(false)
  const router = createRouter({
    routeTree,
    isServer: false,
    origin: "http://mission-control-center.localhost:3000",
    history: createMemoryHistory({ initialEntries: ["/setup"] }),
  })
  await router.load()

  expect(router.state.location.pathname).toBe("/hubs")
})

it("redirects the root to the workspace when a hub is present", async () => {
  await connectSimulatedHub(false)
  const router = createRouter({
    routeTree,
    isServer: false,
    origin: "http://mission-control-center.localhost:3000",
    history: createMemoryHistory({ initialEntries: ["/"] }),
  })
  await router.load()

  expect(router.state.location.pathname).toBe("/hubs")
})

it("reevaluates route guards when the hub registry changes", async () => {
  const router = createRouter({
    routeTree,
    isServer: false,
    origin: "http://mission-control-center.localhost:3000",
    history: createMemoryHistory({ initialEntries: ["/setup"] }),
  })
  await router.load()
  await connectSimulatedHub(false)
  await router.invalidate()
  expect(router.state.location.pathname).toBe("/hubs")

  const workspaceRouter = createRouter({
    routeTree,
    isServer: false,
    origin: "http://mission-control-center.localhost:3000",
    history: createMemoryHistory({ initialEntries: ["/console"] }),
  })
  await workspaceRouter.load()
  await disconnectAllHubs()
  await workspaceRouter.invalidate()
  expect(workspaceRouter.state.location.pathname).toBe("/setup")
})

it("stays in the workspace while another hub remains", async () => {
  await connectSimulatedHub(false)
  await connectSimulatedHub(false)
  const router = createRouter({
    routeTree,
    isServer: false,
    origin: "http://mission-control-center.localhost:3000",
    history: createMemoryHistory({ initialEntries: ["/console"] }),
  })
  await router.load()
  await disconnectHub(getHubRegistrySnapshot().hubs[0]!.id)
  await router.invalidate()

  expect(router.state.location.pathname).toBe("/console")
})

it("links the sidebar branding to the root path", async () => {
  await connectSimulatedHub(false)
  renderApp("/hubs")

  const brandLink = await screen.findByRole("link", {
    name: /Mission Control Center/i,
  })
  expect(brandLink).toHaveAttribute("href", "/")
  expect(
    screen.getByRole("complementary", { name: "Workspace navigation" })
  ).toBeInTheDocument()
})

it.each([
  ["/hubs", "Demo Technic Hub"],
  ["/motors-sensors", "All Motors & Sensors"],
  ["/console", "Demo Technic Hub Console"],
  ["/controls", "Press any button on your controller"],
])(
  "renders the %s route and marks its sidebar link active",
  async (path, content) => {
    await connectSimulatedHub(false)
    renderApp(path)

    expect(
      await screen.findByText(
        new RegExp(content.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      )
    ).toBeInTheDocument()

    const links = screen.getAllByRole("link")
    const activeLink = links.find((link) => link.getAttribute("href") === path)
    expect(activeLink).toHaveAttribute("aria-current", "page")

    for (const href of ["/hubs", "/motors-sensors", "/console", "/controls"]) {
      expect(
        links.some((link) => link.getAttribute("href") === href),
        href
      ).toBe(true)
    }
  }
)

it("navigates between workspace sections when clicking sidebar links", async () => {
  const user = userEvent.setup()
  await connectSimulatedHub(false)
  const { router } = renderApp("/hubs")

  const consoleLink = await screen.findByRole("link", { name: /Console/i })
  await user.click(consoleLink)

  await waitFor(() => {
    expect(router.state.location.pathname).toBe("/console")
  })
  expect(
    await screen.findByText("Demo Technic Hub Console")
  ).toBeInTheDocument()
})

it("links hub card motors and sensors to matching cards on /motors-sensors", async () => {
  await connectSimulatedHub(false)
  await connectSimulatedHub(false)
  const { hubs } = getHubRegistrySnapshot()

  const hubsView = renderApp("/hubs")
  await screen.findByText("Demo Technic Hub")
  const hubsLinks = Array.from(hubsView.container.querySelectorAll("a")).map(
    (link) => link.getAttribute("href")
  )
  hubsView.unmount()

  const devicesView = renderApp(
    `/motors-sensors#${getDeviceAnchorId(hubs[0]!.id, "C")}`
  )
  await screen.findByText("All Motors & Sensors")

  const devicesLink = screen
    .getAllByRole("link")
    .find((link) => link.getAttribute("href") === "/motors-sensors")
  expect(devicesLink).toHaveAttribute("aria-current", "page")

  const anchorIds = new Set<string>()
  for (const hub of hubs) {
    for (const port of ["A", "B", "C", "D"] as const) {
      const anchorId = getDeviceAnchorId(hub.id, port)
      anchorIds.add(anchorId)
      expect(hubsLinks).toContain(`/motors-sensors#${anchorId}`)
      expect(
        devicesView.container.querySelector(`#${CSS.escape(anchorId)}`)
      ).not.toBeNull()
    }
  }
  expect(anchorIds.size).toBe(8)
})

it("keeps driving with a controller while viewing other sections", async () => {
  const user = userEvent.setup()
  const gamepad = {
    index: 0,
    id: "Test Controller",
    mapping: "standard",
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  }
  Object.defineProperty(navigator, "getGamepads", {
    configurable: true,
    value: () => [gamepad],
  })
  await connectSimulatedHub(false)
  const { router } = renderApp("/controls")

  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Drive" })).toBeEnabled()
  )
  await user.click(screen.getByRole("button", { name: "Drive" }))
  expect(screen.getByRole("button", { name: "Drive" })).toBeDisabled()
  expect(
    screen.getByRole("button", { name: "Stop driving" })
  ).toBeInTheDocument()

  await user.click(screen.getByRole("link", { name: /Motors & Sensors/i }))
  await waitFor(() => {
    expect(router.state.location.pathname).toBe("/motors-sensors")
  })

  expect(screen.queryByRole("button", { name: "Stop" })).not.toBeInTheDocument()
  await user.click(screen.getByRole("button", { name: "Stop driving" }))
  expect(
    screen.queryByRole("button", { name: "Stop driving" })
  ).not.toBeInTheDocument()
  expect(screen.getByRole("button", { name: "Stop" })).toBeInTheDocument()

  await user.click(screen.getByRole("link", { name: /Controls/i }))
  expect(await screen.findByRole("button", { name: "Drive" })).toBeEnabled()
})

it.each([
  ["/setup", false, "Get started | Mission Control Center"],
  ["/hubs", true, "Hubs | Mission Control Center"],
  ["/motors-sensors", true, "Motors & Sensors | Mission Control Center"],
  ["/controls", true, "Controls | Mission Control Center"],
  ["/console", true, "Console | Mission Control Center"],
])("sets route head title for %s", async (path, needsHub, expectedTitle) => {
  if (needsHub) {
    await connectSimulatedHub(false)
  }
  const router = createRouter({
    routeTree,
    isServer: false,
    origin: "http://mission-control-center.localhost:3000",
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  await router.load()

  const titles = router.state.matches.flatMap((match) =>
    (match.meta ?? [])
      .filter(
        (entry): entry is { title: string } =>
          entry != null && "title" in entry && typeof entry.title === "string"
      )
      .map((entry) => entry.title)
  )
  expect(titles.at(-1)).toBe(expectedTitle)
})

it("stops and disconnects all hubs from the header", async () => {
  const user = userEvent.setup()
  await connectSimulatedHub(false)
  const { router } = renderApp("/hubs")

  const header = within(await screen.findByRole("banner"))
  expect(
    header.queryByRole("button", { name: "Disconnect" })
  ).not.toBeInTheDocument()
  await user.click(header.getByRole("button", { name: "Stop" }))

  await waitFor(() => {
    expect(getHubRegistrySnapshot().hubs).toHaveLength(0)
    expect(router.state.location.pathname).toBe("/setup")
  })
})
