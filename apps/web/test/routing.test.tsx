import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import { renderToString } from "react-dom/server"
import { afterEach, expect, it, vi } from "vitest"

import {
  connectSimulatedHub,
  disconnectAllHubs,
  disconnectHub,
  getHubRegistrySnapshot,
  resetHubRegistryForTests,
} from "../src/lib/hub-registry"
import { getDeviceAnchorId } from "../src/lib/device-anchor"
import type * as HubRegistry from "../src/lib/hub-registry"
import { routeTree } from "../src/routeTree.gen"

vi.mock("@workspace/ui/globals.css?url", () => ({ default: "/styles.css" }))

vi.mock("../src/lib/hub-registry", async (importOriginal) => {
  const actual = await importOriginal<typeof HubRegistry>()
  return { ...actual, useHubRegistry: actual.getHubRegistrySnapshot }
})

afterEach(async () => {
  await disconnectAllHubs()
  resetHubRegistryForTests()
})

it("renders onboarding at the setup route without a hub", async () => {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/setup"] }),
  })
  await router.load()
  const markup = renderToString(<RouterProvider router={router} />)

  expect(markup).toContain('aria-label="Workspace navigation"')
  expect(markup).toContain("Get started")
  expect(markup).toContain("Connect Your Hub")
  expect(markup).toContain("Start Demo")
  expect(markup).not.toContain('aria-label="Sections"')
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
  await disconnectHub(getHubRegistrySnapshot().hubs[0].id)
  await router.invalidate()

  expect(router.state.location.pathname).toBe("/console")
})

it("links the sidebar branding to the root path", async () => {
  await connectSimulatedHub(false)
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/hubs"] }),
  })
  await router.load()
  const markup = renderToString(<RouterProvider router={router} />)

  expect(markup).toMatch(/href="\/"[^>]*>.*?Pybricks Control Center/)
  expect(markup).toContain('aria-label="Workspace navigation"')
})

it.each([
  ["/hubs", "Demo Technic Hub"],
  ["/motors-sensors", "All Motors &amp; Sensors"],
  ["/console", "Demo Technic Hub Console"],
  ["/gamepad", "Press any button on your controller"],
])(
  "renders the %s route and marks its sidebar link active",
  async (path, content) => {
    await connectSimulatedHub(false)
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: [path] }),
    })
    await router.load()
    const markup = renderToString(<RouterProvider router={router} />)

    expect(markup).toContain(content)
    expect(markup).toMatch(new RegExp(`href="${path}"[^>]*aria-current="page"`))
    for (const href of ["/hubs", "/motors-sensors", "/console", "/gamepad"]) {
      expect(markup).toContain(`href="${href}"`)
    }
  }
)

it("links hub card motors and sensors to matching cards on /motors-sensors", async () => {
  await connectSimulatedHub(false)
  await connectSimulatedHub(false)
  const { hubs } = getHubRegistrySnapshot()

  const hubsRouter = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/hubs"] }),
  })
  await hubsRouter.load()
  const hubsMarkup = renderToString(<RouterProvider router={hubsRouter} />)

  const devicesRouter = createRouter({
    routeTree,
    history: createMemoryHistory({
      initialEntries: [
        `/motors-sensors#${getDeviceAnchorId(hubs[0].id, "C")}`,
      ],
    }),
  })
  await devicesRouter.load()
  const devicesMarkup = renderToString(
    <RouterProvider router={devicesRouter} />
  )

  expect(devicesMarkup).toMatch(
    /href="\/motors-sensors"[^>]*aria-current="page"/
  )

  const anchorIds = new Set<string>()
  for (const hub of hubs) {
    for (const port of ["A", "B", "C", "D"] as const) {
      const anchorId = getDeviceAnchorId(hub.id, port)
      anchorIds.add(anchorId)
      expect(hubsMarkup).toContain(`href="/motors-sensors#${anchorId}"`)
      expect(devicesMarkup).toContain(`id="${anchorId}"`)
    }
  }
  expect(anchorIds.size).toBe(8)
})
