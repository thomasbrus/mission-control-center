import { createFileRoute } from "@tanstack/react-router"

import { ConsolePage } from "../components/control-center"
import { requireHub } from "../lib/route-guards"

export const Route = createFileRoute("/console")({
  beforeLoad: requireHub,
  component: ConsolePage,
})
