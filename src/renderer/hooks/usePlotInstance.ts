// src/renderer/hooks/usePlotInstance.ts
import { useEffect } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { usePlotInstanceStore, type PlotInstance } from '../stores/plotInstanceStore'
import type { PlotComponentProps } from '../plots/types'

export function usePlotInstance(
  props: PlotComponentProps,
  plotType: string
) {
  const { documentId, config } = props
  const { initInstance, destroyInstance, updateInstance } =
    usePlotInstanceStore(useShallow((s) => ({
      initInstance: s.initInstance,
      destroyInstance: s.destroyInstance,
      updateInstance: s.updateInstance,
    })))

  useEffect(() => {
    initInstance(documentId, plotType, config)
    return () => {
      destroyInstance(documentId)
    }
  }, [documentId, initInstance, destroyInstance, plotType, config])

  const instance = usePlotInstanceStore(
    (s) => s.instances[documentId]
  )

  return {
    instance,
    updateInstance: (updates: Partial<PlotInstance>) =>
      updateInstance(documentId, updates),
  }
}
