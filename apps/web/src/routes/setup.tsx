import { createFileRoute } from "@tanstack/react-router"

import { HubOnboarding } from "../components/hub-onboarding"
import {
  connectRealHub,
  connectSimulatedHub,
  useHubRegistry,
} from "../lib/hub-registry"
import { requireSetup } from "../lib/route-guards"
import { m } from "../paraglide/messages"

export const Route = createFileRoute("/setup")({
  beforeLoad: requireSetup,
  head: () => ({
    meta: [
      {
        title: m.app_page_title({
          page: m.nav_header_get_started(),
          app: m.app_name(),
        }),
      },
    ],
  }),
  component: SetupPage,
})

function SetupPage() {
  const { connecting, connectingMode, flashProgress } = useHubRegistry()

  return (
    <HubOnboarding
      connecting={connecting}
      isSimulated={connectingMode === "simulated"}
      flashProgress={flashProgress}
      onConnectReal={(options) => void connectRealHub(options)}
      onConnectSimulated={() => void connectSimulatedHub(true)}
    />
  )
}
