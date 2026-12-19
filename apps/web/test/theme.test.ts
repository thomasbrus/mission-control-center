import { runInNewContext } from "node:vm"
import { afterEach, describe, expect, it, vi } from "vitest"

import { saveDarkMode, THEME_INIT_SCRIPT } from "../src/lib/theme"

const storageKey = "pybricks-control-center-theme"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("theme persistence", () => {
  it.each([
    ["light", false],
    ["dark", true],
    [null, true],
    ["invalid", true],
  ])("applies stored theme %s before rendering", (stored, expectedDark) => {
    const toggle = vi.fn()
    runInNewContext(THEME_INIT_SCRIPT, {
      localStorage: { getItem: vi.fn(() => stored) },
      document: { documentElement: { classList: { toggle } } },
    })

    expect(toggle).toHaveBeenCalledWith("dark", expectedDark)
  })

  it.each([true, false])("applies and saves dark mode %s", (dark) => {
    const toggle = vi.fn()
    const setItem = vi.fn()
    vi.stubGlobal("document", { documentElement: { classList: { toggle } } })
    vi.stubGlobal("localStorage", { setItem })

    saveDarkMode(dark)

    expect(toggle).toHaveBeenCalledWith("dark", dark)
    expect(setItem).toHaveBeenCalledWith(storageKey, dark ? "dark" : "light")
  })

  it.each([true, false])("restores selected dark mode %s on reload", (dark) => {
    const values = new Map<string, string>()
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    }
    const toggle = vi.fn()
    const document = { documentElement: { classList: { toggle } } }
    vi.stubGlobal("document", document)
    vi.stubGlobal("localStorage", storage)

    saveDarkMode(dark)
    toggle.mockClear()
    runInNewContext(THEME_INIT_SCRIPT, { document, localStorage: storage })

    expect(toggle).toHaveBeenCalledWith("dark", dark)
  })

  it("reports storage read failures without changing the default theme", () => {
    const toggle = vi.fn()
    const error = new Error("storage unavailable")
    const log = vi.fn()
    runInNewContext(THEME_INIT_SCRIPT, {
      localStorage: {
        getItem: () => {
          throw error
        },
      },
      document: { documentElement: { classList: { toggle } } },
      console: { error: log },
    })

    expect(toggle).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalledWith("Failed to load theme preference", error)
  })

  it("keeps the selected mode and reports storage failures", () => {
    const toggle = vi.fn()
    const error = new Error("storage unavailable")
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    vi.stubGlobal("document", { documentElement: { classList: { toggle } } })
    vi.stubGlobal("localStorage", {
      setItem: () => {
        throw error
      },
    })

    saveDarkMode(false)

    expect(toggle).toHaveBeenCalledWith("dark", false)
    expect(log).toHaveBeenCalledWith("Failed to save theme preference", error)
  })
})
