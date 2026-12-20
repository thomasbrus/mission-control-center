import {
  bindDrag,
  createChange,
  createCommit,
  definePrimitive,
  isRTL,
  type ChangeDetails,
  type CommitDetails,
} from "@ui-sdk/core"

export type SteeringDialChangeReason =
  "drag" | "track-press" | "step-key" | "escape-key" | "reset" | "imperative"

export type SteeringDialOptions = {
  value?: number
  defaultValue?: number
  min?: number
  max?: number
  step?: number
  springReturn?: boolean
  disabled?: boolean
  onValueChange?: (
    value: number,
    details: ChangeDetails<SteeringDialChangeReason>
  ) => void
  onValueCommit?: (
    value: number,
    details: CommitDetails<SteeringDialChangeReason>
  ) => void
}

type SteeringDialState = {
  value: number
  min: number
  max: number
  step: number
  springReturn: boolean
  disabled: boolean
  dragging: boolean
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val))
}

function snap(val: number, min: number, max: number, step: number): number {
  const clamped = clamp(val, min, max)
  if (step <= 0) return clamped
  const snapped = Math.round(clamped / step) * step
  const clean = clamp(Math.round(snapped * 1000) / 1000, min, max)
  return Object.is(clean, -0) ? 0 : clean
}

function formatAngle(value: number): string {
  if (value === 0) return "0°"
  return value > 0 ? `+${value}°` : `${value}°`
}

