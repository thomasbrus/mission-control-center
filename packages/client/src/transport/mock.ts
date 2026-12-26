import type {
  BleTransport,
  DisconnectListener,
  NotificationListener,
} from "./types"
import { WriteQueue } from "./write-queue"

export interface MockTransportOptions {
  deviceId?: string
  name?: string
  connectLatencyMs?: number
  writeLatencyMs?: number
  maxWriteSize?: number
  capabilityFlags?: number
  maxUserProgramSize?: number
  numOfSlots?: number
  pnpId?: Uint8Array
  onWrite?: (data: Uint8Array, transport: MockTransport) => void | Promise<void>
}

function encodeCapabilities(
  maxWriteSize: number,
  flags: number,
  maxUserProgramSize: number,
  numOfSlots: number
): Uint8Array {
  const buf = new ArrayBuffer(11)
  const view = new DataView(buf)
  view.setUint16(0, maxWriteSize, true)
  view.setUint32(2, flags, true)
  view.setUint32(6, maxUserProgramSize, true)
  view.setUint8(10, numOfSlots)
  return new Uint8Array(buf)
}

function defaultPnpId(): Uint8Array {
  // Vendor ID source = 0x01 (Bluetooth SIG), LEGO vendor ID = 0x0397, product = 0x0080 (Technic Hub), version = 0x0100
  const buf = new ArrayBuffer(7)
  const view = new DataView(buf)
  view.setUint8(0, 0x01)
  view.setUint16(1, 0x0397, true)
  view.setUint16(3, 0x0080, true)
  view.setUint16(5, 0x0100, true)
  return new Uint8Array(buf)
}

export class MockTransport implements BleTransport {
  readonly deviceId?: string
  readonly name: string
  readonly writes: Uint8Array[] = []

  private isConnected = false
  private readonly writeQueue = new WriteQueue()
  private readonly notificationListeners = new Set<NotificationListener>()
  private readonly disconnectListeners = new Set<DisconnectListener>()
  private readonly capabilitiesBytes: Uint8Array
  private readonly pnpIdBytes: Uint8Array
  private readonly connectLatencyMs: number
  private writeLatencyMs: number
  private onWriteHandler?: (
    data: Uint8Array,
    transport: MockTransport
  ) => void | Promise<void>

  constructor(options: MockTransportOptions = {}) {
    this.deviceId = options.deviceId
    this.name = options.name ?? "Mock Pybricks Hub"
    this.connectLatencyMs = options.connectLatencyMs ?? 0
    this.writeLatencyMs = options.writeLatencyMs ?? 0
    this.capabilitiesBytes = encodeCapabilities(
      options.maxWriteSize ?? 512,
      options.capabilityFlags ?? 0x03,
      options.maxUserProgramSize ?? 65536,
      options.numOfSlots ?? 1
    )
    this.pnpIdBytes = options.pnpId ?? defaultPnpId()
    this.onWriteHandler = options.onWrite
  }

  get connected(): boolean {
    return this.isConnected
  }

  get inFlightWrites(): boolean {
    return this.writeQueue.inFlight
  }

  get pendingWriteCount(): number {
    return this.writeQueue.pendingCount
  }

  setWriteLatency(ms: number): void {
    this.writeLatencyMs = ms
  }

  setOnWrite(
    handler:
      | ((data: Uint8Array, transport: MockTransport) => void | Promise<void>)
      | undefined
  ): void {
    this.onWriteHandler = handler
  }

  async connect(): Promise<void> {
    if (this.connectLatencyMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.connectLatencyMs))
    }
    this.isConnected = true
  }

  async disconnect(): Promise<void> {
    if (!this.isConnected) {
      return
    }
    this.isConnected = false
    this.writeQueue.clear(new Error("Mock transport disconnected"))
    for (const listener of this.disconnectListeners) {
      listener()
    }
  }

  simulateDisconnect(): void {
    if (!this.isConnected) {
      return
    }
    this.isConnected = false
    this.writeQueue.clear(new Error("Simulated BLE disconnect"))
    for (const listener of this.disconnectListeners) {
      listener()
    }
  }

  async readPnpId(): Promise<Uint8Array | null> {
    return new Uint8Array(this.pnpIdBytes)
  }

  async readCapabilities(): Promise<Uint8Array | null> {
    return new Uint8Array(this.capabilitiesBytes)
  }

  writeControl(data: Uint8Array): Promise<void> {
    const copy = new Uint8Array(data)
    return this.writeQueue.enqueue(async () => {
      if (!this.isConnected) {
        throw new Error("Cannot write: mock transport is not connected.")
      }
      if (this.writeLatencyMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, this.writeLatencyMs))
      }
      if (!this.isConnected) {
        throw new Error("Write aborted: mock transport disconnected.")
      }
      this.writes.push(copy)
      if (this.onWriteHandler) {
        await this.onWriteHandler(copy, this)
      }
    })
  }

  emitNotification(data: Uint8Array): void {
    const copy = new Uint8Array(data)
    for (const listener of this.notificationListeners) {
      listener(copy)
    }
  }

  onNotification(listener: NotificationListener): () => void {
    this.notificationListeners.add(listener)
    return () => {
      this.notificationListeners.delete(listener)
    }
  }

  onDisconnect(listener: DisconnectListener): () => void {
    this.disconnectListeners.add(listener)
    return () => {
      this.disconnectListeners.delete(listener)
    }
  }
}

export function mockTransport(options?: MockTransportOptions): MockTransport {
  return new MockTransport(options)
}
