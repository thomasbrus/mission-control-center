import { createFileRoute } from "@tanstack/react-router"

import { MotorsSensorsPage } from "../components/control-center"
import { requireHub } from "../lib/route-guards"

export const Route = createFileRoute("/motors-sensors")({
  beforeLoad: requireHub,
  component: MotorsSensorsPage,
})
