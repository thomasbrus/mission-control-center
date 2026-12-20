import {
  createArea,
  createChange,
  createCommit,
  definePrimitive,
  type AreaReason,
  type AreaValue,
  type ChangeDetails,
  type CommitDetails,
} from "@ui-sdk/core"

export type JoystickValue = AreaValue

// "reset" covers blur spring-return; "escape-key" and "step-key" cover keyboard centering.
export type JoystickChangeReason = AreaReason | "escape-key" | "reset"

export type JoystickOptions = {
  value?: JoystickValue
  defaultValue?: JoystickValue
  onValueChange?: (
    value: JoystickValue,
    details: ChangeDetails<JoystickChangeReason>
  ) => void
  onValueCommit?: (
    value: JoystickValue,
    details: CommitDetails<JoystickChangeReason>
  ) => void
  springReturn?: boolean
  step?: number
  disabled?: boolean
  xLabel?: string
  yLabel?: string
}

type JoystickState = {
  value: JoystickValue
  dragging: boolean
  disabled: boolean
  springReturn: boolean
  step: number
  xLabel: string
  yLabel: string
}

function clampToUnitCircle(point: JoystickValue): JoystickValue {
  let x = Number.isFinite(point.x) ? point.x : 0
  let y = Number.isFinite(point.y) ? point.y : 0
  const dist = Math.hypot(x, y)
  if (dist > 1) {
    x /= dist
    y /= dist
  }
  const rx = Math.round(x * 1000) / 1000
  const ry = Math.round(y * 1000) / 1000
  return {
    x: Object.is(rx, -0) ? 0 : rx,
    y: Object.is(ry, -0) ? 0 : ry,
  }
}

function formatAxisPercent(value: number): string {
  const pct = Math.round(value * 100)
  return pct > 0 ? `+${pct}%` : `${pct}%`
}

const ZERO: JoystickValue = { x: 0, y: 0 }

