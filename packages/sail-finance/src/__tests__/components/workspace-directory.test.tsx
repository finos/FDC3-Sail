import { describe, it, expect, vi, beforeEach } from "vite-plus/test"
import { render, screen, fireEvent } from "@testing-library/react"
import type { SailDesktopAgent } from "@finos/sail-browser-agent"
import { SailDesktopAgentProvider } from "../../contexts/SailDesktopAgentContext"
import { WorkspaceDirectory } from "../../components/workspace-directory/WorkspaceDirectory"
import { useWorkspaceStore } from "../../stores/workspace-store"
import { useUIStore } from "../../stores/ui-store"

function createMockAgent() {
  return {
    apps: {
      disconnect: vi.fn(),
      onConnect: vi.fn(() => () => {}),
      onDisconnect: vi.fn(() => () => {}),
      onHandshakeFailure: vi.fn(() => () => {}),
      getConnection: vi.fn(() => undefined),
    },
    channels: {
      onAppChannelChange: vi.fn(() => () => {}),
    },
    intentResolver: {
      onRequest: vi.fn(() => () => {}),
    },
  } as unknown as SailDesktopAgent
}

function renderWorkspaceDirectory(agent: SailDesktopAgent) {
  return render(
    <SailDesktopAgentProvider agent={agent}>
      <WorkspaceDirectory />
    </SailDesktopAgentProvider>,
  )
}

describe("WorkspaceDirectory", () => {
  beforeEach(() => {
    const store = useWorkspaceStore.getState()
    const defaultWs =
      store.getAllWorkspaces().find(ws => ws.name === "Default Workspace") ??
      store.createWorkspace("Default Workspace")
    store.setActiveWorkspace(defaultWs.uuid)
    for (const ws of store.getAllWorkspaces()) {
      if (ws.uuid !== defaultWs.uuid) {
        store.deleteWorkspace(ws.uuid)
      }
    }
    const tabId = defaultWs.layout.activeTabId
    for (const panel of store.getPanelsForTab(defaultWs.uuid, tabId)) {
      store.removePanel(defaultWs.uuid, tabId, panel.panelId)
    }
    useUIStore.getState().openWorkspaceDirectory()
  })

  it("saves the current workspace under a new name, disconnects outgoing apps, and switches", () => {
    const agent = createMockAgent()
    const store = useWorkspaceStore.getState()
    const initialId = store.activeWorkspaceId
    const initialTabId = store.getWorkspace(initialId)!.layout.activeTabId

    store.addPanel(initialId, initialTabId, {
      panelId: "panel-1",
      appId: "chart-app",
      title: "Chart",
      url: "https://example.com/chart",
      icon: null,
    })

    renderWorkspaceDirectory(agent)

    expect(screen.getByText("Default Workspace")).toBeTruthy()
    expect(screen.getByText("Active")).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Delete Default Workspace" })).toBeNull()

    const input = screen.getByLabelText("Workspace name")
    fireEvent.change(input, { target: { value: "Trading Desk" } })
    fireEvent.click(screen.getByRole("button", { name: /Save current as/i }))

    const updatedStore = useWorkspaceStore.getState()
    expect(updatedStore.activeWorkspaceId).not.toBe(initialId)
    expect(updatedStore.getWorkspace(updatedStore.activeWorkspaceId)?.name).toBe("Trading Desk")
    expect(updatedStore.getAllPanelsForWorkspace(updatedStore.activeWorkspaceId)).toHaveLength(1)
    expect(agent.apps.disconnect).toHaveBeenCalledWith("panel-1")
    expect(useUIStore.getState().activeQuickAccessPanel).toBeNull()
  })

  it("creates a new empty workspace, switches between workspaces, and deletes non-active workspaces", () => {
    const agent = createMockAgent()
    const store = useWorkspaceStore.getState()
    const defaultId = store.activeWorkspaceId

    renderWorkspaceDirectory(agent)

    const input = screen.getByLabelText("Workspace name")
    fireEvent.change(input, { target: { value: "Empty Desk" } })
    fireEvent.click(screen.getByRole("button", { name: /New empty/i }))

    const afterCreate = useWorkspaceStore.getState()
    const emptyId = afterCreate.activeWorkspaceId
    expect(emptyId).not.toBe(defaultId)
    expect(afterCreate.getWorkspace(emptyId)?.name).toBe("Empty Desk")
    expect(afterCreate.getTabsForWorkspace(emptyId)).toHaveLength(1)

    // Switch back to Default Workspace by clicking its card
    fireEvent.click(screen.getByText("Default Workspace"))
    expect(useWorkspaceStore.getState().activeWorkspaceId).toBe(defaultId)

    // Delete Empty Desk (non-active)
    const deleteBtn = screen.getByRole("button", { name: "Delete Empty Desk" })
    fireEvent.click(deleteBtn)
    expect(useWorkspaceStore.getState().getWorkspace(emptyId)).toBeUndefined()
    expect(useWorkspaceStore.getState().activeWorkspaceId).toBe(defaultId)
  })
})
