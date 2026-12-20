import type * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const textVariants = cva("", {
  variants: {
    variant: {
      title: "text-base font-semibold text-foreground",
      heading: "text-sm font-semibold text-foreground",
      label: "text-sm font-medium text-foreground",
      body: "text-sm text-foreground",
      muted: "text-sm text-muted-foreground",
      eyebrow:
        "text-[11px] font-medium tracking-wider text-muted-foreground uppercase",
      caption: "text-xs text-foreground uppercase",
      metric: "text-base font-semibold text-foreground",
      mono: "font-mono text-xs text-foreground tabular-nums",
    },
    tone: {
      default: "text-foreground",
      muted: "text-muted-foreground",
      primary: "text-primary",
      destructive: "text-destructive",
      inherit: "text-inherit",
    },
    weight: {
      normal: "font-normal",
      medium: "font-medium",
      semibold: "font-semibold",
      bold: "font-bold",
    },
  },
  defaultVariants: {
    variant: "body",
  },
})

type TextVariant = NonNullable<VariantProps<typeof textVariants>["variant"]>

const defaultElement = {
  title: "h2",
  heading: "h3",
  label: "span",
  body: "p",
  muted: "p",
  eyebrow: "span",
  caption: "span",
  metric: "span",
  mono: "span",
} as const satisfies Record<TextVariant, React.ElementType>

type TextProps<T extends React.ElementType = "p"> = VariantProps<
  typeof textVariants
> & {
  as?: T
} & Omit<React.ComponentPropsWithoutRef<T>, "as">

function Text<T extends React.ElementType = "p">({
  as,
  variant = "body",
  tone,
  weight,
  className,
  ...props
}: TextProps<T>) {
  const Component: React.ElementType = as ?? defaultElement[variant ?? "body"]

  return (
    <Component
      data-slot="text"
      className={cn(textVariants({ variant, tone, weight }), className)}
      {...props}
    />
  )
}

export { Text, textVariants, type TextProps }
