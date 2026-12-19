import type { HubImuSnapshot } from "@workspace/client"

interface ImuHorizonProps {
  imu: HubImuSnapshot
}

export function ImuHorizon({ imu }: ImuHorizonProps) {
  const pitchOffset = Math.max(-24, Math.min(24, imu.pitch * 0.7))

  return (
    <div className="instrument-screen flex items-center justify-between gap-4 rounded-xl p-3.5">
      <div className="relative flex size-22 shrink-0 items-center justify-center rounded-full border border-sky-400/35 bg-slate-950 shadow-[inset_0_2px_10px_rgba(0,0,0,0.85),0_0_16px_rgba(56,189,248,0.12)]">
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
            <g transform={`rotate(${-imu.roll} 50 50) translate(0 ${pitchOffset})`}>
              <rect x="-20" y="-40" width="140" height="90" fill="#38bdf8" opacity="0.24" />
              <rect x="-20" y="50" width="140" height="90" fill="#6366f1" opacity="0.28" />
              <line
                x1="-20"
                y1="50"
                x2="120"
                y2="50"
                stroke="#38bdf8"
                strokeWidth="1.6"
              />
              <line
                x1="34"
                y1="38"
                x2="66"
                y2="38"
                stroke="rgba(186,230,253,0.45)"
                strokeWidth="1"
              />
              <line
                x1="34"
                y1="62"
                x2="66"
                y2="62"
                stroke="rgba(199,210,254,0.45)"
                strokeWidth="1"
              />
            </g>
          </g>

          <path
            d="M26 50 L42 50 M58 50 L74 50 M50 45 L50 55"
            stroke="#f8fafc"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="50" cy="50" r="2.5" fill="#38bdf8" />

          <g transform={`rotate(${imu.heading} 50 50)`}>
            <polygon points="50,3 46.5,10 53.5,10" fill="#38bdf8" />
          </g>
        </svg>
      </div>

      <div className="flex flex-1 flex-col gap-2">
        <span className="text-[10px] font-medium tracking-widest text-neutral-400 uppercase">
          IMU Attitude
        </span>
        <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
          <div className="flex flex-col">
            <span className="text-[10px] text-neutral-400">PITCH</span>
            <span className="text-sm font-semibold text-neutral-100">
              {imu.pitch}°
            </span>
          </div>
          <div className="flex flex-col">
            <span className="text-[10px] text-neutral-400">ROLL</span>
            <span className="text-sm font-semibold text-neutral-100">
              {imu.roll}°
            </span>
          </div>
          <div className="flex flex-col">
            <span className="text-[10px] text-neutral-400">HDG</span>
            <span className="text-sm font-semibold text-sky-400">
              {imu.heading}°
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
