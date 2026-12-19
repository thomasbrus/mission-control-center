import { useEffect, useState } from "react"
import { createFileRoute } from "@tanstack/react-router"
import { PORT_NAMES, RUNTIME_HASH } from "@workspace/client"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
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
import { Toggle } from "@workspace/ui/components/toggle"
import {
  AlertCircleIcon,
  BluetoothIcon,
  CpuIcon,
  MoonIcon,
  PlayIcon,
  SquareIcon,
  SunIcon,
  UnplugIcon,
} from "lucide-react"

import { ForceSensorCard } from "../components/force-sensor-card"
import { HubCard } from "../components/hub-card"
import { MotorCard } from "../components/motor-card"
import { StdoutViewer } from "../components/stdout-viewer"
import {
  connectRealHub,
  connectSimulatedHub,
  disconnectActiveHub,
  startActiveProgram,
  stopActiveProgram,
  useHubRegistry,
} from "../lib/hub-registry"
import { useTelemetryHistory } from "../lib/telemetry-history"

export const Route = createFileRoute("/")({ component: ControlCenterPage })

function ControlCenterPage() {
  const {
    hub,
    snapshot,
    connecting,
    programBusy,
    isSimulated,
    flashProgress,
    error,
  } = useHubRegistry()
  const history = useTelemetryHistory(snapshot)
  const [darkMode, setDarkMode] = useState(true)

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode)
  }, [darkMode])

  const isConnected = Boolean(hub && snapshot?.connectionState === "connected")
  const isDisconnected = Boolean(
    hub && snapshot?.connectionState === "disconnected"
  )
  const isProgramRunning = Boolean(isConnected && snapshot?.programRunning)
  const controlsDisabled = !isProgramRunning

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

  const detectedForceSensors =
    hub && snapshot
      ? PORT_NAMES.flatMap((port) => {
          const sensor = snapshot.forceSensors[port]
          if (!sensor) {
            return []
          }
          return [{ port, sensor }]
        })
      : []

  return (
    <main className="mx-auto flex min-h-svh max-w-5xl flex-col gap-6 p-6">
      <header className="chassis-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border/90 px-5 py-4">
        <div className="flex items-center gap-3.5">
          <img
            src="/favicon.svg"
            alt=""
            aria-hidden="true"
            className="size-10 shrink-0 rounded-xl shadow-[0_0_16px_rgba(56,189,248,0.22)]"
          />
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2.5">
              <h1 className="text-lg font-semibold tracking-tight">
                Pybricks Control Center
              </h1>
              <Badge variant="outline" className="font-mono text-[11px]">
                0x{RUNTIME_HASH.toString(16).padStart(8, "0")}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Two-way Web Bluetooth ↔ Pybricks MicroPython live control &amp; telemetry
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Toggle
            aria-label="Toggle dark studio theme"
            pressed={darkMode}
            onPressedChange={setDarkMode}
            className="size-8 p-0"
          >
            {darkMode ? (
              <SunIcon className="size-4" />
            ) : (
              <MoonIcon className="size-4" />
            )}
          </Toggle>

          {!isConnected ? (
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
            <>
              {isProgramRunning ? (
                <Button
                  variant="secondary"
                  disabled={programBusy}
                  onClick={() => void stopActiveProgram()}
                >
                  <SquareIcon data-icon="inline-start" />
                  Stop Program
                </Button>
              ) : (
                <Button
                  disabled={programBusy}
                  onClick={() => void startActiveProgram()}
                >
                  <PlayIcon data-icon="inline-start" />
                  Start Program
                </Button>
              )}
              <Button
                variant="outline"
                disabled={programBusy}
                onClick={() => void disconnectActiveHub()}
              >
                <UnplugIcon data-icon="inline-start" />
                Disconnect
              </Button>
            </>
          )}
        </div>
      </header>

      {isDisconnected && snapshot && (
        <Alert variant="destructive">
          <UnplugIcon />
          <div className="flex flex-1 flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col gap-0.5">
              <AlertTitle>Hub disconnected</AlertTitle>
              <AlertDescription>
                {snapshot.name} is no longer connected. Power it back on and
                reconnect to resume control.
              </AlertDescription>
            </div>
            <Button
              variant="outline"
              size="xs"
              onClick={() => void disconnectActiveHub()}
            >
              Dismiss
            </Button>
          </div>
        </Alert>
      )}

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
              Connect a physical Pybricks hub via Web Bluetooth, or launch the
              simulated Technic Hub with two motors and a Force Sensor on Port C
              to explore live controls and telemetry charts.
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
          {isConnected && !isProgramRunning && (
            <Alert>
              <SquareIcon />
              <div className="flex flex-1 flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <AlertTitle>Program stopped</AlertTitle>
                  <AlertDescription>
                    The hub is still connected over Bluetooth, but the control
                    runtime is stopped. Start the program to resume commands.
                  </AlertDescription>
                </div>
                <Button
                  size="xs"
                  disabled={programBusy}
                  onClick={() => void startActiveProgram()}
                >
                  <PlayIcon data-icon="inline-start" />
                  Start Program
                </Button>
              </div>
            </Alert>
          )}

          <HubCard hub={hub} snapshot={snapshot} />

          {detectedForceSensors.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                Force Sensors ({detectedForceSensors.length})
              </h2>
              <div
                className={
                  detectedForceSensors.length > 1
                    ? "grid gap-4 md:grid-cols-2"
                    : "grid gap-4"
                }
              >
                {detectedForceSensors.map(({ port, sensor }) => (
                  <ForceSensorCard
                    key={port}
                    sensor={sensor}
                    samples={history.forceSensors[port] ?? []}
                    isSimulated={isSimulated}
                    disabled={controlsDisabled}
                    onResetPeak={() => hub.resetForcePeak(port)}
                  />
                ))}
              </div>
            </section>
          )}

          {detectedMotors.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                Motors ({detectedMotors.length})
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {detectedMotors.map(({ port, motor, state }) => (
                  <MotorCard
                    key={port}
                    motor={motor}
                    state={state}
                    samples={history.motors[port] ?? []}
                    disabled={controlsDisabled}
                  />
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
