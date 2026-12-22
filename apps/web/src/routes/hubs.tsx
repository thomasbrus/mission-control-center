import { createFileRoute } from "@tanstack/react-router"

import { HubsPage } from "../components/control-center"
import { requireHub } from "../lib/route-guards"
import { m } from "../paraglide/messages"

export const Route = createFileRoute("/hubs")({
  beforeLoad: requireHub,
  head: () => ({
    meta: [
      {
        title: m.app_page_title({
          page: m.nav_hubs(),
          app: m.app_name(),
        }),
      },
    ],
  }),
  component: HubsPage,
})
