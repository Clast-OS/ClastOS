import { Mosaic, MosaicWindow } from 'react-mosaic-component'
import 'react-mosaic-component/react-mosaic-component.css'
import { useWorkspaceStore } from '../stores/workspaceStore'
import ProjectBrowserDock from './ProjectBrowserDock'
import PropertiesDock from './PropertiesDock'
import DocumentPane from './DocumentPane'
import PaneToolbar from './PaneToolbar'
import Toolbar from '../features/app/components/Toolbar'
import StatusBar from '../features/app/components/StatusBar'
import { LoadingPanel } from '../features/loading/components/LoadingPanel'
import { CANVAS_DRAG_MIME, type CanvasDragPayload } from '../shared/types/drag'

function useWorkspaceDrop() {
  const openDocument = useWorkspaceStore((s) => s.openDocument)

  const handleDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes(CANVAS_DRAG_MIME)) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    const raw = e.dataTransfer.getData(CANVAS_DRAG_MIME)
    if (!raw) return
    try {
      const payload: CanvasDragPayload = JSON.parse(raw)
      openDocument({
        id: `wc-${payload.canvasId}`,
        type: 'well_canvas',
        title: payload.canvasName,
        canvasId: payload.canvasId,
      })
    } catch { /* ignore non-canvas drops */ }
  }

  return { handleDragOver, handleDrop }
}

export default function AppShell() {
  const mosaicLayout = useWorkspaceStore((s) => s.mosaicLayout)
  const setMosaicLayout = useWorkspaceStore((s) => s.setMosaicLayout)
  const projectBrowserWidth = useWorkspaceStore((s) => s.projectBrowserWidth)
  const propertiesWidth = useWorkspaceStore((s) => s.propertiesWidth)
  const projectBrowserCollapsed = useWorkspaceStore((s) => s.projectBrowserCollapsed)
  const propertiesCollapsed = useWorkspaceStore((s) => s.propertiesCollapsed)
  const toggleProjectBrowser = useWorkspaceStore((s) => s.toggleProjectBrowser)
  const toggleProperties = useWorkspaceStore((s) => s.toggleProperties)
  const setProjectBrowserWidth = useWorkspaceStore((s) => s.setProjectBrowserWidth)
  const setPropertiesWidth = useWorkspaceStore((s) => s.setPropertiesWidth)
  const { handleDragOver, handleDrop } = useWorkspaceDrop()

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#0F1117] text-white font-inter">
      <Toolbar />
      <div className="flex flex-1 overflow-hidden">
        <ProjectBrowserDock
          width={projectBrowserWidth}
          collapsed={projectBrowserCollapsed}
          onToggle={toggleProjectBrowser}
          onResize={setProjectBrowserWidth}
        />
        <div
          className="flex-1 overflow-hidden relative"
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          <Mosaic<string>
            renderTile={(paneId, path) => (
              <MosaicWindow<string>
                path={path}
                title=""
                renderToolbar={() => <PaneToolbar paneId={paneId} path={path} />}
              >
                <DocumentPane paneId={paneId} />
              </MosaicWindow>
            )}
            value={mosaicLayout}
            onChange={setMosaicLayout}
            className="clastos-mosaic h-full"
          />
          <LoadingPanel />
        </div>
        <PropertiesDock
          width={propertiesWidth}
          collapsed={propertiesCollapsed}
          onToggle={toggleProperties}
          onResize={setPropertiesWidth}
        />
      </div>
      <StatusBar />
    </div>
  )
}
