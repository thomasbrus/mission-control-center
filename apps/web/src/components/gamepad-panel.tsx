import { useState } from "react"
import { Badge } from "@workspace/ui/components/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Gamepad2Icon } from "lucide-react"

import type { CollectedDevices } from "./device-grids"

const controls = [
  { value: "left-stick", label: "Left stick" },
  { value: "right-stick", label: "Right stick" },
  { value: "left-trigger", label: "Left trigger" },
  { value: "right-trigger", label: "Right trigger" },
  { value: "a-button", label: "A button" },
  { value: "b-button", label: "B button" },
]

export function GamepadPanel({ devices }: { devices: CollectedDevices }) {
  const [mappings, setMappings] = useState([
    { id: "drive", control: "left-stick", device: "none" },
    { id: "trigger", control: "right-trigger", device: "none" },
    { id: "button", control: "a-button", device: "none" },
  ])
  const targets = [
    { value: "none", label: "Not assigned" },
    ...devices.motors.map(({ entry, port }) => ({
      value: `${entry.id}:motor:${port}`,
      label: `${entry.displayName} · Motor ${port}`,
    })),
    ...[
      ...devices.forceSensors.map((device) => ({
        ...device,
        kind: "Force Sensor",
      })),
      ...devices.colorSensors.map((device) => ({
        ...device,
        kind: "Color Sensor",
      })),
      ...devices.ultrasonicSensors.map((device) => ({
        ...device,
        kind: "Ultrasonic Sensor",
      })),
      ...devices.colorDistanceSensors.map((device) => ({
        ...device,
        kind: "Color and Distance Sensor",
      })),
    ].map(({ entry, port, kind }) => ({
      value: `${entry.id}:${kind}:${port}`,
      label: `${entry.displayName} · ${kind} ${port}`,
    })),
  ]

  function updateMapping(
    id: string,
    field: "control" | "device",
    value: string
  ) {
    setMappings((current) =>
      current.map((mapping) =>
        mapping.id === id ? { ...mapping, [field]: value } : mapping
      )
    )
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="flex items-center gap-2">
            <Gamepad2Icon />
            Gamepad
          </CardTitle>
          <Badge variant="secondary">Preview</Badge>
        </div>
        <CardDescription>
          Explore a controller scheme for your connected motors and sensors.
          This preview does not connect a gamepad or control devices.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div>
          <h3 className="text-sm font-semibold">Controller scheme</h3>
          <p className="text-sm text-muted-foreground">
            Choose a control and a device for each mapping.
          </p>
        </div>
        {mappings.map((mapping, index) => (
          <div
            key={mapping.id}
            className="grid gap-2 rounded-md border border-border p-3 sm:grid-cols-2"
          >
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-sm font-medium">Gamepad control</span>
              <Select
                items={controls}
                value={mapping.control}
                onValueChange={(value) => {
                  if (value) updateMapping(mapping.id, "control", value)
                }}
              >
                <SelectTrigger aria-label={`Gamepad control ${index + 1}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {controls.map((control) => (
                    <SelectItem key={control.value} value={control.value}>
                      {control.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-sm font-medium">Motor or sensor</span>
              <Select
                items={targets}
                value={
                  targets.some((target) => target.value === mapping.device)
                    ? mapping.device
                    : "none"
                }
                onValueChange={(value) => {
                  if (value) updateMapping(mapping.id, "device", value)
                }}
              >
                <SelectTrigger aria-label={`Motor or sensor ${index + 1}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {targets.map((target) => (
                    <SelectItem key={target.value} value={target.value}>
                      {target.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        ))}
        <p className="text-sm text-muted-foreground">
          Mappings are temporary and are not saved.
        </p>
      </CardContent>
    </Card>
  )
}
