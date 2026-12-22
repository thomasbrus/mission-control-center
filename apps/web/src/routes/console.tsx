import { createFileRoute } from "@tanstack/react-router"

import { ConsolePage } from "../components/control-center"
import { requireHub } from "../lib/route-guards"
import { m } from "../paraglide/messages"

export const Route = createFileRoute("/console")({
  beforeLoad: requireHub,
  head: () => ({
    meta: [
      {
        title: m.app_page_title({
          page: m.nav_console(),
          app: m.app_name(),
        }),
      },
    ],
  }),
  component: ConsolePage,
})
