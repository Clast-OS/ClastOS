// src/renderer/components/PropertiesDock.tsx
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { AgentPanel } from '../features/agent/components/AgentPanel'
import { useAppStore } from '../shared/stores/appStore'
import { useDockResize } from './useDockResize'
import PropertiesDockContent from './PropertiesDockContent'

interface Props {
  width: number
  collapsed: boolean
  onToggle: () => void
  onResize: (w: number) => void
}

export default function PropertiesDock({ width, collapsed, onToggle, onResize }: Props) {
  const agentPanelOpen = useAppStore((s) => s.agentPanelOpen)
  const rightDockView = useAppStore((s) => s.rightDockView)
  const setAgentPanelOpen = useAppStore((s) => s.setAgentPanelOpen)
  const setRightDockView = useAppStore((s) => s.setRightDockView)
  const { onMouseDown } = useDockResize({ onResize, edge: 'left' })
  const showAgentPanel = agentPanelOpen && rightDockView === 'agent'
  const showDock = !collapsed || agentPanelOpen
  const title = showAgentPanel ? 'Agent' : 'Properties'

  const handleToggle = () => {
    if (showAgentPanel) {
      setAgentPanelOpen(false)
      if (!collapsed) setRightDockView('properties')
      return
    }
    onToggle()
  }

  if (!showDock) {
    return (
      <div className="w-8 h-full bg-base border-l border-elevated flex flex-col items-center pt-2 shrink-0">
        <button type="button" onClick={onToggle} aria-label="Expand properties panel" className="p-1 text-slate-500 hover:text-slate-300 transition-colors">
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>
    )
  }

  return (
    <div className="relative h-full shrink-0" style={{ width }}>
      <div
        role="separator"
        aria-label="Resize properties panel"
        aria-orientation="vertical"
        tabIndex={0}
        className="absolute left-0 top-0 w-[4px] h-full cursor-col-resize bg-elevated hover:bg-accentColor focus:bg-accentColor transition-colors z-10 outline-none"
        onMouseDown={(e) => onMouseDown(e, width)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') { e.preventDefault(); onResize(width + 10) }
          if (e.key === 'ArrowRight') { e.preventDefault(); onResize(width - 10) }
        }}
      />
      <div className="h-full bg-base border-l border-elevated overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-2 py-1 border-b border-elevated shrink-0">
          <span className="text-[11px] text-slate-500 uppercase tracking-widest font-jetbrains">{title}</span>
          <button type="button" onClick={handleToggle} aria-label="Collapse properties panel" className="p-1 text-slate-500 hover:text-slate-300 transition-colors">
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>
        <div className="flex-1 overflow-hidden">
          {showAgentPanel ? <AgentPanel /> : <PropertiesDockContent />}
        </div>
      </div>
    </div>
  )
}
