import { describe, it, expect, vi, afterEach } from "vite-plus/test"
import { act, renderHook } from "@testing-library/react"
import { useIsMobile } from "../../hooks/use-mobile"

describe("useIsMobile", () => {
  const originalInnerWidth = window.innerWidth

  afterEach(() => {
    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: originalInnerWidth,
    })
    vi.restoreAllMocks()
  })

  it("returns true below 768px and reacts to media query changes", () => {
    let changeHandler: (() => void) | undefined
    vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn((_event: string, cb: EventListenerOrEventListenerObject) => {
        if (typeof cb === "function") {
          changeHandler = cb as () => void
        }
      }),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))

    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 1024,
    })

    const { result } = renderHook(() => useIsMobile())
    expect(result.current).toBe(false)

    act(() => {
      Object.defineProperty(window, "innerWidth", {
        writable: true,
        configurable: true,
        value: 500,
      })
      changeHandler?.()
    })

    expect(result.current).toBe(true)
  })
})
