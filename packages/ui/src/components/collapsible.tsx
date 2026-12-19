import type * as React from "react"
import {
  Collapsible as CollapsibleRoot,
  CollapsiblePanel as CollapsiblePanelPrimitive,
  CollapsibleTrigger as CollapsibleTriggerPrimitive,
} from "@ui-sdk/react/collapsible"
import { cn } from "cn"

const Collapsible = CollapsibleRoot
const CollapsibleTrigger = CollapsibleTriggerPrimitive

function CollapsiblePanel({
  className,
  ...props
}: React.ComponentProps<typeof CollapsiblePanelPrimitive>) {
  return (
    <CollapsiblePanelPrimitive
      className={cn("overflow-hidden", className)}
      {...props}
    />
  )
}

export { Collapsible, CollapsiblePanel, CollapsibleTrigger }
