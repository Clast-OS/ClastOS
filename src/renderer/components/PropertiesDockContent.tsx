// src/renderer/components/PropertiesDockContent.tsx
import { useWorkspaceStore } from '../stores/workspaceStore'
import CanvasPropertiesWrapper from './CanvasPropertiesWrapper'
import CrossplotPropertiesPanel from '../features/crossplot/components/CrossplotPropertiesPanel'

export default function PropertiesDockContent() {
  const focusedDocumentType = useWorkspaceStore((s) => s.focusedDocumentType)
  if (focusedDocumentType === 'well_canvas') return <CanvasPropertiesWrapper />
  if (focusedDocumentType === 'crossplot') return <CrossplotPropertiesPanel />
  return (
    <div className="flex items-center justify-center h-full text-slate-600 text-xs px-4 text-center">
      Select a curve or track to see properties.
    </div>
  )
}
