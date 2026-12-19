import type { PortName } from "@workspace/client"

function encodeHubIdSegment(hubId: string): string {
  return hubId.replace(/[^A-Za-z0-9-]/g, (char) => {
    const codePoint = char.codePointAt(0)
    return codePoint === undefined ? "_" : `_${codePoint.toString(16)}_`
  })
}

export function getDeviceAnchorId(hubId: string, port: PortName): string {
  return `device-${encodeHubIdSegment(hubId)}-${port}`
}
