import { createFileRoute } from "@tanstack/react-router"

import { GamepadPage } from "../components/control-center"
import { requireHub } from "../lib/route-guards"

export const Route = createFileRoute("/gamepad")({
  beforeLoad: requireHub,
  component: GamepadPage,
})
