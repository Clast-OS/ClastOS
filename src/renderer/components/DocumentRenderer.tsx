// src/renderer/components/DocumentRenderer.tsx
import React from 'react'
import type { OpenDocument } from '../stores/workspaceStore.types'
import WellCanvasView from '../views/WellCanvasView'
import AnalysisView from '../views/AnalysisView'
import WorkflowView from '../views/WorkflowView'

const RENDERERS: Record<string, React.ComponentType<any>> = {
  well_canvas: WellCanvasView,
  crossplot: AnalysisView,
  workflow: WorkflowView,
}

interface Props { document: OpenDocument }

export default function DocumentRenderer({ document }: Props) {
  const Renderer = RENDERERS[document.type]
  if (!Renderer) {
    return (
      <div className="flex items-center justify-center h-full text-slate-500 text-sm">
        Unknown document type: {document.type}
      </div>
    )
  }
  return <Renderer />
}
