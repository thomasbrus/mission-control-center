import { createFileRoute } from "@tanstack/react-router"

import { HubsPage } from "../components/control-center"
import { requireHub } from "../lib/route-guards"

export const Route = createFileRoute("/hubs")({
  beforeLoad: requireHub,
  component: HubsPage,
})
