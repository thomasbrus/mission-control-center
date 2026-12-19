import { createFileRoute } from "@tanstack/react-router"
import { PORT_NAMES, RUNTIME_HASH } from "@workspace/client"
import { Alert, AlertDescription, AlertTitle } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Progress } from "@workspace/ui/components/progress"
import {
  AlertCircleIcon,
  BluetoothIcon,
  CpuIcon,
  UnplugIcon,
} from "lucide-react"

import { HubCard } from "../components/hub-card"
import { MotorCard } from "../components/motor-card"
import { StdoutViewer } from "../components/stdout-viewer"
import {
  connectRealHub,
  connectSimulatedHub,
  disconnectActiveHub,
  useHubRegistry,
} from "../lib/hub-registry"

export const Route = createFileRoute("/")({ component: ControlCenterPage })

function ControlCenterPage() {
  const { hub, snapshot, connecting, flashProgress, error } = useHubRegistry()

  const detectedMotors =
    hub && snapshot
      ? PORT_NAMES.flatMap((port) => {
          const motorState = snapshot.motors[port]
          if (!motorState) {
            return []
          }
          return [{ port, motor: hub.motor(port), state: motorState }]
        })
      : []

  return (
    <main className="mx-auto flex min-h-svh max-w-5xl flex-col gap-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">
              Pybricks Control Center
            </h1>
            <Badge variant="outline" className="font-mono">
              0x{RUNTIME_HASH.toString(16).padStart(8, "0")}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Two-way Web Bluetooth ↔ Pybricks MicroPython runtime dashboard
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!hub ? (
            <>
              <Button
                disabled={connecting}
                onClick={() => void connectRealHub()}
              >
                <BluetoothIcon data-icon="inline-start" />
                Connect Hub
              </Button>
              <Button
                variant="secondary"
                disabled={connecting}
                onClick={() => void connectSimulatedHub(true)}
              >
                <CpuIcon data-icon="inline-start" />
                Connect Simulated
              </Button>
            </>
          ) : (
            <Button
              variant="outline"
              onClick={() => void disconnectActiveHub()}
            >
              <UnplugIcon data-icon="inline-start" />
              Disconnect
            </Button>
          )}
        </div>
      </header>

      {error && (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <div className="flex flex-col gap-0.5">
            <AlertTitle>Connection error</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </div>
        </Alert>
      )}

      {connecting && (
        <Card>
          <CardHeader>
            <CardTitle>
              {flashProgress?.phase === "uploading"
                ? "Auto-flashing Pybricks runtime…"
                : "Connecting to hub…"}
            </CardTitle>
            <CardDescription>
              {flashProgress
                ? `Phase: ${flashProgress.phase} (${flashProgress.bytesSent} / ${flashProgress.totalBytes} bytes)`
                : "Opening GATT connection and checking slot 0 runtime hash"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Progress value={flashProgress?.percent ?? 15} />
          </CardContent>
        </Card>
      )}

      {!hub && !connecting && (
        <Card>
          <CardHeader>
            <CardTitle>No hub connected</CardTitle>
            <CardDescription>
              Connect a physical Pybricks hub via Web Bluetooth or launch the
              in-memory simulated hub to test telemetry, auto-flash, and motor
              controls.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void connectRealHub()}>
                <BluetoothIcon data-icon="inline-start" />
                Connect via Web Bluetooth
              </Button>
              <Button
                variant="secondary"
                onClick={() => void connectSimulatedHub(true)}
              >
                <CpuIcon data-icon="inline-start" />
                Launch Simulated Hub
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {hub && snapshot && (
        <div className="flex flex-col gap-6">
          <HubCard hub={hub} snapshot={snapshot} />

          {detectedMotors.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-medium text-muted-foreground">
                Detected Motors ({detectedMotors.length})
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {detectedMotors.map(({ port, motor, state }) => (
                  <MotorCard key={port} motor={motor} state={state} />
                ))}
              </div>
            </section>
          )}

          <StdoutViewer
            lines={snapshot.stdout}
            onClear={() => hub.clearStdout()}
          />
        </div>
      )}
    </main>
  )
}
