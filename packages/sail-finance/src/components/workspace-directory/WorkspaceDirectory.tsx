import { useState, type FormEvent } from "react"
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
} from "@/components/ui"
import { CopyPlus, ExternalLink, LayoutGrid, Play, Plus, Trash2 } from "lucide-react"

import { useConnectionStore, useSailDesktopAgent } from "../../contexts"
import { useUIStore } from "../../stores/ui-store"
import { useWorkspaceStore, type Workspace } from "../../stores/workspace-store"

interface WorkspaceCardProps {
  workspace: Workspace
  isActive: boolean
  onSelect: (workspaceId: string) => void
  onDelete: (workspaceId: string) => void
}

const WorkspaceCard = ({ workspace, isActive, onSelect, onDelete }: WorkspaceCardProps) => {
  const tabs = Array.from(workspace.layout.tabs.values())
  const allPanels = tabs.flatMap(tab => Array.from(tab.panels.values()))
  const uniqueApps = new Set(allPanels.map(panel => panel.appId)).size

  return (
    <Card
      className={`cursor-pointer transition-all duration-200 hover:scale-[1.02] hover:shadow-lg ${
        isActive ? "ring-primary border-primary ring-2" : ""
      }`}
      onClick={() => onSelect(workspace.uuid)}
    >
      <CardHeader className="pb-3">
        <div className="flex items-center gap-3">
          <div className="flex-shrink-0">
            <div className="bg-primary/10 flex size-10 items-center justify-center rounded-md">
              <LayoutGrid className="text-primary size-5" />
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <CardTitle className="line-clamp-1 text-sm font-medium">{workspace.name}</CardTitle>
              {isActive && (
                <span className="bg-primary text-primary-foreground inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium">
                  Active
                </span>
              )}
            </div>
            <div className="mt-1 flex items-center gap-2">
              <span className="bg-secondary text-secondary-foreground inline-flex items-center rounded-md px-2 py-1 text-xs">
                {tabs.length} tab{tabs.length !== 1 ? "s" : ""}
              </span>
              <span className="inline-flex items-center rounded-md border px-2 py-1 text-xs">
                {uniqueApps} app{uniqueApps !== 1 ? "s" : ""}
              </span>
            </div>
          </div>
          <div className="flex flex-shrink-0 items-center gap-1">
            {!isActive && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Delete ${workspace.name}`}
                onClick={e => {
                  e.stopPropagation()
                  onDelete(workspace.uuid)
                }}
              >
                <Trash2 className="text-muted-foreground hover:text-destructive size-4" />
              </Button>
            )}
            <Play className="text-muted-foreground size-4" />
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        {workspace.description && (
          <CardDescription className="mb-3 line-clamp-2 text-xs">
            {workspace.description}
          </CardDescription>
        )}

        <div className="space-y-2">
          {tabs.slice(0, 2).map(tab => {
            const tabPanels = Array.from(tab.panels.values())
            return (
              <div key={tab.tabId} className="text-xs">
                <div className="text-foreground mb-1 font-medium">{tab.name}</div>
                <div className="flex flex-wrap gap-1">
                  {tabPanels.slice(0, 3).map(panel => (
                    <div
                      key={panel.panelId}
                      className="bg-muted inline-flex items-center gap-1 rounded-sm px-2 py-1"
                    >
                      {panel.icon && (
                        <img
                          src={panel.icon}
                          alt=""
                          className="size-3 rounded-sm"
                          onError={e => {
                            const target = e.target as HTMLImageElement
                            target.style.display = "none"
                          }}
                        />
                      )}
                      <span className="max-w-[80px] truncate">{panel.title}</span>
                      {panel.url && <ExternalLink className="text-muted-foreground size-2" />}
                    </div>
                  ))}
                  {tabPanels.length > 3 && (
                    <div className="bg-muted/50 text-muted-foreground inline-flex items-center rounded-sm px-2 py-1">
                      +{tabPanels.length - 3}
                    </div>
                  )}
                  {tabPanels.length === 0 && (
                    <span className="text-muted-foreground">No apps open</span>
                  )}
                </div>
              </div>
            )
          })}
          {tabs.length > 2 && (
            <div className="text-muted-foreground text-xs">
              +{tabs.length - 2} more tab{tabs.length - 2 !== 1 ? "s" : ""}
            </div>
          )}
        </div>

        <div className="text-muted-foreground mt-3 text-xs">
          Saved {new Date(workspace.timeLastSaved).toLocaleString()}
        </div>
      </CardContent>
    </Card>
  )
}

export function WorkspaceDirectory() {
  const [nameInput, setNameInput] = useState("")
  const {
    workspaces,
    activeWorkspaceId,
    createWorkspace,
    duplicateWorkspace,
    deleteWorkspace,
    setActiveWorkspace,
    getAllPanelsForWorkspace,
  } = useWorkspaceStore()
  const { closeQuickAccessPanel } = useUIStore()
  const agent = useSailDesktopAgent()
  const connectionStore = useConnectionStore()

  const sortedWorkspaces = Array.from(workspaces.values()).sort(
    (a, b) => b.timeLastSaved - a.timeLastSaved,
  )

  const disconnectOutgoingPanels = (outgoingWorkspaceId: string) => {
    if (!outgoingWorkspaceId) {
      return
    }
    const outgoingPanels = getAllPanelsForWorkspace(outgoingWorkspaceId)
    for (const panel of outgoingPanels) {
      const connection = connectionStore.getConnectionByPanelId(panel.panelId)
      const instanceId = connection?.instanceId ?? panel.panelId
      try {
        agent.apps.disconnect(instanceId)
      } catch (error) {
        console.error(`[WorkspaceDirectory] Error disconnecting instance ${instanceId}:`, error)
      }
    }
  }

  const switchWorkspace = (targetWorkspaceId: string) => {
    if (targetWorkspaceId !== activeWorkspaceId) {
      disconnectOutgoingPanels(activeWorkspaceId)
      setActiveWorkspace(targetWorkspaceId)
    }
    closeQuickAccessPanel()
  }

  const trimmedName = nameInput.trim()

  const handleSaveCurrentAs = (e: FormEvent) => {
    e.preventDefault()
    if (!trimmedName || !activeWorkspaceId) {
      return
    }
    const duplicated = duplicateWorkspace(activeWorkspaceId, trimmedName)
    if (duplicated) {
      setNameInput("")
      switchWorkspace(duplicated.uuid)
    }
  }

  const handleCreateEmpty = () => {
    if (!trimmedName) {
      return
    }
    const created = createWorkspace(trimmedName)
    setNameInput("")
    switchWorkspace(created.uuid)
  }

  return (
    <div className="p-6">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="mb-2 text-2xl font-semibold tracking-tight">Workspaces</h1>
          <p className="text-muted-foreground">
            Save, switch, and manage your workspace layouts ({sortedWorkspaces.length} saved)
          </p>
        </div>

        <form onSubmit={handleSaveCurrentAs} className="flex flex-wrap items-center gap-2">
          <Input
            type="text"
            value={nameInput}
            onChange={e => setNameInput(e.target.value)}
            placeholder="Workspace name"
            aria-label="Workspace name"
            className="w-56"
          />
          <Button type="submit" disabled={!trimmedName || !activeWorkspaceId} size="sm">
            <CopyPlus className="size-4" />
            Save current as
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!trimmedName}
            onClick={handleCreateEmpty}
          >
            <Plus className="size-4" />
            New empty
          </Button>
        </form>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {sortedWorkspaces.map(workspace => (
          <WorkspaceCard
            key={workspace.uuid}
            workspace={workspace}
            isActive={workspace.uuid === activeWorkspaceId}
            onSelect={switchWorkspace}
            onDelete={deleteWorkspace}
          />
        ))}
      </div>
    </div>
  )
}
