import { useEffect, useRef, useState } from 'react'
import type { PhitRowOverride } from './phitConfig'
import { VshaleInlineMenu } from './VshaleInlineMenu'

interface Props {
  rowKey: string
  value: number
  rowOverride?: PhitRowOverride
  onChange: (key: string, patch: PhitRowOverride) => void
  onPropagate: (key: string, patch: PhitRowOverride, direction: 'up' | 'down') => void
  onPropagateZone: (key: string, patch: PhitRowOverride) => void
}

export function PhitRhoMfCell({ rowKey, value, rowOverride, onChange, onPropagate, onPropagateZone }: Props) {
  const timer = useRef<number | null>(null)
  const [draft, setDraft] = useState(String(value))
  const [editing, setEditing] = useState(false)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const isOverridden = rowOverride?.rhoMf != null
  useEffect(() => {
    if (!editing) setDraft(String(value))
  }, [editing, value])
  useEffect(() => () => {
    if (timer.current != null) window.clearTimeout(timer.current)
  }, [])
  const commit = (nextDraft = draft) => {
    if (timer.current != null) window.clearTimeout(timer.current)
    setEditing(false)
    if (!nextDraft.trim() || Number.isNaN(Number(nextDraft))) return setDraft(String(value))
    onChange(rowKey, { rhoMf: Number(nextDraft) })
  }
  const updateDraft = (nextDraft: string) => {
    setDraft(nextDraft)
    if (timer.current != null) window.clearTimeout(timer.current)
    if (!nextDraft.trim() || Number.isNaN(Number(nextDraft))) return
    timer.current = window.setTimeout(() => {
      timer.current = null
      onChange(rowKey, { rhoMf: Number(nextDraft) })
    }, 90)
  }
  const selectionPatch = { rhoMf: value }
  return <div className="min-w-0" onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }) }}>
    {editing
      ? <input autoFocus type="number" step="any" value={draft} onBlur={(e) => commit(e.currentTarget.value)} onChange={(e) => updateDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') commit(e.currentTarget.value); if (e.key === 'Escape') { if (timer.current != null) window.clearTimeout(timer.current); timer.current = null; setEditing(false); setDraft(String(value)) } }} className="w-full rounded-[4px] border border-accentColor bg-base px-0 py-1 text-left text-[11px] text-slate-100" />
      : <button type="button" className="w-full rounded-[4px] px-0 py-1 text-left hover:bg-[#172033]" onClick={() => { setDraft(String(value)); setEditing(true) }}><strong>{value.toFixed(2)}</strong></button>}
    {menu && <VshaleInlineMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} items={[
      ...(isOverridden ? [{ label: 'Reset to global', onSelect: () => onChange(rowKey, { rhoMf: undefined }) }] : []),
      { label: 'Propagate ↑', onSelect: () => onPropagate(rowKey, selectionPatch, 'up') },
      { label: 'Propagate ↓', onSelect: () => onPropagate(rowKey, selectionPatch, 'down') },
      { label: 'Propagate zone', onSelect: () => onPropagateZone(rowKey, selectionPatch) },
    ]} />}
  </div>
}
