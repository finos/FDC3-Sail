import { describe, it, expect, vi, beforeEach } from "vite-plus/test"
import { render, screen, fireEvent } from "@testing-library/react"
import type { DirectoryApp } from "../../../types/common"
import { AppDirectory } from "../../../components/app-directory/AppDirectory"
import { useAppDirectoryStore } from "../../../contexts"
import { useUIStore } from "../../../stores/ui-store"
import { useWorkspaceStore } from "../../../stores/workspace-store"

vi.mock("../../../contexts", () => ({ useAppDirectoryStore: vi.fn() }))
vi.mock("../../../stores/ui-store", () => ({ useUIStore: vi.fn() }))
vi.mock("../../../stores/workspace-store", () => ({ useWorkspaceStore: vi.fn() }))

function makeApp(overrides: Partial<DirectoryApp> & { appId: string }): DirectoryApp {
  return {
    title: overrides.appId,
    type: "web",
    details: { url: "https://example.com" },
    ...overrides,
  }
}

const apps = [
  makeApp({
    appId: "app-one",
    title: "Alpha Board",
    description: "Overview panel",
    categories: ["finance"],
  }),
  makeApp({
    appId: "beta-widget",
    title: "Second App",
    name: "betaName",
    categories: ["finance", "news"],
  }),
  makeApp({
    appId: "app-three",
    title: "Third App",
    description: "Gamma insights",
    categories: ["news"],
  }),
  makeApp({ appId: "delta-tool", title: "Fourth App" }),
]

function mockStores(directoryApps: DirectoryApp[]) {
  vi.mocked(useAppDirectoryStore).mockReturnValue({
    apps: directoryApps,
    isLoading: false,
    error: null,
    loadApps: vi.fn(),
    refreshApps: vi.fn(),
  } as unknown as ReturnType<typeof useAppDirectoryStore>)
  vi.mocked(useUIStore).mockReturnValue({
    closeQuickAccessPanel: vi.fn(),
  })
  vi.mocked(useWorkspaceStore).mockReturnValue({
    addPanel: vi.fn(),
    workspaces: new Map(),
    activeWorkspaceId: "",
  })
}

beforeEach(() => {
  mockStores(apps)
})

describe("AppDirectory search and category filter", () => {
  it("shows every app and the total count initially", () => {
    render(<AppDirectory />)
    expect(screen.getByText("Alpha Board")).toBeDefined()
    expect(screen.getByText("Second App")).toBeDefined()
    expect(screen.getByText("Third App")).toBeDefined()
    expect(screen.getByText("Fourth App")).toBeDefined()
    expect(screen.getByText(/4 of 4 shown/)).toBeDefined()
  })

  it("reduces the rendered cards as the user types", () => {
    render(<AppDirectory />)
    fireEvent.change(screen.getByRole("searchbox", { name: "Search apps" }), {
      target: { value: "alpha" },
    })
    expect(screen.getByText("Alpha Board")).toBeDefined()
    expect(screen.queryByText("Second App")).toBeNull()
    expect(screen.queryByText("Third App")).toBeNull()
    expect(screen.queryByText("Fourth App")).toBeNull()
    expect(screen.getByText(/1 of 4 shown/)).toBeDefined()
  })

  it("marks the selected category pill with aria-pressed and filters cards", () => {
    render(<AppDirectory />)
    const ribbon = screen.getByRole("group", { name: "Filter by category" })
    const allPill = screen.getByRole("button", { name: "All" })
    expect(allPill.getAttribute("aria-pressed")).toBe("true")

    fireEvent.click(screen.getByRole("button", { name: "news" }))
    expect(screen.getByRole("button", { name: "news" }).getAttribute("aria-pressed")).toBe("true")
    expect(allPill.getAttribute("aria-pressed")).toBe("false")
    expect(screen.queryByText("Alpha Board")).toBeNull()
    expect(screen.getByText("Second App")).toBeDefined()
    expect(screen.getByText("Third App")).toBeDefined()
    expect(screen.queryByText("Fourth App")).toBeNull()
    expect(ribbon).toBeDefined()
  })

  it("combines the category pill with the search query", () => {
    render(<AppDirectory />)
    fireEvent.click(screen.getByRole("button", { name: "finance" }))
    fireEvent.change(screen.getByRole("searchbox", { name: "Search apps" }), {
      target: { value: "beta" },
    })
    expect(screen.queryByText("Alpha Board")).toBeNull()
    expect(screen.getByText("Second App")).toBeDefined()
    expect(screen.getByText(/1 of 4 shown/)).toBeDefined()
  })

  it("shows the empty state when nothing matches", () => {
    render(<AppDirectory />)
    fireEvent.change(screen.getByRole("searchbox", { name: "Search apps" }), {
      target: { value: "zzz-no-match" },
    })
    expect(screen.getByText("No apps match your search.")).toBeDefined()
    expect(screen.getByText(/0 of 4 shown/)).toBeDefined()
  })

  it("hides the category ribbon when no app has categories", () => {
    mockStores([makeApp({ appId: "plain", title: "Plain App" })])
    render(<AppDirectory />)
    expect(screen.queryByRole("group", { name: "Filter by category" })).toBeNull()
    expect(screen.getByText("Plain App")).toBeDefined()
  })
})
