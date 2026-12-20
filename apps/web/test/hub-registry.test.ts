import { afterEach, describe, expect, it } from "vitest"
import { waitFor } from "@testing-library/react"

import {
  connectSimulatedHub,
  disconnectAllHubs,
  disconnectHub,
  dismissHub,
  getHubRegistrySnapshot,
  renameHub,
  resetHubRegistryForTests,
  startAllPrograms,
  stopAllPrograms,
  stopHubProgram,
} from "../src/lib/hub-registry"

describe("multi-hub registry", () => {
  afterEach(async () => {
    await disconnectAllHubs()
    resetHubRegistryForTests()
  })

  it("connects multiple simulated hubs with distinct IDs, colors, and names", async () => {
    await connectSimulatedHub(false)
    await connectSimulatedHub(false)

    const { hubs } = getHubRegistrySnapshot()
    expect(hubs).toHaveLength(2)
    expect(hubs[0]!.id).not.toBe(hubs[1]!.id)
    expect(hubs[0]!.color).not.toBe(hubs[1]!.color)
    expect(hubs[0]!.displayName).toBe("Demo Technic Hub")
    expect(hubs[1]!.displayName).toBe("Demo Crane Hub")
  })

  it("fills all six ports in every demo preset with live sensor telemetry", async () => {
    await connectSimulatedHub(false)
    await connectSimulatedHub(false)
    await connectSimulatedHub(false)

    await waitFor(() => {
      for (const { snapshot } of getHubRegistrySnapshot().hubs) {
        expect(Object.keys(snapshot.ports)).toEqual([
          "A",
          "B",
          "C",
          "D",
          "E",
          "F",
        ])
        expect(
          Object.values(snapshot.ultrasonicSensors)[0]!.distanceMm
        ).toBeGreaterThan(330)
        expect(
          Object.values(snapshot.colorDistanceSensors)[0]!.v
        ).toBeGreaterThan(0)
      }
      const [first, second] = getHubRegistrySnapshot().hubs
      expect(first!.snapshot.colorSensors.D!.v).toBeGreaterThan(0)
      expect(second!.snapshot.colorSensors.F!.v).toBeGreaterThan(0)
    })
  })

  it("supports renaming and clearing alias back to hardware name", async () => {
    await connectSimulatedHub(false)
    const id = getHubRegistrySnapshot().hubs[0]!.id

    renameHub(id, "Chassis")
    expect(getHubRegistrySnapshot().hubs[0]!.displayName).toBe("Chassis")
    expect(getHubRegistrySnapshot().hubs[0]!.alias).toBe("Chassis")

    renameHub(id, "   ")
    expect(getHubRegistrySnapshot().hubs[0]!.displayName).toBe(
      "Demo Technic Hub"
    )
    expect(getHubRegistrySnapshot().hubs[0]!.alias).toBeNull()
  })

  it("supports per-hub stop/start and global stopAll/startAll", async () => {
    await connectSimulatedHub(false)
    await connectSimulatedHub(false)

    const [first, second] = getHubRegistrySnapshot().hubs
    await stopHubProgram(first!.id)
    expect(getHubRegistrySnapshot().hubs[0]!.snapshot.programRunning).toBe(
      false
    )
    expect(getHubRegistrySnapshot().hubs[1]!.snapshot.programRunning).toBe(true)

    await stopAllPrograms()
    expect(getHubRegistrySnapshot().hubs[0]!.snapshot.programRunning).toBe(
      false
    )
    expect(getHubRegistrySnapshot().hubs[1]!.snapshot.programRunning).toBe(
      false
    )

    await startAllPrograms()
    expect(getHubRegistrySnapshot().hubs[0]!.snapshot.programRunning).toBe(true)
    expect(getHubRegistrySnapshot().hubs[1]!.snapshot.programRunning).toBe(true)
    expect(second!.id).toBeTruthy()
  })

  it("removes only the disconnected hub on explicit disconnect", async () => {
    await connectSimulatedHub(false)
    await connectSimulatedHub(false)

    const firstId = getHubRegistrySnapshot().hubs[0]!.id
    const secondId = getHubRegistrySnapshot().hubs[1]!.id

    await disconnectHub(firstId)
    const remaining = getHubRegistrySnapshot().hubs
    expect(remaining).toHaveLength(1)
    expect(remaining[0]!.id).toBe(secondId)
  })

  it("keeps hub visible on unexpected disconnect and removes on dismiss", async () => {
    await connectSimulatedHub(false)
    await connectSimulatedHub(false)

    const [first, second] = getHubRegistrySnapshot().hubs
    await first!.hub.disconnect()

    const afterDrop = getHubRegistrySnapshot().hubs
    expect(afterDrop).toHaveLength(2)
    expect(afterDrop[0]!.snapshot.connectionState).toBe("disconnected")
    expect(afterDrop[1]!.snapshot.connectionState).toBe("connected")

    dismissHub(first!.id)
    const afterDismiss = getHubRegistrySnapshot().hubs
    expect(afterDismiss).toHaveLength(1)
    expect(afterDismiss[0]!.id).toBe(second!.id)
  })

  it("clears all hubs once every hub has lost its connection", async () => {
    await connectSimulatedHub(false)
    await connectSimulatedHub(false)

    const [first, second] = getHubRegistrySnapshot().hubs
    await first!.hub.disconnect()
    expect(getHubRegistrySnapshot().hubs).toHaveLength(2)

    await second!.hub.disconnect()
    expect(getHubRegistrySnapshot().hubs).toHaveLength(0)
  })

  it("clears lost hubs when the last connected hub is disconnected", async () => {
    await connectSimulatedHub(false)
    await connectSimulatedHub(false)

    const [first, second] = getHubRegistrySnapshot().hubs
    await first!.hub.disconnect()
    await disconnectHub(second!.id)
    expect(getHubRegistrySnapshot().hubs).toHaveLength(0)
  })
})
