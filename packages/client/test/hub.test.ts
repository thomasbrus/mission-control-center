import { readdirSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import {
  HubCommandCancelledError,
  connectHub,
  createSimulatedTransport,
  type FlashProgress,
} from "../src"

describe("connectHub end-to-end", () => {
  it("connects via fast path when hub runtime hash matches", async () => {
    const progressEvents: FlashProgress[] = []
    const transport = createSimulatedTransport({
      requireFlash: false,
      writeLatencyMs: 0,
    })

    const hub = await connectHub({
      transport,
      onFlashProgress: (p) => progressEvents.push(p),
    })

    expect(hub.snapshot.connectionState).toBe("connected")
    expect(hub.snapshot.flashedOnConnect).toBe(false)
    expect(progressEvents.map((p) => p.phase)).toEqual(["checking", "ready"])

    const motorA = hub.motor("A")
    expect(motorA.port).toBe("A")
    expect(() => hub.motor("C")).toThrow(/No Motor detected on port C/)

    // Flexible delivery on light & motor
    hub.light.on({ h: 200, s: 100, v: 100 })
    await hub.light.on({ h: 120, s: 100, v: 100 }, { delivery: "queued" })
    expect(hub.snapshot.light).toEqual({ on: true, h: 120, s: 100, v: 100 })

    // Strict queued RPC runAngle resolves on DONE
    const ack = await motorA.runAngle(900, 90)
    expect(ack.status).toBe(1) // DONE

    // Reset angle
    await motorA.resetAngle(0)
    await new Promise((r) => setTimeout(r, 80))
    expect(motorA.angle).toBe(0)

    await hub.disconnect()
    expect(hub.snapshot.connectionState).toBe("disconnected")
  })

  it("auto-flashes runtime when hash mismatches and emits upload progress", async () => {
    const progressEvents: FlashProgress[] = []
    const transport = createSimulatedTransport({
      requireFlash: true,
      writeLatencyMs: 0,
      maxWriteSize: 256,
    })

    const hub = await connectHub({
      transport,
      helloTimeoutMs: 200,
      onFlashProgress: (p) => progressEvents.push(p),
    })

    expect(hub.snapshot.flashedOnConnect).toBe(true)
    expect(progressEvents.some((p) => p.phase === "stopping")).toBe(true)
    expect(progressEvents.some((p) => p.phase === "uploading")).toBe(true)
    expect(progressEvents.at(-1)?.phase).toBe("ready")
    expect(progressEvents.at(-1)?.percent).toBe(100)

    await hub.disconnect()
  })

  it("preempts an in-progress runAngle when stop() is issued on the same port", async () => {
    const transport = createSimulatedTransport({
      requireFlash: false,
      writeLatencyMs: 0,
    })
    const hub = await connectHub({ transport })
    const motorA = hub.motor("A")

    const movePromise = motorA.runAngle(200, 3600)
    await new Promise((r) => setTimeout(r, 30))
    await motorA.stop("brake")

    await expect(movePromise).rejects.toBeInstanceOf(HubCommandCancelledError)
    await hub.disconnect()
  })
})

describe("packages/client architecture boundaries", () => {
  const srcRoot = resolve(__dirname, "../src")

  function readLayerFiles(layer: string): string[] {
    const dir = resolve(srcRoot, layer)
    return readdirSync(dir)
      .filter((f) => f.endsWith(".ts"))
      .map((f) => readFileSync(resolve(dir, f), "utf8"))
  }

  it("enforces one-way layer imports: transport -> ble -> protocol -> devices", () => {
    for (const content of readLayerFiles("transport")) {
      expect(content).not.toMatch(/from\s+["']\.\.\/(ble|protocol|devices)/)
      expect(content).not.toMatch(/from\s+["']react/)
    }
    for (const content of readLayerFiles("ble")) {
      expect(content).not.toMatch(/from\s+["']\.\.\/(protocol|devices)/)
      expect(content).not.toMatch(/from\s+["']react/)
    }
    for (const content of readLayerFiles("protocol")) {
      expect(content).not.toMatch(/from\s+["']\.\.\/devices/)
      expect(content).not.toMatch(/from\s+["']react/)
    }
    for (const content of readLayerFiles("devices")) {
      expect(content).not.toMatch(/from\s+["']react/)
    }
  })
})
