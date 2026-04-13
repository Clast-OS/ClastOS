import { useEffect, useRef, useState } from 'react'
import type { VshaleRowOverride } from './vshaleConfig'

type Overrides = Record<string, VshaleRowOverride>
const clone = (value: Overrides | undefined) => Object.fromEntries(Object.entries(value ?? {}).map(([key, item]) => [key, { ...item }]))

export function useVshaleOverrideHistory(current: Overrides | undefined, onApply: (next: Overrides) => void, historyKey: string) {
  const past = useRef<Overrides[]>([])
  const future = useRef<Overrides[]>([])
  const [, refresh] = useState(0)
  const touch = () => refresh((value) => value + 1)
  const apply = (next: Overrides) => {
    const currentValue = clone(current)
    const nextValue = clone(next)
    if (JSON.stringify(currentValue) === JSON.stringify(nextValue)) return
    past.current = [...past.current.slice(-49), currentValue]
    future.current = []
    onApply(nextValue)
    touch()
  }
  const undo = () => {
    const previous = past.current[past.current.length - 1]
    if (!previous) return
    future.current = [clone(current), ...future.current].slice(0, 50)
    past.current = past.current.slice(0, -1)
    onApply(clone(previous))
    touch()
  }
  const redo = () => {
    const next = future.current[0]
    if (!next) return
    past.current = [...past.current.slice(-49), clone(current)]
    future.current = future.current.slice(1)
    onApply(clone(next))
    touch()
  }
  useEffect(() => { past.current = []; future.current = []; touch() }, [historyKey])
  return { apply, undo, redo, canUndo: past.current.length > 0, canRedo: future.current.length > 0 }
}
