import { useEffect, useState } from "react"
import { createFileRoute } from "@tanstack/react-router"
import { PORT_NAMES } from "@workspace/client"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Toggle } from "@workspace/ui/components/toggle"
import {
  AlertCircleIcon,
  BluetoothIcon,
  MoonIcon,
  PlayIcon,
  SquareIcon,
  SunIcon,
  UnplugIcon,
} from "lucide-react"

import { ColorDistanceSensorCard } from "../components/color-distance-sensor-card"
import { ColorSensorCard } from "../components/color-sensor-card"
import { ForceSensorCard } from "../components/force-sensor-card"
import { HubCard } from "../components/hub-card"
import { HubOnboarding } from "../components/hub-onboarding"
import { MotorCard } from "../components/motor-card"
import { StdoutViewer } from "../components/stdout-viewer"
import { UltrasonicSensorCard } from "../components/ultrasonic-sensor-card"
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

  const detectedColorSensors =
    hub && snapshot
      ? PORT_NAMES.flatMap((port) => {
          const sensor = snapshot.colorSensors[port]
          if (!sensor) {
            return []
          }
          return [{ port, sensor }]
        })
      : []

  const detectedUltrasonicSensors =
    hub && snapshot
      ? PORT_NAMES.flatMap((port) => {
          const sensor = snapshot.ultrasonicSensors[port]
          if (!sensor) {
            return []
          }
          return [{ port, sensor }]
        })
      : []

  const detectedColorDistanceSensors =
    hub && snapshot
      ? PORT_NAMES.flatMap((port) => {
          const sensor = snapshot.colorDistanceSensors[port]
          if (!sensor) {
            return []
          }
          return [{ port, sensor }]
        })
      : []

  const totalSensors =
    detectedForceSensors.length +
    detectedColorSensors.length +
    detectedUltrasonicSensors.length +
    detectedColorDistanceSensors.length

  return (
    <main className="flex min-h-svh w-full flex-col gap-4 p-4 lg:p-5">
      <header className="chassis-panel flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border px-4 py-3">
        <div className="flex items-center gap-3">
          <img
            src="/favicon.svg"
            alt=""
            aria-hidden="true"
            className="size-9 shrink-0"
          />
          <div className="flex flex-col gap-0.5">
            <h1 className="text-lg font-semibold tracking-tight">
              Pybricks Control Center
            </h1>
            <p className="text-sm text-muted-foreground">
              Control your Pybricks hub, motors, and sensors over Bluetooth.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Toggle
            aria-label="Toggle dark mode"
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

          {isDisconnected && (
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
                <PlayIcon data-icon="inline-start" />
                Start Demo
              </Button>
            </>
          )}

          {isConnected && (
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

      {!hub && (
        <HubOnboarding
          connecting={connecting}
          isSimulated={isSimulated}
          flashProgress={flashProgress}
          onConnectReal={() => void connectRealHub()}
          onConnectSimulated={() => void connectSimulatedHub(true)}
        />
      )}

      {hub && snapshot && (
        <div className="flex flex-col gap-4">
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

          {totalSensors > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                Sensors ({totalSensors})
              </h2>
              <div
                className={
                  totalSensors > 1
                    ? "grid gap-4 lg:grid-cols-2 2xl:grid-cols-3"
                    : "grid gap-4"
                }
              >
                {detectedForceSensors.map(({ port, sensor }) => (
                  <ForceSensorCard
                    key={`force-${port}`}
                    sensor={sensor}
                    samples={history.forceSensors[port] ?? []}
                    isSimulated={isSimulated}
                    disabled={controlsDisabled}
                    wide={totalSensors === 1}
                    onResetPeak={() => hub.resetForcePeak(port)}
                  />
                ))}
                {detectedColorSensors.map(({ port, sensor }) => (
                  <ColorSensorCard
                    key={`color-${port}`}
                    sensor={sensor}
                    samples={history.colorSensors[port] ?? []}
                    disabled={controlsDisabled}
                  />
                ))}
                {detectedUltrasonicSensors.map(({ port, sensor }) => (
                  <UltrasonicSensorCard
                    key={`ultrasonic-${port}`}
                    sensor={sensor}
                    samples={history.ultrasonicSensors[port] ?? []}
                    isSimulated={isSimulated}
                    disabled={controlsDisabled}
                    onResetMin={() => hub.resetUltrasonicMin(port)}
                  />
                ))}
                {detectedColorDistanceSensors.map(({ port, sensor }) => (
                  <ColorDistanceSensorCard
                    key={`color-dist-${port}`}
                    sensor={sensor}
                    samples={history.colorDistanceSensors[port] ?? []}
                    disabled={controlsDisabled}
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
              <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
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
