import { useEffect, useState } from 'react'
import type { EndpointSource, VshaleConfig, VshaleRowOverride } from './vshaleConfig'
import { GR_MAX_OPTIONS, GR_MIN_OPTIONS } from './vshaleConfig'
import type { EndpointStats } from './vshaleStats'
import { sourceValue } from './vshaleStats'
import { VshaleInlineMenu } from './VshaleInlineMenu'

interface Props { rowKey: string; kind: 'min' | 'max'; config: VshaleConfig; rowOverride?: VshaleRowOverride; sourceKey?: string; manualKey?: string; options?: ReadonlyArray<readonly [EndpointSource, string]>; source?: EndpointSource; manual?: number | null; stats: EndpointStats | null; globalStats: EndpointStats | null; onChange: (key: string, patch: VshaleRowOverride) => void; onPropagate: (key: string, patch: VshaleRowOverride, direction: 'up' | 'down') => void; onPropagateZone: (key: string, patch: VshaleRowOverride) => void }

export function VshaleEndpointValueCell({ rowKey, kind, config, rowOverride, sourceKey, manualKey, options, source, manual, stats, globalStats, onChange, onPropagate, onPropagateZone }: Props) {
  const sourceId = sourceKey ?? (kind === 'min' ? 'gr_min_source' : 'gr_max_source')
  const manualId = manualKey ?? (kind === 'min' ? 'gr_min_manual' : 'gr_max_manual')
  const choices = (options ?? (kind === 'min' ? GR_MIN_OPTIONS : GR_MAX_OPTIONS)).filter(([value]) => value !== 'manual')
  const currentSource = source ?? (sourceId === 'gr_min_source' ? config.gr_min_source : config.gr_max_source)
  const currentManual = manual ?? (manualId === 'gr_min_manual' ? config.gr_min_manual : config.gr_max_manual)
  const value = sourceValue(currentSource as EndpointSource, stats, globalStats, typeof currentManual === 'number' ? currentManual : null)
  const [draft, setDraft] = useState(value == null ? '' : String(value))
  const [editing, setEditing] = useState(false)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const isOverridden = rowOverride?.[sourceId] != null || rowOverride?.[manualId] != null
  const selectionPatch = currentSource === 'manual' ? { [sourceId]: 'manual', [manualId]: currentManual } : { [sourceId]: currentSource, [manualId]: undefined }
  useEffect(() => {
    if (!editing) setDraft(value == null ? '' : String(value))
  }, [editing, value])
  const applyPatch = (patch: VshaleRowOverride) => {
    setEditing(false)
    onChange(rowKey, patch)
  }
  const updateDraft = (nextDraft: string) => {
    setDraft(nextDraft)
    if (!nextDraft.trim() || Number.isNaN(Number(nextDraft))) return
    onChange(rowKey, { [sourceId]: 'manual', [manualId]: Number(nextDraft) })
  }
  const commit = (nextDraft = draft) => {
    setEditing(false)
    if (!nextDraft.trim() || Number.isNaN(Number(nextDraft))) return setDraft(value == null ? '' : String(value))
    onChange(rowKey, { [sourceId]: 'manual', [manualId]: Number(nextDraft) })
  }
  return <div className="min-w-0" onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }) }}>
    {editing
      ? <input autoFocus type="number" value={draft} onBlur={(e) => commit(e.currentTarget.value)} onChange={(e) => updateDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') commit(e.currentTarget.value); if (e.key === 'Escape') { setEditing(false); setDraft(value == null ? '' : String(value)) } }} className="w-full rounded-[4px] border border-accentColor bg-base px-0 py-1 text-left text-[11px] text-slate-100" />
      : <button type="button" className="w-full rounded-[4px] px-0 py-1 text-left hover:bg-[#172033]" onClick={() => { setDraft(value == null ? '' : String(value)); setEditing(true) }}><strong>{value == null ? '...' : value.toFixed(1)}</strong></button>}
    {menu && <VshaleInlineMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} items={[
      ...(isOverridden ? [{ label: 'Reset to global', onSelect: () => applyPatch({ [sourceId]: undefined, [manualId]: undefined }) }] : []),
      ...choices.map(([option, label]) => ({ label, onSelect: () => applyPatch({ [sourceId]: option, [manualId]: undefined }) })),
      { label: 'Propagate ↑', onSelect: () => onPropagate(rowKey, selectionPatch, 'up') },
      { label: 'Propagate ↓', onSelect: () => onPropagate(rowKey, selectionPatch, 'down') },
      { label: 'Propagate zone', onSelect: () => onPropagateZone(rowKey, selectionPatch) },
    ]} />}
  </div>
}
