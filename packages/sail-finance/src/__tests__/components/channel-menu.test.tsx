import { describe, it, expect, vi } from "vite-plus/test"
import { render, screen, fireEvent } from "@testing-library/react"
import type { BrowserTypes } from "@finos/fdc3"
import { ChannelMenu } from "../../components/channel-selector/ChannelMenu"

const CHANNELS: BrowserTypes.Channel[] = [
  { id: "red", type: "user", displayMetadata: { name: "Red", color: "#ef4444" } },
  { id: "blue", type: "user", displayMetadata: { name: "Blue", color: "#3b82f6" } },
]

describe("ChannelMenu", () => {
  it("renders accessible menu roles, selects and toggles channels, and leaves channels", () => {
    const onChannelSelect = vi.fn()
    const onOpenChange = vi.fn()

    render(
      <ChannelMenu
        trigger={<button type="button">Open</button>}
        channels={CHANNELS}
        selectedChannelId="red"
        onChannelSelect={onChannelSelect}
        open={true}
        onOpenChange={onOpenChange}
      />,
    )

    expect(screen.getByRole("menu")).toBeTruthy()
    const redItem = screen.getByRole("menuitemradio", { name: "Red" })
    const blueItem = screen.getByRole("menuitemradio", { name: "Blue" })
    expect(redItem.getAttribute("aria-checked")).toBe("true")
    expect(blueItem.getAttribute("aria-checked")).toBe("false")

    fireEvent.click(blueItem)
    expect(onChannelSelect).toHaveBeenCalledWith("blue")
    expect(onOpenChange).toHaveBeenCalledWith(false)

    // Clicking the already selected channel leaves it (null)
    fireEvent.click(redItem)
    expect(onChannelSelect).toHaveBeenCalledWith(null)

    const leaveItem = screen.getByRole("menuitem", { name: "Leave Channel" })
    fireEvent.click(leaveItem)
    expect(onChannelSelect).toHaveBeenCalledWith(null)
  })

  it("renders empty message and error dismissal action", () => {
    const onDismissError = vi.fn()
    render(
      <ChannelMenu
        trigger={<button type="button">Open</button>}
        channels={[]}
        open={true}
        error="Channel error"
        onDismissError={onDismissError}
      />,
    )

    expect(screen.getByText("No channels available")).toBeTruthy()
    expect(screen.getByText("Channel error")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }))
    expect(onDismissError).toHaveBeenCalledTimes(1)
  })
})
