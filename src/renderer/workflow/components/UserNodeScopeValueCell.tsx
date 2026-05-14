import { useEffect, useRef, useState } from 'react'
import type { VshaleRowOverride } from './vshaleConfig'
import type { EndpointStats } from './vshaleStats'
import { VshaleInlineMenu } from './VshaleInlineMenu'
import { scopeValue, type UserNodeScopeField, type UserNodePreviewSource } from './userNodeScopeConfig'

interface Props { rowKey: string; field: UserNodeScopeField; rowOverride?: VshaleRowOverride; stats: EndpointStats | null; globalStats: EndpointStats | null; onChange: (key: string, patch: VshaleRowOverride) => void; onPropagate: (key: string, patch: VshaleRowOverride, direction: 'up' | 'down') => void; onPropagateZone: (key: string, patch: VshaleRowOverride) => void }

export function UserNodeScopeValueCell({ rowKey, field, rowOverride, stats, globalStats, onChange, onPropagate, onPropagateZone }: Props) {
  const timer = useRef<number | null>(null)
  const currentSource = (rowOverride?.[field.sourceId] as UserNodePreviewSource | undefined) ?? field.source
  const currentManual = (rowOverride?.[field.manualId] as number | null | undefined) ?? field.manual
  const value = scopeValue(currentSource, stats, globalStats, currentManual, field.defaultValue)
  const [draft, setDraft] = useState(value == null ? '' : String(value))
  const [editing, setEditing] = useState(false)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const isOverridden = rowOverride?.[field.sourceId] != null || rowOverride?.[field.manualId] != null
  const selectionPatch = currentSource === 'manual' ? { [field.sourceId]: 'manual', [field.manualId]: currentManual } : { [field.sourceId]: currentSource, [field.manualId]: undefined }
  useEffect(() => { if (!editing) setDraft(value == null ? '' : String(value)) }, [editing, value])
  useEffect(() => () => { if (timer.current != null) window.clearTimeout(timer.current) }, [])
  const commit = (nextDraft = draft) => {
    if (timer.current != null) window.clearTimeout(timer.current)
    setEditing(false)
    if (!nextDraft.trim() || Number.isNaN(Number(nextDraft))) return setDraft(value == null ? '' : String(value))
    onChange(rowKey, { [field.sourceId]: 'manual', [field.manualId]: Number(nextDraft) })
  }
  return <div className="min-w-0" onContextMenu={(event) => { event.preventDefault(); setMenu({ x: event.clientX, y: event.clientY }) }}>
    {editing
      ? <input autoFocus type="number" value={draft} onBlur={(event) => commit(event.currentTarget.value)} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') commit(event.currentTarget.value); if (event.key === 'Escape') { setEditing(false); setDraft(value == null ? '' : String(value)) } }} className="w-full rounded-[4px] border border-accentColor bg-base px-0 py-1 text-left text-[11px] text-slate-100" />
      : <button type="button" className="w-full rounded-[4px] px-0 py-1 text-left hover:bg-[#172033]" onClick={() => { setDraft(value == null ? '' : String(value)); setEditing(true) }}><strong>{formatValue(value)}</strong></button>}
    {menu && <VshaleInlineMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} items={[
      ...(isOverridden ? [{ label: 'Reset to global', onSelect: () => onChange(rowKey, { [field.sourceId]: undefined, [field.manualId]: undefined }) }] : []),
      ...field.options.filter(([value]) => value !== 'manual').map(([value, label]) => ({ label, onSelect: () => onChange(rowKey, { [field.sourceId]: value, [field.manualId]: undefined }) })),
      { label: 'Propagate ↑', onSelect: () => onPropagate(rowKey, selectionPatch, 'up') },
      { label: 'Propagate ↓', onSelect: () => onPropagate(rowKey, selectionPatch, 'down') },
      { label: 'Propagate zone', onSelect: () => onPropagateZone(rowKey, selectionPatch) },
    ]} />}
  </div>
}

function formatValue(value: number | null) {
  if (value == null) return '...'
  return value.toFixed(2)
}
