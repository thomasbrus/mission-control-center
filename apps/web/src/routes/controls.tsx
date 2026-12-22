import { createFileRoute } from "@tanstack/react-router"

import { ControlsPage } from "../components/control-center"
import { requireHub } from "../lib/route-guards"
import { m } from "../paraglide/messages"

export const Route = createFileRoute("/controls")({
  beforeLoad: requireHub,
  head: () => ({
    meta: [
      {
        title: m.app_page_title({
          page: m.nav_controls(),
          app: m.app_name(),
        }),
      },
    ],
  }),
  component: ControlsPage,
})
