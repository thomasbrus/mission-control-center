import {
  RouterProvider,
  createMemoryHistory,
  createRouter,
} from "@tanstack/react-router"
import { render } from "@testing-library/react"
import type { ComponentType, ReactNode } from "react"

import { routeTree } from "../src/routeTree.gen"

export function renderApp(initialPath = "/") {
  ;(
    routeTree.options as {
      shellComponent?: ComponentType<{ children: ReactNode }>
    }
  ).shellComponent = ({ children }) => <>{children}</>

  const history = createMemoryHistory({
    initialEntries: [initialPath],
  })

  const router = createRouter({
    routeTree,
    history,
    defaultPreloadStaleTime: 0,
  })

  return {
    router,
    ...render(<RouterProvider router={router} />),
  }
}
