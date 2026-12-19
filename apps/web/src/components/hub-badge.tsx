export interface HubBadgeInfo {
  readonly name: string
  readonly color: string
}

export function HubBadge({ name, color }: HubBadgeInfo) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-sm border border-border bg-secondary/70 px-1.5 py-0.5 text-xs font-medium text-foreground">
      <span
        aria-hidden="true"
        className="size-2 shrink-0 rounded-full"
        style={{ backgroundColor: color }}
      />
      <span className="max-w-36 truncate">{name}</span>
    </span>
  )
}
