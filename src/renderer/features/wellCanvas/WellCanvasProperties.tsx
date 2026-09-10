import { useCanvasStore } from '../canvas/canvasStore'
import type { PlotPropertiesProps } from '../types'

const DEFAULT_SEPARATOR = 48

export default function WellCanvasProperties({ config }: PlotPropertiesProps) {
  const canvasId = (config as { canvasId?: string | null })?.canvasId ?? null
  const canvas = useCanvasStore((state) => state.canvases.find((item) => item.canvasId === canvasId) ?? null)
  const setWellSeparatorWidth = useCanvasStore((state) => state.setWellSeparatorWidth)

  if (!canvasId || !canvas) {
    return <div className="flex h-full items-center justify-center px-4 text-center text-xs text-slate-600">No canvas selected</div>
  }

  const gapValue = canvas.wellSeparatorWidth ?? DEFAULT_SEPARATOR

  return (
    <div className="space-y-6 overflow-y-auto p-4">
      <section className="space-y-3">
        <div className="font-inter text-xs uppercase tracking-[0.16em] text-text-muted">Wells</div>
        <div className="space-y-3 font-jetbrains text-sm text-text-primary">
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-sm">Well gap</label>
              <span className="font-mono text-xs text-text-secondary">{gapValue} px</span>
            </div>
            <input
              type="range"
              min={16}
              max={240}
              step={8}
              value={gapValue}
              onChange={(event) => {
                const nextValue = Number.parseInt(event.target.value, 10)
                if (Number.isFinite(nextValue)) setWellSeparatorWidth(canvasId, nextValue)
              }}
              className="w-full accent-blue-500"
            />
            <div className="mt-0.5 flex justify-between text-[10px] text-text-disabled">
              <span>16</span>
              <span>240</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
