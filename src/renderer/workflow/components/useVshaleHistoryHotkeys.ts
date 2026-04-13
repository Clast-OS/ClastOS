import { useEffect } from 'react'

const editing = (node: EventTarget | null) => node instanceof HTMLElement && (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA' || node.tagName === 'SELECT' || node.isContentEditable)

export function useVshaleHistoryHotkeys(undo: () => void, redo: () => void, canUndo: boolean, canRedo: boolean) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (editing(event.target) || !(event.metaKey || event.ctrlKey) || event.altKey || event.key.toLowerCase() !== 'z') return
      if (event.shiftKey) { if (!canRedo) return; event.preventDefault(); redo(); return }
      if (!canUndo) return
      event.preventDefault()
      undo()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [canRedo, canUndo, redo, undo])
}
