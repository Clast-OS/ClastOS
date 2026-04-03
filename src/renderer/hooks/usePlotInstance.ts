// src/renderer/hooks/usePlotInstance.ts
import { useEffect } from 'react'
import { usePlotInstanceStore } from '../stores/plotInstanceStore'
import type { PlotComponentProps } from '../plots/types'

export function usePlotInstance(
  props: PlotComponentProps,
  plotType: string
) {
  const { documentId, config } = props
  const { initInstance, destroyInstance, updateInstance } =
    usePlotInstanceStore()

  useEffect(() => {
    initInstance(documentId, plotType, config)
    return () => {
      destroyInstance(documentId)
    }
  }, [documentId])

  const instance = usePlotInstanceStore(
    s => s.instances[documentId]
  )

  return {
    instance,
    updateInstance: (updates: Record<string, unknown>) =>
      updateInstance(documentId, updates as any),
  }
}