export const joystick = definePrimitive({
  name: "joystick",
  options: {
    value: "value",
    defaultValue: "value",
    onValueChange: "callback",
    onValueCommit: "callback",
    springReturn: "boolean",
    step: "number",
    disabled: "boolean",
    xLabel: "string",
    yLabel: "string",
  },
  state: (options: JoystickOptions): JoystickState => ({
    value: clampToUnitCircle(options.value ?? options.defaultValue ?? ZERO),
    dragging: false,
    disabled: options.disabled ?? false,
    springReturn: options.springReturn ?? true,
    step: options.step ?? 0.15,
    xLabel: options.xLabel ?? "Turn",
    yLabel: options.yLabel ?? "Throttle",
  }),
  sync: (options) => ({
    ...(options.value !== undefined
      ? { value: clampToUnitCircle(options.value) }
      : {}),
    disabled: options.disabled ?? false,
    springReturn: options.springReturn ?? true,
    step: options.step ?? 0.15,
    xLabel: options.xLabel ?? "Turn",
    yLabel: options.yLabel ?? "Throttle",
  }),
  api: (context) => {
    const change = createChange(context)
    const commit = createCommit(context)

    const setValue = (
      next: JoystickValue,
      details: { reason: JoystickChangeReason; event?: Event }
    ): boolean => {
      if (context.store.get().disabled) return false
      const clamped = clampToUnitCircle(next)
      const current = context.store.get().value
      if (current.x === clamped.x && current.y === clamped.y) {
        return false
      }
      return change("value", clamped, details)
    }

    const center = (
      reason: JoystickChangeReason = "imperative",
      event?: Event
    ) => {
      const current = context.store.get().value
      if (current.x !== 0 || current.y !== 0) {
        change("value", ZERO, { reason, event })
      }
      commit("value", ZERO, { reason, event })
    }

    const area = createArea(context, {
      value: (state) => state.value,
      set: (next, details) => setValue(next, details),
      x: () => ({
        min: -1,
        max: 1,
        step: context.store.get().step,
        label: context.store.get().xLabel,
      }),
      y: () => ({
        min: -1,
        max: 1,
        step: context.store.get().step,
        label: context.store.get().yLabel,
      }),
      valueText: (value) => {
        const { xLabel, yLabel } = context.store.get()
        return `${yLabel} ${formatAxisPercent(value.y)}, ${xLabel} ${formatAxisPercent(value.x)}`
      },
      disabled: () => context.store.get().disabled,
      onCommit: (value, details) => {
        const wasDragging = context.store.get().dragging
        if (wasDragging) {
          context.store.set({ dragging: false })
        }
        if (
          context.store.get().springReturn &&
          (details.reason === "drag" || details.reason === "track-press")
        ) {
          center(details.reason, details.event)
          return
        }
        commit("value", clampToUnitCircle(value), details)
      },
    })

    const clearDrag = () => {
      if (!context.store.get().dragging) return
      context.store.set({ dragging: false })
      if (context.store.get().springReturn) {
        center("reset")
      }
    }

    let detachWindow: (() => void) | undefined
    const attachWindowSafety = () => {
      detachWindow?.()
      const handleUp = () => {
        detachWindow?.()
        detachWindow = undefined
        clearDrag()
      }
      window.addEventListener("pointerup", handleUp, { once: true })
      window.addEventListener("pointercancel", handleUp, { once: true })
      window.addEventListener("blur", handleUp, { once: true })
      detachWindow = () => {
        window.removeEventListener("pointerup", handleUp)
        window.removeEventListener("pointercancel", handleUp)
        window.removeEventListener("blur", handleUp)
      }
    }

    context.onDestroy(() => {
      detachWindow?.()
      detachWindow = undefined
    })

    return {
      area,
      setAxes: (x: number, y: number) => {
        const clamped = clampToUnitCircle({ x, y })
        setValue(clamped, { reason: "imperative" })
        commit("value", clamped, { reason: "imperative" })
      },
      center: () => center("imperative"),
      pointerdown: (event: PointerEvent, el: HTMLElement) => {
        if (context.store.get().disabled || event.button !== 0) return
        context.store.set({ dragging: true })
        attachWindowSafety()
        area.pointerdown(event, el)
      },
      keydown: (event: KeyboardEvent) => {
        if (context.store.get().disabled) return
        if (event.key === "Escape") {
          event.preventDefault()
          center("escape-key", event)
          return
        }
        if (event.key === "0" || event.key === " ") {
          event.preventDefault()
          center("step-key", event)
          return
        }
        area.keydown(event)
      },
      blur: () => {
        const state = context.store.get()
        if (state.springReturn && !state.dragging) {
          if (state.value.x !== 0 || state.value.y !== 0) {
            center("reset")
          }
        }
      },
    }
  },
  slots: (slot) => ({
    root: slot({
      attrs: (state) => {
        const active =
          Math.abs(state.value.x) > 0.01 || Math.abs(state.value.y) > 0.01
        return {
          "data-active": active ? "" : undefined,
          "data-dragging": state.dragging ? "" : undefined,
          "data-disabled": state.disabled ? "" : undefined,
          style: `--joystick-x:${state.value.x};--joystick-y:${state.value.y}`,
        }
      },
    }),
    surface: slot({
      attrs: (state) => ({
        "data-dragging": state.dragging ? "" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
        style: "touch-action:none",
      }),
      on: {
        pointerdown: (event, { el, api }) => {
          if (el) api.pointerdown(event, el)
        },
      },
    }),
    thumb: slot({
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
        " ",
      ],
      attrs: (state, { api }) => {
        const { role: _role, ...rest } = api.area.thumbAttrs(state)
        const active =
          Math.abs(state.value.x) > 0.01 || Math.abs(state.value.y) > 0.01
        return {
          ...rest,
          "aria-roledescription": "2-axis joystick",
          "data-active": active ? "" : undefined,
          "data-dragging": state.dragging ? "" : undefined,
          "data-disabled": state.disabled ? "" : undefined,
        }
      },
      on: {
        keydown: (event, { api }) => api.keydown(event),
        blur: (_event, { api }) => api.blur(),
      },
    }),
  }),
  agent: {
    actions: ["setAxes", "center"],
  },
})
