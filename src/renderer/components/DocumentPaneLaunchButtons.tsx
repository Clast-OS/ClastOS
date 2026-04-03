// src/renderer/components/DocumentPaneLaunchButtons.tsx
import type { OpenDocument } from '../stores/workspaceStore.types'

interface Props {
  paneId: string
  openDocument: (doc: OpenDocument, paneId: string) => void
}

const btn =
  'px-3 py-1.5 bg-[#1E2530] border border-[#30363D] text-slate-400 text-xs rounded-[6px] hover:bg-[#252D3A] hover:text-slate-200 transition-colors cursor-pointer'

export default function DocumentPaneLaunchButtons({ paneId, openDocument }: Props) {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4">
      <p className="text-slate-500 text-sm">Empty pane</p>
      <div className="flex gap-2">
        <button
          type="button"
          className={btn}
          onClick={() => openDocument({ id: `wc-${Date.now()}`, type: 'well_canvas', title: 'Well Canvas' }, paneId)}
        >
          + Well Canvas
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => openDocument({ id: `cp-${Date.now()}`, type: 'crossplot', title: 'Crossplot 1' }, paneId)}
        >
          + Crossplot
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => openDocument({ id: `wf-${Date.now()}`, type: 'workflow', title: 'Workflow' }, paneId)}
        >
          + Workflow
        </button>
      </div>
    </div>
  )
}
