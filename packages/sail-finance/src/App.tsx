import { SidebarProvider } from "@/components/ui"
import type { SailDesktopAgent } from "@finos/sail-browser-agent"

import { AppSidebar } from "./components/sidebar/AppSidebar"
import { ThemeProvider } from "./components/theme/theme-provider"
import { Workspace } from "./components/workspace/Workspace"
import Layout from "./components/layout-grid/Layout"
import { QuickAccessPanel } from "./components/quick-access-panel"
import { IntentResolverDialog } from "./components/intent-resolver"
import { SailDesktopAgentProvider } from "./contexts"

import { useWorkspaceStore } from "./stores/workspace-store"

interface AppProps {
  agent: SailDesktopAgent
}

function App({ agent }: AppProps) {
  const activeWorkspaceId = useWorkspaceStore(state => state.activeWorkspaceId)

  return (
    <SailDesktopAgentProvider agent={agent}>
      <ThemeProvider>
        <SidebarProvider defaultOpen={false}>
          <AppSidebar />
          <main className="flex flex-1 flex-col overflow-hidden">
            <Workspace>
              {/* Remount Dockview per workspace so outgoing workspace panels are not carried over. */}
              <Layout key={activeWorkspaceId} />
            </Workspace>
          </main>
          <QuickAccessPanel />
          <IntentResolverDialog />
        </SidebarProvider>
      </ThemeProvider>
    </SailDesktopAgentProvider>
  )
}

export default App
