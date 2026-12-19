interface QueuedWrite {
  execute: () => Promise<void>
  resolve: () => void
  reject: (reason: unknown) => void
}

/**
 * Serializes BLE GATT writes so strictly one writeValueWithResponse is in flight at a time.
 */
export class WriteQueue {
  private readonly queue: QueuedWrite[] = []
  private active = false

  get inFlight(): boolean {
    return this.active
  }

  get pendingCount(): number {
    return this.queue.length
  }

  enqueue(execute: () => Promise<void>): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      this.queue.push({ execute, resolve, reject })
      void this.drain()
    })
  }

  clear(reason: Error = new Error("Write queue cleared")): void {
    while (this.queue.length > 0) {
      const item = this.queue.shift()
      item?.reject(reason)
    }
  }

  private async drain(): Promise<void> {
    if (this.active) {
      return
    }
    this.active = true
    try {
      while (this.queue.length > 0) {
        const item = this.queue.shift()
        if (!item) {
          continue
        }
        try {
          await item.execute()
          item.resolve()
        } catch (error) {
          item.reject(error)
        }
      }
    } finally {
      this.active = false
    }
  }
}