export const steeringDial = definePrimitive({
  name: "steering-dial",
  options: {
    value: "value",
    defaultValue: "value",
    min: "number",
    max: "number",
    step: "number",
    springReturn: "boolean",
    disabled: "boolean",
    onValueChange: "callback",
    onValueCommit: "callback",
  },
  state: (options: SteeringDialOptions): SteeringDialState => {
    const min = options.min ?? -90
    const max = options.max ?? 90
    const step = options.step ?? 5
    return {
      value: snap(options.value ?? options.defaultValue ?? 0, min, max, step),
      min,
      max,
      step,
      springReturn: options.springReturn ?? true,
      disabled: options.disabled ?? false,
      dragging: false,
    }
  },
  sync: (options) => {
    const min = options.min ?? -90
    const max = options.max ?? 90
    const step = options.step ?? 5
    return {
      ...(options.value !== undefined
        ? { value: snap(options.value, min, max, step) }
        : {}),
      min,
      max,
      step,
      springReturn: options.springReturn ?? true,
      disabled: options.disabled ?? false,
    }
  },
  api: (context) => {
    const change = createChange(context)
    const commit = createCommit(context)
    let stopDrag: (() => void) | undefined

    context.onDestroy(() => {
      stopDrag?.()
      stopDrag = undefined
    })

    const applyValue = (
      raw: number,
      reason: SteeringDialChangeReason,
      event?: Event,
      continuous = false
    ): number => {
      const { min, max, step, value } = context.store.get()
      const next = continuous
        ? snap(raw, min, max, 1)
        : snap(raw, min, max, step)
      if (next !== value) {
        change("value", next, { reason, event })
      }
      return next
    }

    const center = (
      reason: SteeringDialChangeReason = "imperative",
      event?: Event
    ) => {
      const { min, max, step } = context.store.get()
      const neutral = snap(0, min, max, step)
      applyValue(neutral, reason, event)
      commit("value", neutral, { reason, event })
    }

    const valueFromPointer = (
      clientX: number,
      clientY: number,
      el: HTMLElement
    ): number => {
      const { min, max } = context.store.get()
      const rect = el.getBoundingClientRect()
      const width = rect.width || 1
      const height = rect.height || 1
      const cx = rect.left + width / 2
      const cy = rect.top + height * 0.78
      const dx = clientX - cx
      const dy = cy - clientY
      const rtl = isRTL(el)

      let normalized: number
      if (Math.hypot(dx, dy) < 8) {
        normalized = clamp(dx / (width / 2), -1, 1)
      } else {
        const angle = Math.atan2(dx, dy)
        normalized = clamp(angle / (Math.PI / 2), -1, 1)
      }
      if (rtl) {
        normalized = -normalized
      }
      const mid = (min + max) / 2
      const half = (max - min) / 2
      return mid + normalized * half
    }

    return {
      setValue: (next: number) => {
        if (context.store.get().disabled) return
        const resolved = applyValue(next, "imperative")
        commit("value", resolved, { reason: "imperative" })
      },
      center: () => {
        if (context.store.get().disabled) return
        center("imperative")
      },
      pointerdown: (event: PointerEvent, el: HTMLElement) => {
        if (context.store.get().disabled || event.button !== 0) return
        stopDrag?.()
        el.focus({ preventScroll: true })
        context.store.set({ dragging: true })
        applyValue(
          valueFromPointer(event.clientX, event.clientY, el),
          "track-press",
          event,
          true
        )
        stopDrag = bindDrag(el, event, {
          threshold: 0,
          cancelOnEscape: true,
          onMove: ({ x, y, event: moveEvent }) => {
            applyValue(valueFromPointer(x, y, el), "drag", moveEvent, true)
          },
          onEnd: (endEvent, canceled) => {
            stopDrag = undefined
            context.store.set({ dragging: false })
            if (canceled || context.store.get().springReturn) {
              center(canceled ? "reset" : "drag", endEvent)
              return
            }
            commit("value", context.store.get().value, {
              reason: "drag",
              event: endEvent,
            })
          },
        })
      },
      keydown: (event: KeyboardEvent, el: HTMLElement | null) => {
        const state = context.store.get()
        if (state.disabled) return
        const rtl = el ? isRTL(el) : false
        const largeStep = Math.max(
          state.step,
          Math.round((state.max - state.min) / 10)
        )
        let next: number | undefined

        switch (event.key) {
          case "ArrowRight":
            next = state.value + (rtl ? -state.step : state.step)
            break
          case "ArrowLeft":
            next = state.value + (rtl ? state.step : -state.step)
            break
          case "ArrowUp":
            next = state.value + state.step
            break
          case "ArrowDown":
            next = state.value - state.step
            break
          case "PageUp":
            next = state.value + largeStep
            break
          case "PageDown":
            next = state.value - largeStep
            break
          case "Home":
            next = state.min
            break
          case "End":
            next = state.max
            break
          case "Escape":
            event.preventDefault()
            center("escape-key", event)
            return
          case "0":
            event.preventDefault()
            center("step-key", event)
            return
          default:
            return
        }

        event.preventDefault()
        const resolved = applyValue(next, "step-key", event)
        commit("value", resolved, { reason: "step-key", event })
      },
      blur: () => {
        const state = context.store.get()
        if (state.springReturn && !state.dragging && state.value !== 0) {
          center("reset")
        }
      },
    }
  },
  slots: (slot) => ({
    root: slot({
      attrs: (state) => {
        const range = state.max - state.min || 1
        const ratio = clamp((state.value - state.min) / range, 0, 1)
        const normalized = clamp(ratio * 2 - 1, -1, 1)
        return {
          "data-active": state.value !== 0 ? "" : undefined,
          "data-dragging": state.dragging ? "" : undefined,
          "data-disabled": state.disabled ? "" : undefined,
          style: `--steering-ratio:${normalized}`,
        }
      },
    }),
    control: slot({
      role: "slider",
      focus: "tab-stop",
      keys: [
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "PageUp",
        "PageDown",
        "Home",
        "End",
        "Escape",
        "0",
      ],
      attrs: (state) => ({
        tabindex: state.disabled ? undefined : "0",
        "aria-orientation": "horizontal",
        "aria-valuemin": String(state.min),
        "aria-valuemax": String(state.max),
        "aria-valuenow": String(state.value),
        "aria-valuetext": formatAngle(state.value),
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-active": state.value !== 0 ? "" : undefined,
        "data-dragging": state.dragging ? "" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
        style: "touch-action:none",
      }),
      on: {
        pointerdown: (event, { el, api }) => {
          if (el) api.pointerdown(event, el)
        },
        keydown: (event, { el, api }) => api.keydown(event, el ?? null),
        blur: (_event, { api }) => api.blur(),
      },
    }),
  }),
  agent: {
    actions: ["setValue", "center"],
  },
})
