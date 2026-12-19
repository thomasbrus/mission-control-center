export type NotificationListener = (data: Uint8Array) => void
export type DisconnectListener = () => void

export interface BleTransport {
  readonly deviceId?: string
  readonly name: string
  readonly connected: boolean
  connect(): Promise<void>
  disconnect(): Promise<void>
  readPnpId(): Promise<Uint8Array | null>
  readCapabilities(): Promise<Uint8Array | null>
  writeControl(data: Uint8Array): Promise<void>
  onNotification(listener: NotificationListener): () => void
  onDisconnect(listener: DisconnectListener): () => void
}
