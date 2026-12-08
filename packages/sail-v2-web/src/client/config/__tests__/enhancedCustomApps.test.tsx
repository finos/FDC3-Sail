import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { getClientState, getServerState } from "../../../common"
import { CustomAppList } from "../customApps"
import { EnhancedCustomAppList } from "../enhancedCustomApps"

vi.mock("../../../common", () => ({
  getClientState: vi.fn(),
  getServerState: vi.fn(),
}))

vi.mock("react-widgets/styles.css", () => ({}))

vi.mock("react-widgets/Combobox", () => ({
  default: ({
    value,
    onChange,
    data,
  }: {
    value: string
    onChange: (value: string) => void
    data: string[]
  }) => (
    <select aria-label="Intent" value={value} onChange={e => onChange(e.target.value)}>
      {data.map(item => (
        <option key={item} value={item}>
          {item}
        </option>
      ))}
    </select>
  ),
}))

vi.mock("react-widgets/Multiselect", () => ({
  default: ({
    value,
    onChange,
    data,
    onCreate,
  }: {
    value: string[]
    onChange: (value: string[]) => void
    data: string[]
    onCreate?: (val: string) => void
  }) => (
    <div>
      <select
        aria-label="Contexts"
        multiple
        value={value}
        onChange={e => onChange(Array.from(e.target.selectedOptions, opt => opt.value))}
      >
        {data.map(item => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
      {onCreate && (
        <button type="button" onClick={() => onCreate("custom.context")}>
          Create Context
        </button>
      )}
    </div>
  ),
}))

function setInputValue(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto =
    input instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event("input", { bubbles: true }))
  input.dispatchEvent(new Event("change", { bubbles: true }))
}

function setSelectValue(select: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value")?.set
  setter?.call(select, value)
  select.dispatchEvent(new Event("change", { bubbles: true }))
}

async function flushMicrotasks() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

describe("EnhancedCustomAppList UI", () => {
  const mockClientState = {
    getCustomApps: vi.fn(),
    setCustomApps: vi.fn(),
    setKnownApps: vi.fn(),
    getKnownApps: vi.fn(),
  }

  const mockServerState = {
    getApplications: vi.fn(),
  }

  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    vi.clearAllMocks()
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

    mockClientState.getCustomApps.mockReturnValue([])
    mockClientState.setCustomApps.mockResolvedValue(undefined)
    mockClientState.setKnownApps.mockResolvedValue(undefined)
    mockClientState.getKnownApps.mockReturnValue([])
    mockServerState.getApplications.mockResolvedValue([])
    ;(getClientState as ReturnType<typeof vi.fn>).mockReturnValue(mockClientState)
    ;(getServerState as ReturnType<typeof vi.fn>).mockReturnValue(mockServerState)

    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    container.remove()
  })

  function renderComponent() {
    act(() => {
      root.render(<EnhancedCustomAppList />)
    })
  }

  function findByText(text: string): HTMLElement | undefined {
    return Array.from(container.querySelectorAll("*")).find(
      el => el.childElementCount === 0 && el.textContent?.trim() === text,
    ) as HTMLElement | undefined
  }

  it("renders header and empty state add button (including via CustomAppList export)", () => {
    act(() => {
      root.render(<CustomAppList />)
    })

    expect(CustomAppList).toBe(EnhancedCustomAppList)
    expect(container.textContent).toContain("Custom Applications")
    expect(container.textContent).toContain("Click to Add A New Custom App")
  })

  it("adds a new app and immediately saves even while fields start empty", async () => {
    renderComponent()

    const addButton = findByText("Click to Add A New Custom App")!
    await act(async () => {
      addButton.click()
    })

    expect(mockClientState.setCustomApps).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain("App title is required")
    expect(container.textContent).toContain("URL is required for web apps")
    expect(container.textContent).toContain("Publisher is required")
  })

  it("preserves App ID input DOM focus across edits and flags duplicate IDs without wrong-card edits", async () => {
    mockClientState.getCustomApps.mockReturnValue([
      {
        appId: "existing-app",
        title: "Existing App",
        type: "web",
        details: { url: "https://example.com" },
        description: "Test app",
        publisher: "FINOS",
        version: "1.0.0",
        icons: [{ src: "/icons/control/choose-app.svg" }],
        screenshots: [{ src: "/images/screenshot.webp" }],
        interop: { intents: { listensFor: {} } },
      },
    ])

    renderComponent()

    const addButton = findByText("Click to Add A New Custom App")!
    await act(async () => {
      addButton.click()
    })

    const idInputs = container.querySelectorAll(
      'input[placeholder="unique-app-id"]',
    ) as NodeListOf<HTMLInputElement>
    expect(idInputs).toHaveLength(2)

    const secondIdInput = idInputs[1]!
    secondIdInput.focus()

    await act(async () => {
      setInputValue(secondIdInput, "existing-app")
    })

    const idInputsAfter = container.querySelectorAll(
      'input[placeholder="unique-app-id"]',
    ) as NodeListOf<HTMLInputElement>
    // Same DOM element must remain mounted (no remounting on appId change).
    expect(idInputsAfter[1]).toBe(secondIdInput)
    expect(container.textContent).toContain("(Duplicate ID)")
    expect(container.textContent).toContain("App ID must be unique")

    // Edit title on second card and confirm first card title stayed "Existing App".
    const titleInputs = container.querySelectorAll(
      'input[placeholder="My Awesome App"]',
    ) as NodeListOf<HTMLInputElement>
    await act(async () => {
      setInputValue(titleInputs[1]!, "Second Card Title")
    })
    expect(titleInputs[0]!.value).toBe("Existing App")
    expect(titleInputs[1]!.value).toBe("Second Card Title")

    // Delete second card specifically; first card remains.
    const removeButtons = container.querySelectorAll('img[title="Remove This App"]')
    expect(removeButtons).toHaveLength(2)
    await act(async () => {
      ;(removeButtons[1] as HTMLElement).click()
    })
    const remainingTitles = container.querySelectorAll(
      'input[placeholder="My Awesome App"]',
    ) as NodeListOf<HTMLInputElement>
    expect(remainingTitles).toHaveLength(1)
    expect(remainingTitles[0]!.value).toBe("Existing App")
  })

  it("supports editing fields, tags, intents, and switching web to native", async () => {
    renderComponent()

    await act(async () => {
      findByText("Click to Add A New Custom App")!.click()
    })

    const titleInput = container.querySelector(
      'input[placeholder="My Awesome App"]',
    ) as HTMLInputElement
    const publisherInput = container.querySelector(
      'input[placeholder="Your Company Name"]',
    ) as HTMLInputElement
    const versionInput = container.querySelector('input[placeholder="1.0.0"]') as HTMLInputElement
    const descInput = container.querySelector(
      'textarea[placeholder="Describe what your app does..."]',
    ) as HTMLTextAreaElement
    const urlInput = container.querySelector(
      'input[placeholder="https://your-app.com"]',
    ) as HTMLInputElement

    await act(async () => {
      setInputValue(titleInput, "Alpha App")
      setInputValue(publisherInput, "FINOS")
      setInputValue(versionInput, "1.2.5 (BETA)")
      setInputValue(descInput, "Sample description")
      setInputValue(urlInput, "https://alpha.example.com")
    })

    // Non-semver AppD version is accepted cleanly.
    expect(container.textContent).not.toContain("Version must be in format")

    // Tags: add by Enter and button, then remove.
    const tagInput = container.querySelector(
      'input[placeholder="Add category/tag"]',
    ) as HTMLInputElement
    await act(async () => {
      setInputValue(tagInput, "trading")
    })
    await act(async () => {
      tagInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
    })
    expect(container.textContent).toContain("trading")

    await act(async () => {
      setInputValue(tagInput, "charts")
    })
    await act(async () => {
      findByText("Add")!.click()
    })
    expect(container.textContent).toContain("charts")

    const removeTagBtn = container.querySelector(
      'button[aria-label="Remove trading"]',
    ) as HTMLButtonElement
    await act(async () => {
      removeTagBtn.click()
    })
    expect(container.textContent).not.toContain("trading×")

    // Intents: add, edit intent & contexts, create context, remove intent.
    await act(async () => {
      findByText("Click to Add A New Intent")!.click()
    })
    const intentSelect = container.querySelector('select[aria-label="Intent"]') as HTMLSelectElement
    expect(intentSelect).toBeTruthy()
    await act(async () => {
      setSelectValue(intentSelect, "ViewChart")
    })
    const createCtxBtn = findByText("Create Context")!
    await act(async () => {
      createCtxBtn.click()
    })
    await act(async () => {
      ;(container.querySelector('img[title="Remove This Intent"]') as HTMLElement).click()
    })
    expect(container.querySelector('select[aria-label="Intent"]')).toBeNull()

    // Switch to native app -> URL field becomes disabled and shows hint.
    const typeSelect = container.querySelector("select") as HTMLSelectElement
    await act(async () => {
      setSelectValue(typeSelect, "native")
    })
    const disabledUrl = container.querySelector(
      'input[placeholder="https://your-app.com"]',
    ) as HTMLInputElement
    expect(disabledUrl.disabled).toBe(true)
    expect(container.textContent).toContain("Native apps do not use a launch URL in Sail.")
  })

  it("handles icon/screenshot file uploads, drag-and-drop, size rejection, and URL validation", async () => {
    renderComponent()

    await act(async () => {
      findByText("Click to Add A New Custom App")!.click()
    })

    const iconInput = container.querySelector(
      'input[aria-label="Upload App Icon"]',
    ) as HTMLInputElement
    const validFile = new File([new Uint8Array([1, 2, 3])], "icon.png", { type: "image/png" })
    Object.defineProperty(iconInput, "files", { configurable: true, value: [validFile] })
    await act(async () => {
      iconInput.dispatchEvent(new Event("change", { bubbles: true }))
    })
    await flushMicrotasks()

    const iconImg = container.querySelector('img[alt="App Icon"]') as HTMLImageElement
    expect(iconImg.src).toContain("data:image/png;base64,")

    // Oversized file (>500KB) shows inline error instead of uploading.
    const bigFile = new File([new Uint8Array(600 * 1024)], "huge.png", { type: "image/png" })
    Object.defineProperty(iconInput, "files", { configurable: true, value: [bigFile] })
    await act(async () => {
      iconInput.dispatchEvent(new Event("change", { bubbles: true }))
    })
    await flushMicrotasks()
    expect(container.textContent).toContain("File size must be less than 500KB")

    // Drag-and-drop onto Screenshot dropzone (plus dragleave, onError fallback, and Upload Image button click).
    const screenshotDropZone = container.querySelector('img[alt="Screenshot"]')!
      .parentElement as HTMLDivElement
    const ssFile = new File([new Uint8Array([4, 5, 6])], "ss.webp", { type: "image/webp" })
    await act(async () => {
      screenshotDropZone.dispatchEvent(new Event("dragover", { bubbles: true, cancelable: true }))
      screenshotDropZone.dispatchEvent(new Event("dragleave", { bubbles: true, cancelable: true }))
      const dropEvent = new Event("drop", { bubbles: true, cancelable: true }) as Event & {
        dataTransfer: { files: File[] }
      }
      Object.defineProperty(dropEvent, "dataTransfer", { value: { files: [ssFile] } })
      screenshotDropZone.dispatchEvent(dropEvent)
    })
    await flushMicrotasks()

    const ssImg = container.querySelector('img[alt="Screenshot"]') as HTMLImageElement
    expect(ssImg.src).toContain("data:image/webp;base64,")

    await act(async () => {
      ssImg.dispatchEvent(new Event("error"))
      ;(container.querySelector("button") as HTMLButtonElement).click()
    })
    expect(ssImg.getAttribute("src")).toBe("/images/screenshot.webp")

    // Typing an invalid URL shows inline validation error.
    const urlInputs = container.querySelectorAll(
      'input[placeholder="Or enter image URL (or drag & drop file)"]',
    ) as NodeListOf<HTMLInputElement>
    await act(async () => {
      setInputValue(urlInputs[0]!, "javascript:alert(1)")
    })
    expect(container.textContent).toContain("Image URL must use http://, https://")
  })

  it("displays an error banner when saving to storage fails", async () => {
    mockClientState.setCustomApps.mockRejectedValue(new Error("QuotaExceededError"))

    renderComponent()

    await act(async () => {
      findByText("Click to Add A New Custom App")!.click()
    })
    await flushMicrotasks()

    expect(container.textContent).toContain("Failed to save custom apps: QuotaExceededError")
  })
})
