import { useState } from "react"
import {
  HubCommandCancelledError,
  type Motor,
  type MotorSnapshot,
  type StopModeName,
} from "@workspace/client"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Input } from "@workspace/ui/components/input"
import { Separator } from "@workspace/ui/components/separator"
import { Slider } from "@workspace/ui/components/slider"
import {
  PlayIcon,
  RotateCcwIcon,
  SquareIcon,
} from "lucide-react"

interface MotorCardProps {
  motor: Motor
  state: MotorSnapshot
}

export function MotorCard({ motor, state }: MotorCardProps) {
  const [targetSpeed, setTargetSpeed] = useState(0)
  const [runAngleSpeed, setRunAngleSpeed] = useState("500")
  const [runAngleDeg, setRunAngleDeg] = useState("90")
  const [rpcStatus, setRpcStatus] = useState<string | null>(null)

  const maxSpeed = state.limits?.speed ?? 1000

  const handleSpeedSlider = (values: number[]) => {
    const speed = values[0] ?? 0
    setTargetSpeed(speed)
    motor.run(speed)
  }

  const handleStop = async (mode: StopModeName) => {
    setTargetSpeed(0)
    try {
      await motor.stop(mode)
      setRpcStatus(`Stopped (${mode})`)
    } catch (err) {
      setRpcStatus(err instanceof Error ? err.message : String(err))
    }
  }

  const handleRunAngle = async () => {
    const speed = Number(runAngleSpeed) || 500
    const angle = Number(runAngleDeg) || 90
    setRpcStatus(`Running ${angle}° @ ${speed}°/s…`)
    try {
      await motor.runAngle(speed, angle, "hold")
      setRpcStatus(`Completed ${angle}° move`)
    } catch (err) {
      if (err instanceof HubCommandCancelledError) {
        setRpcStatus("Move preempted")
      } else {
        setRpcStatus(err instanceof Error ? err.message : String(err))
      }
    }
  }

  const handleResetAngle = async () => {
    try {
      await motor.resetAngle(0)
      setRpcStatus("Angle reset to 0°")
    } catch (err) {
      setRpcStatus(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <CardTitle>Motor Port {state.port}</CardTitle>
            <CardDescription>
              {state.limits
                ? `Limits: ${state.limits.speed}°/s · ${state.limits.acceleration}°/s² · ${state.limits.torque} mNm`
                : "Powered Up Motor"}
            </CardDescription>
          </div>
          <div className="flex items-center gap-1.5">
            {state.busy && <Badge variant="default">Busy</Badge>}
            {state.stalled && <Badge variant="destructive">Stalled</Badge>}
            {!state.busy && !state.stalled && (
              <Badge variant="secondary">Idle</Badge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-border p-3 font-mono text-xs">
          <div className="flex flex-col">
            <span className="text-muted-foreground">Angle</span>
            <span className="text-sm font-semibold text-foreground">
              {state.angle}°
            </span>
          </div>
          <div className="flex flex-col">
            <span className="text-muted-foreground">Speed</span>
            <span className="text-sm font-semibold text-foreground">
              {state.speed}°/s
            </span>
          </div>
          <div className="flex flex-col">
            <span className="text-muted-foreground">Load</span>
            <span className="text-sm font-semibold text-foreground">
              {state.load} mNm
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Target Speed (coalesced)</span>
            <span className="font-mono text-foreground">{targetSpeed}°/s</span>
          </div>
          <Slider
            min={-maxSpeed}
            max={maxSpeed}
            step={25}
            value={[targetSpeed]}
            onValueChange={handleSpeedSlider}
            thumbLabel={`Motor ${state.port} speed`}
          />
          <div className="flex flex-wrap gap-1.5">
            <Button
              variant="outline"
              size="xs"
              onClick={() => void handleStop("coast")}
            >
              <SquareIcon data-icon="inline-start" />
              Coast
            </Button>
            <Button
              variant="secondary"
              size="xs"
              onClick={() => void handleStop("brake")}
            >
              <SquareIcon data-icon="inline-start" />
              Brake
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={() => void handleStop("hold")}
            >
              <SquareIcon data-icon="inline-start" />
              Hold
            </Button>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => void handleResetAngle()}
            >
              <RotateCcwIcon data-icon="inline-start" />
              Zero Angle
            </Button>
          </div>
        </div>

        <Separator />

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Run Angle (queued RPC)
          </span>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              aria-label={`Motor ${state.port} runAngle speed`}
              value={runAngleSpeed}
              onChange={(e) => setRunAngleSpeed(e.target.value)}
              placeholder="Speed"
            />
            <Input
              type="number"
              aria-label={`Motor ${state.port} runAngle degrees`}
              value={runAngleDeg}
              onChange={(e) => setRunAngleDeg(e.target.value)}
              placeholder="Angle"
            />
            <Button size="sm" onClick={() => void handleRunAngle()}>
              <PlayIcon data-icon="inline-start" />
              Run
            </Button>
          </div>
          {rpcStatus && (
            <span className="text-xs text-muted-foreground">{rpcStatus}</span>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
