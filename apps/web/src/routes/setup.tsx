import { createFileRoute } from "@tanstack/react-router"

import { HubOnboarding } from "../components/hub-onboarding"
import {
  connectRealHub,
  connectSimulatedHub,
  useHubRegistry,
} from "../lib/hub-registry"
import { requireSetup } from "../lib/route-guards"

export const Route = createFileRoute("/setup")({
  beforeLoad: requireSetup,
  component: SetupPage,
})

function SetupPage() {
  const { connecting, connectingMode, flashProgress } = useHubRegistry()

  return (
    <HubOnboarding
      connecting={connecting}
      isSimulated={connectingMode === "simulated"}
      flashProgress={flashProgress}
      onConnectReal={() => void connectRealHub()}
      onConnectSimulated={() => void connectSimulatedHub(true)}
    />
  )
}
