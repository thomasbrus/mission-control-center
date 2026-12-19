/// <reference types="web-bluetooth" />

import type {
  BleTransport,
  DisconnectListener,
  NotificationListener,
} from "./types"
import { WriteQueue } from "./write-queue"

const PYBRICKS_SERVICE_UUID = "c5f50001-8280-46da-89f4-6d8051e4aeef"
const PYBRICKS_CONTROL_CHAR_UUID = "c5f50002-8280-46da-89f4-6d8051e4aeef"
const PYBRICKS_CAPABILITIES_CHAR_UUID = "c5f50003-8280-46da-89f4-6d8051e4aeef"
const DEVICE_INFO_SERVICE_UUID = 0x180a
const PNP_ID_CHAR_UUID = 0x2a50

export interface WebBluetoothTransportOptions {
  /** Optional name prefix filter for navigator.bluetooth.requestDevice */
  namePrefix?: string
  /** Optional hook called immediately after device selection, before GATT connect */
  onDeviceSelected?: (deviceId: string) => void
}

export class WebBluetoothTransport implements BleTransport {
  private device: BluetoothDevice | null = null
  private server: BluetoothRemoteGATTServer | null = null
  private controlChar: BluetoothRemoteGATTCharacteristic | null = null
  private capabilitiesChar: BluetoothRemoteGATTCharacteristic | null = null
  private pnpIdChar: BluetoothRemoteGATTCharacteristic | null = null
  private readonly writeQueue = new WriteQueue()
  private readonly notificationListeners = new Set<NotificationListener>()
  private readonly disconnectListeners = new Set<DisconnectListener>()
  private readonly options: WebBluetoothTransportOptions

  constructor(options: WebBluetoothTransportOptions = {}) {
    this.options = options
  }

  get deviceId(): string | undefined {
    return this.device?.id
  }

  get name(): string {
    return this.device?.name ?? "Pybricks Hub"
  }

  get connected(): boolean {
    return Boolean(this.server?.connected && this.controlChar)
  }

  private readonly handleCharacteristicValueChanged = (event: Event): void => {
    const target = event.target as BluetoothRemoteGATTCharacteristic | null
    const value = target?.value
    if (!value) {
      return
    }
    const bytes = new Uint8Array(
      value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength)
    )
    for (const listener of this.notificationListeners) {
      listener(bytes)
    }
  }

  private readonly handleGattDisconnected = (): void => {
    const wasActive = this.server !== null || this.controlChar !== null
    const device = this.device
    this.cleanupHandles()
    if (device) {
      device.removeEventListener(
        "gattserverdisconnected",
        this.handleGattDisconnected
      )
    }
    this.writeQueue.clear(new Error("BLE device disconnected"))
    if (!wasActive) {
      return
    }
    for (const listener of this.disconnectListeners) {
      listener()
    }
  }

  async connect(): Promise<void> {
    if (typeof navigator === "undefined" || !navigator.bluetooth) {
      throw new Error(
        "Web Bluetooth is not available in this browser. Use a Chromium-based browser over HTTPS or localhost."
      )
    }

    const filter: BluetoothLEScanFilter = {
      services: [PYBRICKS_SERVICE_UUID],
      ...(this.options.namePrefix
        ? { namePrefix: this.options.namePrefix }
        : {}),
    }

    const device = await navigator.bluetooth.requestDevice({
      filters: [filter],
      optionalServices: [PYBRICKS_SERVICE_UUID, DEVICE_INFO_SERVICE_UUID],
    })

    if (!device.gatt) {
      throw new Error("Selected Bluetooth device does not expose GATT.")
    }

    this.options.onDeviceSelected?.(device.id)

    device.addEventListener(
      "gattserverdisconnected",
      this.handleGattDisconnected
    )

    const server = await device.gatt.connect()
    const pybricksService = await server.getPrimaryService(
      PYBRICKS_SERVICE_UUID
    )
    const controlChar = await pybricksService.getCharacteristic(
      PYBRICKS_CONTROL_CHAR_UUID
    )

    let capabilitiesChar: BluetoothRemoteGATTCharacteristic | null = null
    try {
      capabilitiesChar = await pybricksService.getCharacteristic(
        PYBRICKS_CAPABILITIES_CHAR_UUID
      )
    } catch {
      capabilitiesChar = null
    }

    let pnpIdChar: BluetoothRemoteGATTCharacteristic | null = null
    try {
      const deviceInfoService = await server.getPrimaryService(
        DEVICE_INFO_SERVICE_UUID
      )
      pnpIdChar = await deviceInfoService.getCharacteristic(PNP_ID_CHAR_UUID)
    } catch {
      pnpIdChar = null
    }

    controlChar.addEventListener(
      "characteristicvaluechanged",
      this.handleCharacteristicValueChanged
    )
    await controlChar.startNotifications()

    this.device = device
    this.server = server
    this.controlChar = controlChar
    this.capabilitiesChar = capabilitiesChar
    this.pnpIdChar = pnpIdChar
  }

  async disconnect(): Promise<void> {
    const device = this.device
    const server = this.server
    this.cleanupHandles()
    this.writeQueue.clear(new Error("BLE transport disconnected"))
    if (device) {
      device.removeEventListener(
        "gattserverdisconnected",
        this.handleGattDisconnected
      )
    }
    if (server?.connected) {
      server.disconnect()
    }
  }

  async readPnpId(): Promise<Uint8Array | null> {
    if (!this.pnpIdChar) {
      return null
    }
    const view = await this.pnpIdChar.readValue()
    return new Uint8Array(
      view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength)
    )
  }

  async readCapabilities(): Promise<Uint8Array | null> {
    if (!this.capabilitiesChar) {
      return null
    }
    const view = await this.capabilitiesChar.readValue()
    return new Uint8Array(
      view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength)
    )
  }

  writeControl(data: Uint8Array): Promise<void> {
    const copy = new Uint8Array(data)
    return this.writeQueue.enqueue(async () => {
      if (!this.controlChar || !this.connected) {
        if (this.server !== null || this.controlChar !== null) {
          this.handleGattDisconnected()
        }
        throw new Error("Cannot write: BLE transport is not connected.")
      }
      try {
        await this.controlChar.writeValueWithResponse(copy)
      } catch (error) {
        if (!this.server?.connected) {
          this.handleGattDisconnected()
        }
        throw error
      }
    })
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

  private cleanupHandles(): void {
    if (this.controlChar) {
      this.controlChar.removeEventListener(
        "characteristicvaluechanged",
        this.handleCharacteristicValueChanged
      )
    }
    this.controlChar = null
    this.capabilitiesChar = null
    this.pnpIdChar = null
    this.server = null
  }
}

export function webBluetoothTransport(
  options?: WebBluetoothTransportOptions
): WebBluetoothTransport {
  return new WebBluetoothTransport(options)
}
