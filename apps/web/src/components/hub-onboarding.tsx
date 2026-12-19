import { useEffect, useState } from "react"
import { type FlashProgress } from "@workspace/client"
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
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Progress,
  ProgressLabel,
  ProgressValue,
} from "@workspace/ui/components/progress"
import { cn } from "@workspace/ui/lib/utils"
import {
  TESTED_DEVICES,
  TESTED_FIRMWARE,
  TESTED_HUBS,
} from "../lib/tested-hardware"
import {
  AlertCircleIcon,
  BluetoothIcon,
  CheckCircle2Icon,
  CheckIcon,
  CircleIcon,
  CpuIcon,
  ExternalLinkIcon,
  InfoIcon,
  Loader2Icon,
  PlayIcon,
} from "lucide-react"

export type WebBluetoothStatus = "supported" | "unsupported" | "insecure"

export function detectWebBluetoothStatus(): WebBluetoothStatus {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return "supported"
  }
  if (!window.isSecureContext) {
    return "insecure"
  }
  if ("bluetooth" in navigator && Boolean(navigator.bluetooth)) {
    return "supported"
  }
  return "unsupported"
}

function useWebBluetoothStatus(): WebBluetoothStatus {
  // Default to "supported" during SSR so hydration matches before client detection runs.
  const [status, setStatus] = useState<WebBluetoothStatus>("supported")

  useEffect(() => {
    setStatus(detectWebBluetoothStatus())
  }, [])

  return status
}

type ConnectionStepStatus = "pending" | "active" | "done"

interface ConnectionStep {
  readonly id: string
  readonly label: string
  readonly detail?: string
  readonly status: ConnectionStepStatus
}

const PHYSICAL_CHECKLIST = [
  {
    id: "power",
    step: "1",
    text: "Power on a hub with Pybricks firmware (blinking blue).",
  },
  {
    id: "pair",
    step: "2",
    text: "Click Connect Hub and pick your hub in the browser prompt.",
  },
] as const

const DEMO_HIGHLIGHTS = [
  {
    id: "motors",
    text: "Test simulated motor speed and angle controls",
  },
  {
    id: "telemetry",
    text: "View simulated sensor readings and telemetry charts",
  },
  {
    id: "browser",
    text: "Explore the full control center right in your browser",
  },
] as const

export function getConnectionSteps(
  isSimulated: boolean,
  flashProgress: FlashProgress | null
): readonly ConnectionStep[] {
  const phase = flashProgress?.phase

  const pairStatus: ConnectionStepStatus = flashProgress ? "done" : "active"

  const checkStatus: ConnectionStepStatus = !phase
    ? "pending"
    : phase === "checking" || phase === "stopping"
      ? "active"
      : "done"

  const uploadStatus: ConnectionStepStatus =
    !phase || phase === "checking" || phase === "stopping"
      ? "pending"
      : phase === "uploading"
        ? "active"
        : "done"

  const startStatus: ConnectionStepStatus =
    phase === "starting" ? "active" : phase === "ready" ? "done" : "pending"

  return [
    {
      id: "pair",
      label: isSimulated
        ? "Start demo hub"
        : "Select & pair via Bluetooth",
      status: pairStatus,
    },
    {
      id: "check",
      label:
        phase === "stopping"
          ? "Stop previous hub program"
          : "Check hub runtime",
      status: checkStatus,
    },
    {
      id: "upload",
      label: "Upload control program",
      detail:
        phase === "uploading" && flashProgress
          ? `${flashProgress.bytesSent.toLocaleString()} / ${flashProgress.totalBytes.toLocaleString()} B`
          : undefined,
      status: uploadStatus,
    },
    {
      id: "start",
      label: "Start runtime & sync telemetry",
      status: startStatus,
    },
  ]
}

export function getConnectionProgressPercent(
  flashProgress: FlashProgress | null
): number {
  if (!flashProgress) {
    return 15
  }
  switch (flashProgress.phase) {
    case "checking":
      return 30
    case "stopping":
      return 40
    case "uploading":
      return Math.max(
        45,
        Math.min(90, Math.round(45 + (flashProgress.percent / 100) * 45))
      )
    case "starting":
      return 94
    case "ready":
      return 100
  }
}

