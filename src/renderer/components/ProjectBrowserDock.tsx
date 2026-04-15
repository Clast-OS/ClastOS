import { useState } from 'react'
import { ChevronLeft, ChevronRight, FolderOpen, Layers } from 'lucide-react'
import ProjectBrowser from './ProjectBrowser'
import { useDockResize } from './useDockResize'
import { ZonesTabPanel } from '../features/wellCanvas/ZoneCreator/ZonesTabPanel'

type Tab = 'explorer' | 'zones'

interface Props {
  width: number
  collapsed: boolean
  onToggle: () => void
  onResize: (w: number) => void
}

export default function ProjectBrowserDock({ width, collapsed, onToggle, onResize }: Props) {
  const { onMouseDown } = useDockResize({ onResize, edge: 'right' })
  const [tab, setTab] = useState<Tab>('explorer')

  if (collapsed) {
    return (
      <div className="w-8 h-full bg-[#0F1117] border-r border-[#1E2530] flex flex-col items-center pt-2 shrink-0">
        <button type="button" onClick={onToggle} aria-label="Expand project browser"
          className="p-1 text-slate-500 hover:text-slate-300 transition-colors">
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    )
  }

  return (
    <div className="relative h-full shrink-0" style={{ width }}>
      <div className="h-full bg-[#0F1117] border-r border-[#1E2530] overflow-hidden flex flex-col">
        <div className="flex items-center border-b border-[#1E2530] shrink-0">
          <button type="button" onClick={() => setTab('explorer')} title="Explorer"
            className={`flex items-center gap-1 px-3 py-1.5 text-[11px] border-b-2 transition-colors ${tab === 'explorer' ? 'border-blue-500 text-white' : 'border-transparent text-slate-500 hover:text-slate-300'}`}>
            <FolderOpen className="w-3 h-3" /><span className="uppercase tracking-widest font-jetbrains">Explorer</span>
          </button>
          <button type="button" onClick={() => setTab('zones')} title="Zones"
            className={`flex items-center gap-1 px-3 py-1.5 text-[11px] border-b-2 transition-colors ${tab === 'zones' ? 'border-purple-500 text-white' : 'border-transparent text-slate-500 hover:text-slate-300'}`}>
            <Layers className="w-3 h-3" /><span className="uppercase tracking-widest font-jetbrains">Zones</span>
          </button>
          <div className="ml-auto">
            <button type="button" onClick={onToggle} aria-label="Collapse project browser"
              className="p-1 mr-1 text-slate-500 hover:text-slate-300 transition-colors">
              <ChevronLeft className="w-3 h-3" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-hidden">
          {tab === 'explorer' && <ProjectBrowser />}
          {tab === 'zones' && <ZonesTabPanel />}
        </div>
      </div>
      <div
        role="separator"
        aria-label="Resize project browser"
        aria-orientation="vertical"
        tabIndex={0}
        className="absolute right-0 top-0 w-[4px] h-full cursor-col-resize bg-[#1E2530] hover:bg-[#3B82F6] focus:bg-[#3B82F6] transition-colors z-10 outline-none"
        onMouseDown={(e) => onMouseDown(e, width)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') { e.preventDefault(); onResize(width + 10) }
          if (e.key === 'ArrowLeft') { e.preventDefault(); onResize(width - 10) }
        }}
      />
    </div>
  )
}
