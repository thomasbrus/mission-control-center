import { createFileRoute } from "@tanstack/react-router"

import { MotorsSensorsPage } from "../components/control-center"
import { requireHub } from "../lib/route-guards"
import { m } from "../paraglide/messages"

export const Route = createFileRoute("/motors-sensors")({
  beforeLoad: requireHub,
  head: () => ({
    meta: [
      {
        title: m.app_page_title({
          page: m.nav_motors_sensors(),
          app: m.app_name(),
        }),
      },
    ],
  }),
  component: MotorsSensorsPage,
})
