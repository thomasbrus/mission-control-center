import { createFileRoute } from "@tanstack/react-router"

import { ControlsPage } from "../components/control-center"
import { requireHub } from "../lib/route-guards"

export const Route = createFileRoute("/controls")({
  beforeLoad: requireHub,
  component: ControlsPage,
})
