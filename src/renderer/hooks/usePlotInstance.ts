// src/renderer/hooks/usePlotInstance.ts
import { useRef, useEffect, useCallback } from 'react'
import { usePlotInstanceStore, type PlotInstance } from '../stores/plotInstanceStore'
import type { PlotComponentProps } from '../plots/types'

export function usePlotInstance(
  props: PlotComponentProps,
  plotType: string
) {
  const { documentId, config } = props
  const initialized = useRef(false)

  // Read instance from store
  const instance = usePlotInstanceStore(
    (s) => s.instances[documentId]
  )

  // Initialize synchronously on first render if not exists
  if (!initialized.current && !instance) {
    initialized.current = true
    usePlotInstanceStore.getState()
      .initInstance(documentId, plotType, config)
  }

  // Get the freshly initialized instance
  const freshInstance = usePlotInstanceStore(
    (s) => s.instances[documentId]
  )

  useEffect(() => {
    return () => {
      usePlotInstanceStore.getState()
        .destroyInstance(documentId)
    }
  }, [documentId])

  const updateInstance = useCallback(
    (updates: Partial<PlotInstance>) => {
      usePlotInstanceStore.getState()
        .updateInstance(documentId, updates)
    },
    [documentId]
  )

  return { instance: freshInstance, updateInstance }
}
