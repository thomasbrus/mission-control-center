import { describe, expect, it } from "vitest"
import { MockTransport, WriteQueue } from "../src/transport"

describe("WriteQueue", () => {
  it("serializes writes so only one write is in flight at a time", async () => {
    const queue = new WriteQueue()
    let active = 0
    let maxConcurrent = 0
    const order: number[] = []

    const tasks = [1, 2, 3, 4].map((id) =>
      queue.enqueue(async () => {
        active++
        maxConcurrent = Math.max(maxConcurrent, active)
        await new Promise((r) => setTimeout(r, 5))
        order.push(id)
        active--
      })
    )

    await Promise.all(tasks)
    expect(maxConcurrent).toBe(1)
    expect(order).toEqual([1, 2, 3, 4])
  })

  it("rejects queued writes when cleared", async () => {
    const queue = new WriteQueue()
    let releaseFirst!: () => void
    const first = queue.enqueue(
      () =>
        new Promise<void>((resolve) => {
          releaseFirst = resolve
        })
    )
    const second = queue.enqueue(async () => {})
    queue.clear(new Error("disconnected"))

    await expect(second).rejects.toThrow("disconnected")
    releaseFirst()
    await first
  })
})

describe("MockTransport", () => {
  it("tracks writes, delivers notifications, and fires disconnect listeners", async () => {
    const transport = new MockTransport({ name: "Test Hub", maxWriteSize: 128 })
    await transport.connect()
    expect(transport.connected).toBe(true)

    const received: Uint8Array[] = []
    const unsubNotif = transport.onNotification((d) => received.push(d))
    let disconnected = false
    const unsubDisc = transport.onDisconnect(() => {
      disconnected = true
    })

    await transport.writeControl(new Uint8Array([0x01, 0x02]))
    expect(transport.writes).toHaveLength(1)
    expect(Array.from(transport.writes[0]!)).toEqual([0x01, 0x02])

    transport.emitNotification(new Uint8Array([0x02, 0x01]))
    expect(received).toHaveLength(1)
    expect(Array.from(received[0]!)).toEqual([0x02, 0x01])

    transport.simulateDisconnect()
    expect(transport.connected).toBe(false)
    expect(disconnected).toBe(true)

    unsubNotif()
    unsubDisc()
  })
})
