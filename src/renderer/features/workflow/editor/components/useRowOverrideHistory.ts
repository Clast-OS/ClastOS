import { useEffect, useRef, useState } from 'react'

const clone = <T extends Record<string, unknown>>(value: Record<string, T> | undefined) =>
  Object.fromEntries(Object.entries(value ?? {}).map(([key, item]) => [key, { ...item }])) as Record<string, T>

export function useRowOverrideHistory<T extends Record<string, unknown>>(
  current: Record<string, T> | undefined,
  onApply: (next: Record<string, T>) => void,
  historyKey: string,
) {
  const past = useRef<Record<string, T>[]>([])
  const future = useRef<Record<string, T>[]>([])
  const [, refresh] = useState(0)
  const touch = () => refresh((value) => value + 1)
  const apply = (next: Record<string, T>) => {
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
