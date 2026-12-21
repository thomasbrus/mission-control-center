import type { HubImuSnapshot } from "@workspace/client"
import { Text } from "@workspace/ui/components/text"

import { m } from "../paraglide/messages"

interface ImuHorizonProps {
  imu: HubImuSnapshot
}

export function ImuHorizon({ imu }: ImuHorizonProps) {
  const pitchOffset = Math.max(-24, Math.min(24, imu.pitch * 0.7))

  return (
    <div className="instrument-screen flex flex-col justify-between gap-2 rounded-md p-3">
      <div className="flex items-baseline justify-between gap-2">
        <Text variant="caption">{m.imu_label()}</Text>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative flex size-20 shrink-0 items-center justify-center rounded-full border border-border bg-card dark:bg-background">
          <svg
            viewBox="0 0 100 100"
            className="size-full overflow-hidden rounded-full"
            aria-hidden="true"
          >
            <defs>
              <clipPath id="horizon-clip">
                <circle cx="50" cy="50" r="46" />
              </clipPath>
            </defs>

            <g clipPath="url(#horizon-clip)">
              <g
                transform={`rotate(${-imu.roll} 50 50) translate(0 ${pitchOffset})`}
              >
                <rect
                  x="-20"
                  y="-40"
                  width="140"
                  height="90"
                  fill="var(--primary)"
                  opacity="0.14"
                />
                <rect
                  x="-20"
                  y="50"
                  width="140"
                  height="90"
                  fill="var(--muted-foreground)"
                  opacity="0.18"
                />
                <line
                  x1="-20"
                  y1="50"
                  x2="120"
                  y2="50"
                  stroke="var(--primary)"
                  strokeWidth="1.6"
                />
                <line
                  x1="34"
                  y1="38"
                  x2="66"
                  y2="38"
                  stroke="var(--muted-foreground)"
                  opacity="0.55"
                  strokeWidth="1"
                />
                <line
                  x1="34"
                  y1="62"
                  x2="66"
                  y2="62"
                  stroke="var(--muted-foreground)"
                  opacity="0.55"
                  strokeWidth="1"
                />
              </g>
            </g>

            <path
              d="M26 50 L42 50 M58 50 L74 50 M50 45 L50 55"
              stroke="var(--foreground)"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <circle cx="50" cy="50" r="2.5" fill="var(--primary)" />

            <g transform={`rotate(${imu.heading} 50 50)`}>
              <polygon points="50,3 46.5,10 53.5,10" fill="var(--primary)" />
            </g>
          </svg>
        </div>

        <div className="grid flex-1 grid-cols-3 gap-1.5 font-mono tabular-nums">
          <div className="flex flex-col">
            <Text variant="caption">{m.imu_pitch()}</Text>
            <Text variant="metric" className="text-sm">
              {imu.pitch}°
            </Text>
          </div>
          <div className="flex flex-col">
            <Text variant="caption">{m.imu_roll()}</Text>
            <Text variant="metric" className="text-sm">
              {imu.roll}°
            </Text>
          </div>
          <div className="flex flex-col">
            <Text variant="caption">{m.imu_heading()}</Text>
            <Text variant="metric" tone="primary" className="text-sm">
              {imu.heading}°
            </Text>
          </div>
        </div>
      </div>
    </div>
  )
}
