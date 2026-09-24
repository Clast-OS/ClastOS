import type { PlotPropertiesProps } from '../types'

type CoverageColorMode = 'randomized' | 'monochrome' | 'coverage'

interface CoverageConfig {
  wellId?: string | null
  wellName?: string | null
  colorMode?: CoverageColorMode
}

export default function DataCoverageProperties({ config, onConfigChange }: PlotPropertiesProps) {
  const { wellId, wellName, colorMode = 'randomized' } = config as CoverageConfig
  return (
    <div className="space-y-4 p-4 text-xs text-text-secondary">
      <div>
        <div className="text-[10px] uppercase tracking-widest text-text-muted">Data Coverage</div>
        <div className="mt-2 text-sm font-semibold text-text-primary">{wellName ?? 'No well selected'}</div>
        <div className="mt-1 font-jetbrains text-text-disabled">{wellId ?? 'Select Coverage from the Project Browser'}</div>
      </div>
      <label className="block">
        <span className="mb-1.5 block text-[11px] text-text-secondary">Bar colors</span>
        <select
          aria-label="Bar colors"
          value={colorMode}
          onChange={(event) => onConfigChange({ colorMode: event.target.value as CoverageColorMode })}
          className="w-full rounded-[6px] border border-borderColor bg-base px-2 py-2 text-xs text-text-primary outline-none"
        >
          <option value="randomized">Randomized</option>
          <option value="monochrome">Monochrome</option>
          <option value="coverage">Coverage heatmap</option>
        </select>
      </label>
      <div className="rounded-[6px] border border-borderColor bg-surface p-3 leading-5">
        The pane shows committed curve coverage, valid-sample percentage, formation tops, and the reported log interval for one well.
      </div>
    </div>
  )
}
