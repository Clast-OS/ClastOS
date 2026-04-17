import { useEffect, useState } from 'react'
import type { VshaleConfig, VshaleRowOverride } from './vshaleConfig'
import { GR_MAX_OPTIONS, GR_MIN_OPTIONS } from './vshaleConfig'
import type { EndpointStats } from './vshaleStats'
import { sourceValue } from './vshaleStats'
import { VshaleInlineMenu } from './VshaleInlineMenu'

interface Props { rowKey: string; kind: 'min' | 'max'; config: VshaleConfig; rowOverride?: VshaleRowOverride; stats: EndpointStats | null; globalStats: EndpointStats | null; onChange: (key: string, patch: VshaleRowOverride) => void; onPropagate: (key: string, patch: VshaleRowOverride, direction: 'up' | 'down') => void; onPropagateZone: (key: string, patch: VshaleRowOverride) => void }

export function VshaleEndpointValueCell({ rowKey, kind, config, rowOverride, stats, globalStats, onChange, onPropagate, onPropagateZone }: Props) {
  const sourceKey = kind === 'min' ? 'gr_min_source' : 'gr_max_source'
  const manualKey = kind === 'min' ? 'gr_min_manual' : 'gr_max_manual'
  const options = (kind === 'min' ? GR_MIN_OPTIONS : GR_MAX_OPTIONS).filter(([value]) => value !== 'manual')
  const value = sourceValue(config[sourceKey], stats, globalStats, config[manualKey])
  const [draft, setDraft] = useState(value == null ? '' : String(value))
  const [editing, setEditing] = useState(false)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const isOverridden = rowOverride?.[sourceKey] != null || rowOverride?.[manualKey] != null
  const selectionPatch = config[sourceKey] === 'manual' ? { [sourceKey]: 'manual', [manualKey]: config[manualKey] } : { [sourceKey]: config[sourceKey], [manualKey]: undefined }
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
    onChange(rowKey, { [sourceKey]: 'manual', [manualKey]: Number(nextDraft) })
  }
  const commit = (nextDraft = draft) => {
    setEditing(false)
    if (!nextDraft.trim() || Number.isNaN(Number(nextDraft))) return setDraft(value == null ? '' : String(value))
    onChange(rowKey, { [sourceKey]: 'manual', [manualKey]: Number(nextDraft) })
  }
  return <div onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }) }}>
    {editing
      ? <input autoFocus type="number" value={draft} onBlur={(e) => commit(e.currentTarget.value)} onChange={(e) => updateDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') commit(e.currentTarget.value); if (e.key === 'Escape') { setEditing(false); setDraft(value == null ? '' : String(value)) } }} className="w-full rounded-[4px] border border-[#3B82F6] bg-[#111827] px-2 py-1 text-[11px] text-slate-100" />
      : <button type="button" className="w-full rounded-[4px] px-1 py-1 text-left hover:bg-[#172033]" onClick={() => { setDraft(value == null ? '' : String(value)); setEditing(true) }}><strong>{value == null ? '...' : value.toFixed(1)}</strong></button>}
    {menu && <VshaleInlineMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} items={[
      ...(isOverridden ? [{ label: 'Reset to global', onSelect: () => applyPatch({ [sourceKey]: undefined, [manualKey]: undefined }) }] : []),
      ...options.map(([option, label]) => ({ label, onSelect: () => applyPatch({ [sourceKey]: option, [manualKey]: undefined }) })),
      { label: 'Propagate ↑', onSelect: () => onPropagate(rowKey, selectionPatch, 'up') },
      { label: 'Propagate ↓', onSelect: () => onPropagate(rowKey, selectionPatch, 'down') },
      { label: 'Propagate zone', onSelect: () => onPropagateZone(rowKey, selectionPatch) },
    ]} />}
  </div>
}
