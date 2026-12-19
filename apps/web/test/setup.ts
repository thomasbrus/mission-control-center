import "@testing-library/jest-dom/vitest"
import { cleanup } from "@testing-library/react"
import { afterEach, vi } from "vitest"

function installDefaultMatchMedia() {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  })
}

if (typeof window !== "undefined") {
  installDefaultMatchMedia()

  window.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  Element.prototype.scrollIntoView = () => undefined
  window.scrollTo = () => undefined
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  if (typeof window !== "undefined") {
    installDefaultMatchMedia()
    localStorage.clear()
  }
})
