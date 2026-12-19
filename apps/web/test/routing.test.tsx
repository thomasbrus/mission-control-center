import { createMemoryHistory, createRouter } from "@tanstack/react-router"
import { screen, waitFor } from "@testing-library/react"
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
  await disconnectAllHubs()
  resetHubRegistryForTests()
})

it("renders onboarding at the setup route without a hub", async () => {
  renderApp("/setup")

  expect(
    await screen.findByRole("complementary", { name: "Workspace navigation" })
  ).toBeInTheDocument()
  expect(screen.getByText("Get started")).toBeInTheDocument()
  expect(screen.getByText("Connect Your Hub")).toBeInTheDocument()
  expect(
    screen.getByRole("button", { name: /Start Demo/i })
  ).toBeInTheDocument()
  expect(
    screen.queryByRole("navigation", { name: "Sections" })
  ).not.toBeInTheDocument()
})

it.each(["/", "/hubs", "/motors-sensors", "/console", "/gamepad"])(
  "redirects %s to setup without a hub",
  async (path) => {
    const router = createRouter({
      routeTree,
      isServer: false,
      origin: "http://pybricks-control-center.localhost:3000",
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
    origin: "http://pybricks-control-center.localhost:3000",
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
    origin: "http://pybricks-control-center.localhost:3000",
    history: createMemoryHistory({ initialEntries: ["/"] }),
  })
  await router.load()

  expect(router.state.location.pathname).toBe("/hubs")
})

it("reevaluates route guards when the hub registry changes", async () => {
  const router = createRouter({
    routeTree,
    isServer: false,
    origin: "http://pybricks-control-center.localhost:3000",
    history: createMemoryHistory({ initialEntries: ["/setup"] }),
  })
  await router.load()
  await connectSimulatedHub(false)
  await router.invalidate()
  expect(router.state.location.pathname).toBe("/hubs")

  const workspaceRouter = createRouter({
    routeTree,
    isServer: false,
    origin: "http://pybricks-control-center.localhost:3000",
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
    origin: "http://pybricks-control-center.localhost:3000",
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
    name: /Pybricks Control Center/i,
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
  ["/gamepad", "Press any button on your controller"],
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

    for (const href of ["/hubs", "/motors-sensors", "/console", "/gamepad"]) {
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