export interface HubOnboardingProps {
  readonly connecting: boolean
  readonly isSimulated: boolean
  readonly flashProgress: FlashProgress | null
  readonly webBluetoothStatus?: WebBluetoothStatus
  readonly onConnectReal: () => void
  readonly onConnectSimulated: () => void
}

export function HubOnboarding({
  connecting,
  isSimulated,
  flashProgress,
  webBluetoothStatus: webBluetoothStatusOverride,
  onConnectReal,
  onConnectSimulated,
}: HubOnboardingProps) {
  const detectedStatus = useWebBluetoothStatus()
  const webBluetoothStatus = webBluetoothStatusOverride ?? detectedStatus
  const webBluetoothSupported = webBluetoothStatus === "supported"

  if (connecting) {
    const steps = getConnectionSteps(isSimulated, flashProgress)
    const percent = getConnectionProgressPercent(flashProgress)
    const activeStep = steps.find((step) => step.status === "active")
    const progressLabel =
      activeStep?.label ??
      (flashProgress?.phase === "ready" ? "Ready" : "Connecting…")

    return (
      <section
        aria-label="Connecting to hub"
        className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center py-4"
      >
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>
                {isSimulated
                  ? "Starting interactive demo…"
                  : "Connecting to Pybricks hub…"}
              </CardTitle>
              <Badge variant="outline">
                {isSimulated ? <PlayIcon /> : <BluetoothIcon />}
                {isSimulated ? "Demo" : "Bluetooth"}
              </Badge>
            </div>
            <CardDescription>
              {flashProgress?.phase === "uploading"
                ? "Uploading a small program to your hub so it can stream telemetry and run commands."
                : isSimulated
                  ? "Setting up demo motors, sensors, and live charts."
                  : "Keep your hub powered on and nearby while pairing completes."}
            </CardDescription>
          </CardHeader>

          <CardContent>
            <Progress value={percent}>
              <ProgressLabel>{progressLabel}</ProgressLabel>
              <ProgressValue />
            </Progress>

            <ol className="flex flex-col gap-2">
              {steps.map((step) => (
                <li
                  key={step.id}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm transition-colors",
                    step.status === "active"
                      ? "border-primary/40 bg-accent text-foreground"
                      : step.status === "done"
                        ? "border-border bg-muted/40 text-foreground"
                        : "border-border/60 text-muted-foreground"
                  )}
                >
                  <span className="flex items-center gap-2 font-medium">
                    {step.status === "done" ? (
                      <CheckCircle2Icon className="size-4 shrink-0 text-primary" />
                    ) : step.status === "active" ? (
                      <Loader2Icon className="size-4 shrink-0 animate-spin text-primary" />
                    ) : (
                      <CircleIcon className="size-4 shrink-0 text-muted-foreground" />
                    )}
                    {step.label}
                  </span>
                  {step.detail && (
                    <span className="font-mono text-xs text-foreground tabular-nums">
                      {step.detail}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </section>
    )
  }

  return (
    <section
      aria-label="Connect a hub"
      className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center gap-4 py-4"
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Card
          className={cn(
            "relative justify-between overflow-hidden",
            webBluetoothSupported &&
              "border-primary/50 bg-gradient-to-b from-primary/[0.07] via-card to-card ring-1 ring-primary/20"
          )}
        >
          {webBluetoothSupported && (
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1 bg-primary"
            />
          )}
          <div className="flex flex-col gap-4">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <BluetoothIcon className="size-4 text-primary" />
                  Connect Your Hub
                </CardTitle>
                <Badge
                  variant={webBluetoothSupported ? "outline" : "destructive"}
                >
                  {webBluetoothSupported
                    ? "Bluetooth"
                    : webBluetoothStatus === "insecure"
                      ? "HTTPS Required"
                      : "Unsupported Browser"}
                </Badge>
              </div>
            </CardHeader>

            <CardContent>
              {!webBluetoothSupported && (
                <Alert variant="destructive">
                  <AlertCircleIcon />
                  <div className="flex flex-col gap-0.5">
                    <AlertTitle>
                      {webBluetoothStatus === "insecure"
                        ? "Secure context required"
                        : "Web Bluetooth unavailable"}
                    </AlertTitle>
                    <AlertDescription>
                      {webBluetoothStatus === "insecure"
                        ? "Web Bluetooth only works over HTTPS or localhost. Switch to a secure origin or try the interactive demo."
                        : "This browser does not support Web Bluetooth. Open this app in Chrome, Edge, or Opera — or try the interactive demo."}
                    </AlertDescription>
                  </div>
                </Alert>
              )}

              <ol className="flex flex-col gap-2.5">
                {PHYSICAL_CHECKLIST.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start gap-2.5 text-sm text-foreground"
                  >
                    <Badge
                      variant="secondary"
                      className="mt-0.5 size-5 shrink-0 justify-center p-0 font-mono text-xs"
                    >
                      {item.step}
                    </Badge>
                    <span className="leading-relaxed">{item.text}</span>
                  </li>
                ))}
              </ol>
            </CardContent>
          </div>

          <CardFooter className="flex-col items-stretch gap-2.5 border-t border-border pt-3">
            <Button
              variant={webBluetoothSupported ? "default" : "outline"}
              disabled={!webBluetoothSupported}
              onClick={onConnectReal}
            >
              <BluetoothIcon data-icon="inline-start" />
              Connect Hub
            </Button>
            <p className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
              <InfoIcon className="mt-1 size-4 shrink-0" />
              <span>
                Uploads the control program to your hub automatically if needed.
              </span>
            </p>
          </CardFooter>
        </Card>

        <Card
          className={cn(
            "justify-between",
            webBluetoothSupported && "border-border/75 bg-card/65"
          )}
        >
          <div className="flex flex-col gap-4">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <PlayIcon
                    className={cn(
                      "size-4",
                      webBluetoothSupported
                        ? "text-muted-foreground"
                        : "text-primary"
                    )}
                  />
                  Try the Demo
                </CardTitle>
                <Badge variant="secondary">No hub needed</Badge>
              </div>
            </CardHeader>

            <CardContent>
              <ul className="flex flex-col gap-2.5">
                {DEMO_HIGHLIGHTS.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start gap-2.5 text-sm text-foreground"
                  >
                    <CheckIcon
                      aria-hidden="true"
                      className="mt-1 size-4 shrink-0 text-primary"
                    />
                    <span className="leading-relaxed">{item.text}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </div>

          <CardFooter className="flex-col items-stretch border-t border-border pt-3">
            <Button
              variant={webBluetoothSupported ? "secondary" : "default"}
              onClick={onConnectSimulated}
            >
              <PlayIcon data-icon="inline-start" />
              Start Demo
            </Button>
          </CardFooter>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <CpuIcon className="size-4 text-primary" />
              Tested Hardware
            </CardTitle>
            <Button
              variant="link"
              size="sm"
              className="h-auto p-0 text-sm"
              render={
                <a
                  href="https://code.pybricks.com"
                  target="_blank"
                  rel="noreferrer"
                />
              }
            >
              Install Pybricks firmware
              <ExternalLinkIcon data-icon="inline-end" />
            </Button>
          </div>
          <CardDescription>
            Known to work with the hardware and firmware below. Other Pybricks
            hubs, sensors, and versions may also work.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-foreground">Hubs</span>
              <div className="flex flex-wrap gap-1.5">
                {TESTED_HUBS.map((hub) => (
                  <Badge
                    key={hub.name}
                    variant="outline"
                    className="text-xs font-normal"
                  >
                    {hub.name}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-foreground">
                Motors &amp; sensors
              </span>
              <div className="flex flex-wrap gap-1.5">
                {TESTED_DEVICES.map((device) => (
                  <Badge
                    key={device.name}
                    variant="outline"
                    className="text-xs font-normal"
                  >
                    {device.name}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-foreground">
                Firmware
              </span>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="secondary" className="text-xs font-normal">
                  {TESTED_FIRMWARE}
                </Badge>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </section>
  )
}
