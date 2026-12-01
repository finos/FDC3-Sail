import { describe, expect, it, vi } from "vite-plus/test"
import { SERVER_INSTANCE, createSailPlatformBus } from "../index"

describe("createSailPlatformBus", () => {
  it("delivers posts to subscribers and unsubscribes cleanly", async () => {
    const bus = createSailPlatformBus()
    const seen: Array<{ message: object; peer: string }> = []
    const stop = bus.subscribe((message, instanceId) => {
      seen.push({ message, peer: instanceId })
    })

    await bus.post({ type: "hello" }, "app-1")
    expect(seen).toEqual([{ message: { type: "hello" }, peer: "app-1" }])

    stop()
    await bus.post({ type: "ignored" }, SERVER_INSTANCE)
    expect(seen).toHaveLength(1)
  })

  it("awaits async subscribers in registration order", async () => {
    const bus = createSailPlatformBus()
    const order: string[] = []
    bus.subscribe(async () => {
      order.push("a-start")
      await Promise.resolve()
      order.push("a-end")
    })
    bus.subscribe(() => {
      order.push("b")
    })

    await bus.post({ type: "x" }, SERVER_INSTANCE)
    expect(order).toEqual(["a-start", "a-end", "b"])
  })

  it("logs via console.log", () => {
    const bus = createSailPlatformBus()
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    bus.log("ping")
    expect(log).toHaveBeenCalledWith("ping")
    log.mockRestore()
  })
})
