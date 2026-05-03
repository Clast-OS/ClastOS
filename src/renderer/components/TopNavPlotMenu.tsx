import { useEffect, useRef, useState } from 'react'
import { getPlotsByGroup } from '../plots'
import type { PlotRegistration } from '../plots/types'

interface Props {
  onOpenPlot: (plotType: string) => void
}

export default function TopNavPlotMenu({ onOpenPlot }: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const groups = getPlotsByGroup()

  useEffect(() => {
    if (!open) return
    const handleMouseDown = (event: MouseEvent) => {
      if (ref.current?.contains(event.target as Node)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', handleMouseDown)
    return () => document.removeEventListener('mousedown', handleMouseDown)
  }, [open])

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={`text-[13px] font-medium transition-colors ${open ? 'text-text-primary underline underline-offset-4' : 'text-text-secondary hover:text-text-primary'}`}
      >
        Plot
      </button>
      {open && (
        <div className="absolute left-0 top-full z-50 mt-1 max-h-80 w-64 overflow-y-auto rounded-[6px] border border-borderColor bg-surface py-1 shadow-lg">
          {Object.entries(groups).map(([group, plots]) => (
            <div key={group}>
              <p className="px-3 py-1 text-[10px] font-medium uppercase tracking-wider text-slate-500">
                {group}
              </p>
              {plots.map((plot: PlotRegistration) => (
                <button
                  key={plot.type}
                  type="button"
                  onClick={() => { onOpenPlot(plot.type); setOpen(false) }}
                  className="flex w-full items-center px-3 py-2 text-[13px] text-text-primary transition-colors hover:bg-[#252D3A]"
                >
                  <plot.icon size={14} className="mr-2 shrink-0 text-text-muted" />
                  <span>{plot.displayName}</span>
                  <span className="ml-auto max-w-[120px] truncate text-[11px] text-slate-500">
                    {plot.description}
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
