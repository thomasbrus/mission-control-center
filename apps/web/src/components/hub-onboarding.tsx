import { type FlashProgress } from "@workspace/client"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from "@workspace/ui/components/table"
import { Text } from "@workspace/ui/components/text"
import { cn } from "@workspace/ui/lib/utils"
import {
  AlertCircleIcon,
  BluetoothIcon,
  CheckCircle2Icon,
  CheckIcon,
  CircleIcon,
  CpuIcon,
  ExternalLinkIcon,
  Loader2Icon,
  PlayIcon,
} from "lucide-react"
import { useEffect, useState } from "react"
import {
  getTestedHubs,
  getTestedMotors,
  getTestedSensors,
  TESTED_FIRMWARE,
} from "../lib/tested-hardware"
import { m } from "../paraglide/messages"
import { getLocale } from "../paraglide/runtime"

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

function getPhysicalChecklist() {
  return [
    {
      id: "power",
      step: "1",
      text: m.onboarding_checklist_power(),
    },
    {
      id: "pair",
      step: "2",
      text: m.onboarding_checklist_pair(),
    },
  ] as const
}

function getDemoHighlights() {
  return [
    {
      id: "motors",
      text: m.onboarding_demo_highlight_motors(),
    },
    {
      id: "telemetry",
      text: m.onboarding_demo_highlight_telemetry(),
    },
    {
      id: "browser",
      text: m.onboarding_demo_highlight_browser(),
    },
  ] as const
}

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
        ? m.onboarding_step_pair_demo()
        : m.onboarding_step_pair_ble(),
      status: pairStatus,
    },
    {
      id: "check",
      label:
        phase === "stopping"
          ? m.onboarding_step_stop_previous()
          : m.onboarding_step_check_runtime(),
      status: checkStatus,
    },
    {
      id: "upload",
      label: m.onboarding_step_upload_program(),
      detail:
        phase === "uploading" && flashProgress
          ? m.onboarding_step_upload_bytes({
              sent: flashProgress.bytesSent.toLocaleString(getLocale()),
              total: flashProgress.totalBytes.toLocaleString(getLocale()),
            })
          : undefined,
      status: uploadStatus,
    },
    {
      id: "start",
      label: m.onboarding_step_start_runtime(),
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
  readonly onConnectReal: (options?: { skipUpload?: boolean }) => void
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
  const [skipUpload, setSkipUpload] = useState(false)

  if (connecting) {
    const steps = getConnectionSteps(isSimulated, flashProgress)
    const percent = getConnectionProgressPercent(flashProgress)
    const activeStep = steps.find((step) => step.status === "active")
    const progressLabel =
      activeStep?.label ??
      (flashProgress?.phase === "ready"
        ? m.common_ready()
        : m.onboarding_connecting_fallback())

    return (
      <section
        aria-label={m.onboarding_section_connecting_aria()}
        className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center py-4"
      >
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>
                {isSimulated
                  ? m.onboarding_connecting_demo_title()
                  : m.onboarding_connecting_ble_title()}
              </CardTitle>
              <Badge variant="outline">
                {isSimulated ? <PlayIcon /> : <BluetoothIcon />}
                {isSimulated ? m.common_demo() : m.common_bluetooth()}
              </Badge>
            </div>
            <CardDescription>
              {flashProgress?.phase === "uploading"
                ? m.onboarding_connecting_uploading_description()
                : isSimulated
                  ? m.onboarding_connecting_demo_description()
                  : m.onboarding_connecting_ble_description()}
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
                  {step.detail && <Text variant="mono">{step.detail}</Text>}
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </section>
    )
  }

  const physicalChecklist = getPhysicalChecklist()
  const demoHighlights = getDemoHighlights()
  const testedHubs = getTestedHubs()
  const testedMotors = getTestedMotors()
  const testedSensors = getTestedSensors()

  return (
    <section
      aria-label={m.onboarding_section_connect_aria()}
      className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center gap-4 py-4"
    >
      <div className="mx-auto flex max-w-xl flex-col items-center gap-3 pb-2 text-center">
        <img
          src="/favicon.svg"
          alt=""
          aria-hidden="true"
          className="size-16 shrink-0 drop-shadow-sm"
        />
        <div className="flex flex-col items-center gap-1.5">
          <Text
            as="h2"
            variant="title"
            className="text-2xl tracking-tight sm:text-3xl"
          >
            {m.app_name()}
          </Text>
          <Text
            variant="body"
            tone="muted"
            className="text-base leading-relaxed text-balance"
          >
            {m.onboarding_hero_tagline()}
          </Text>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card
          className={cn(
            "relative justify-between overflow-hidden",
            webBluetoothSupported &&
              "border-primary/50 bg-linear-to-b from-primary/[0.07] via-transparent to-transparent ring-1 ring-primary/20 dark:from-primary/15"
          )}
        >
          <div className="flex flex-col gap-4">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <BluetoothIcon className="size-4 text-primary" />
                  {m.onboarding_connect_title()}
                </CardTitle>
                <Badge
                  variant={webBluetoothSupported ? "outline" : "destructive"}
                >
                  {webBluetoothSupported
                    ? m.common_bluetooth()
                    : webBluetoothStatus === "insecure"
                      ? m.onboarding_badge_https_required()
                      : m.onboarding_badge_unsupported_browser()}
                </Badge>
              </div>
            </CardHeader>

            <CardContent>
              {!webBluetoothSupported && (
                <Alert variant="destructive">
                  <AlertCircleIcon />
                  <AlertTitle>
                    {webBluetoothStatus === "insecure"
                      ? m.onboarding_alert_insecure_title()
                      : m.onboarding_alert_unsupported_title()}
                  </AlertTitle>
                  <AlertDescription>
                    {webBluetoothStatus === "insecure"
                      ? m.onboarding_alert_insecure_description()
                      : m.onboarding_alert_unsupported_description()}
                  </AlertDescription>
                </Alert>
              )}

              <ol className="flex flex-col gap-2.5">
                {physicalChecklist.map((item) => (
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

          <CardFooter className="flex-col items-stretch gap-3 border-t border-border pt-3">
            <label
              className={cn(
                "flex items-center gap-2.5 text-sm text-foreground select-none",
                !webBluetoothSupported && "cursor-not-allowed opacity-50"
              )}
            >
              <Checkbox
                checked={skipUpload}
                disabled={!webBluetoothSupported}
                onCheckedChange={(checked) => setSkipUpload(checked === true)}
              />
              <span>{m.onboarding_skip_upload_label()}</span>
            </label>
            <Button
              variant={webBluetoothSupported ? "default" : "outline"}
              disabled={!webBluetoothSupported}
              onClick={() => onConnectReal({ skipUpload })}
            >
              <BluetoothIcon data-icon="inline-start" />
              {m.onboarding_connect_button()}
            </Button>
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
                  {m.onboarding_demo_title()}
                </CardTitle>
                <Badge variant="secondary">{m.onboarding_demo_badge()}</Badge>
              </div>
            </CardHeader>

            <CardContent>
              <ul className="flex flex-col gap-2.5">
                {demoHighlights.map((item) => (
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
              {m.onboarding_demo_button()}
            </Button>
          </CardFooter>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <CpuIcon className="size-4 text-primary" />
              {m.onboarding_supported_hardware_title()}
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
              {m.onboarding_install_firmware_link()}
              <ExternalLinkIcon data-icon="inline-end" />
            </Button>
          </div>
          <CardDescription>
            {m.onboarding_supported_hardware_description()}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <Table aria-label={m.onboarding_supported_hardware_title()}>
            <TableBody>
              <TableRow>
                <TableHead scope="row" className="w-px">
                  {m.onboarding_tested_hubs_label()}
                </TableHead>
                <TableCell className="whitespace-normal">
                  <div className="flex flex-wrap gap-1.5">
                    {testedHubs.map((hub) => (
                      <Badge
                        key={hub.name}
                        variant="outline"
                        className="text-xs font-normal"
                      >
                        {hub.name}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
              </TableRow>
              <TableRow>
                <TableHead scope="row" className="w-px">
                  {m.onboarding_tested_motors_label()}
                </TableHead>
                <TableCell className="whitespace-normal">
                  <div className="flex flex-wrap gap-1.5">
                    {testedMotors.map((motor) => (
                      <Badge
                        key={motor.name}
                        variant="outline"
                        className="text-xs font-normal"
                      >
                        {motor.name}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
              </TableRow>
              <TableRow>
                <TableHead scope="row" className="w-px">
                  {m.onboarding_tested_sensors_label()}
                </TableHead>
                <TableCell className="whitespace-normal">
                  <div className="flex flex-wrap gap-1.5">
                    {testedSensors.map((sensor) => (
                      <Badge
                        key={sensor.name}
                        variant="outline"
                        className="text-xs font-normal"
                      >
                        {sensor.name}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
              </TableRow>
              <TableRow>
                <TableHead scope="row" className="w-px">
                  {m.onboarding_tested_firmware_label()}
                </TableHead>
                <TableCell>
                  <Badge variant="secondary" className="text-xs font-normal">
                    {TESTED_FIRMWARE}
                  </Badge>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </section>
  )
}
