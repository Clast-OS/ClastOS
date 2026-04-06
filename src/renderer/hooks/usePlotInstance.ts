// src/renderer/hooks/usePlotInstance.ts
import { useRef, useCallback } from 'react'
import { usePlotInstanceStore, type PlotInstance } from '../stores/plotInstanceStore'
import type { PlotComponentProps } from '../plots/types'

export function usePlotInstance(
  props: PlotComponentProps,
  plotType: string
) {
  const { documentId, config } = props
  const initialized = useRef(false)
  const hasHydrated = usePlotInstanceStore((s) => s.hasHydrated)

  // Read instance from store
  const instance = usePlotInstanceStore(
    (s) => s.instances[documentId]
  )

  // Wait for persisted state before creating a fresh instance.
  if (!initialized.current && hasHydrated && !instance) {
    initialized.current = true
    usePlotInstanceStore.getState()
      .initInstance(documentId, plotType, config)
  }

  // Get the freshly initialized instance
  const freshInstance = usePlotInstanceStore(
    (s) => s.instances[documentId]
  )

  // No cleanup — instance persists while app runs
  // Prevents curves from disappearing on pane switch

  const updateInstance = useCallback(
    (updates: Partial<PlotInstance>) => {
      usePlotInstanceStore.getState()
        .updateInstance(documentId, updates)
    },
    [documentId]
  )

  return { instance: hasHydrated ? freshInstance : undefined, updateInstance }
}
