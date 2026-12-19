import { redirect } from "@tanstack/react-router"

import { getHubRegistrySnapshot } from "./hub-registry"

export function requireHub() {
  if (getHubRegistrySnapshot().hubs.length === 0) {
    throw redirect({ to: "/setup", replace: true })
  }
}

export function requireSetup() {
  if (getHubRegistrySnapshot().hubs.length > 0) {
    throw redirect({ to: "/hubs", replace: true })
  }
}
