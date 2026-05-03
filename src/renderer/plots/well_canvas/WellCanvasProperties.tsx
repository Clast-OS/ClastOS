import { useCanvasStore } from '../../stores/canvasStore'
import type { PlotPropertiesProps } from '../types'

const DEFAULT_SEPARATOR = 48

export default function WellCanvasProperties({ config }: PlotPropertiesProps) {
  const canvasId = (config as { canvasId?: string | null })?.canvasId ?? null

  const canvas = useCanvasStore(
    (s) => s.canvases.find((c) => c.canvasId === canvasId) ?? null,
  )
  const setWellSeparatorWidth = useCanvasStore((s) => s.setWellSeparatorWidth)

  if (!canvasId || !canvas) {
    return (
      <div className="flex items-center justify-center h-full text-slate-600 text-xs px-4 text-center">
        No canvas selected
      </div>
    )
  }

  const gapValue = canvas.wellSeparatorWidth ?? DEFAULT_SEPARATOR

  return (
    <div className="p-4 space-y-6 overflow-y-auto">
      {/* ── Wells ── */}
      <section className="space-y-3">
        <div className="text-xs tracking-[0.16em] uppercase text-text-muted font-inter">
          Wells
        </div>
        <div className="space-y-3 font-jetbrains text-sm text-text-primary">
          {/* Well separator width */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-sm">Well gap</label>
              <span className="text-xs font-mono text-text-secondary">{gapValue} px</span>
            </div>
            <input
              type="range"
              min={16}
              max={240}
              step={8}
              value={gapValue}
              onChange={(e) => {
                const v = Number.parseInt(e.target.value, 10)
                if (Number.isFinite(v)) setWellSeparatorWidth(canvasId, v)
              }}
              className="w-full accent-blue-500"
            />
            <div className="flex justify-between text-[10px] text-text-disabled mt-0.5">
              <span>16</span>
              <span>240</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
