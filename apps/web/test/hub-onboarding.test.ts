import { afterEach, describe, expect, it, vi } from "vitest"

import {
  detectWebBluetoothStatus,
  getConnectionProgressPercent,
  getConnectionSteps,
} from "../src/components/hub-onboarding"

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("hub-onboarding helpers", () => {
  it("marks pairing active before flash progress begins", () => {
    const steps = getConnectionSteps(false, null)
    expect(steps.map((s) => [s.id, s.status])).toEqual([
      ["pair", "active"],
      ["check", "pending"],
      ["upload", "pending"],
      ["start", "pending"],
    ])
    expect(steps[0]?.label).toBe("Select & pair via Bluetooth")
    expect(getConnectionProgressPercent(null)).toBe(15)
  })

  it("uses demo wording and tracks uploading byte progress", () => {
    const steps = getConnectionSteps(true, {
      phase: "uploading",
      bytesSent: 512,
      totalBytes: 1024,
      percent: 50,
    })
    expect(steps.map((s) => [s.id, s.status])).toEqual([
      ["pair", "done"],
      ["check", "done"],
      ["upload", "active"],
      ["start", "pending"],
    ])
    expect(steps[0]?.label).toBe("Start demo hub")
    expect(steps[2]?.detail).toBe("512 / 1,024 B")
    expect(
      getConnectionProgressPercent({
        phase: "uploading",
        bytesSent: 512,
        totalBytes: 1024,
        percent: 50,
      })
    ).toBe(68)
  })

  it("marks all steps done on ready phase", () => {
    const progress = {
      phase: "ready" as const,
      bytesSent: 1024,
      totalBytes: 1024,
      percent: 100,
    }
    const steps = getConnectionSteps(false, progress)
    expect(steps.every((s) => s.status === "done")).toBe(true)
    expect(getConnectionProgressPercent(progress)).toBe(100)
  })

  it("defaults to supported during SSR when window is undefined", () => {
    vi.stubGlobal("window", undefined)
    expect(detectWebBluetoothStatus()).toBe("supported")
  })
})
