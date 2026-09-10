// src/renderer/hooks/usePlotInstance.ts
import { useEffect, useCallback } from 'react'
import { usePlotInstanceStore, type PlotInstance } from '../stores/plotInstanceStore'
import type { PlotComponentProps } from '../plots/types'

export function usePlotInstance(
  props: PlotComponentProps,
  plotType: string
) {
  const { documentId, config } = props
  const hasHydrated = usePlotInstanceStore((s) => s.hasHydrated)
  const instance = usePlotInstanceStore(
    (s) => s.instances[documentId]
  )

  useEffect(() => {
    if (!hasHydrated || instance) return
    usePlotInstanceStore.getState()
      .initInstance(documentId, plotType, config)
  }, [config, documentId, hasHydrated, instance, plotType])

  // No cleanup — instance persists while app runs
  // Prevents curves from disappearing on pane switch

  const updateInstance = useCallback(
    (updates: Partial<PlotInstance>) => {
      usePlotInstanceStore.getState()
        .updateInstance(documentId, updates)
    },
    [documentId]
  )

  return { instance: hasHydrated ? instance : undefined, updateInstance }
}
