import { create } from 'zustand'
import type { PropertiesContext } from '../properties/types'
import { useAppStore } from '../shared/stores/appStore'

interface PropertiesStore {
  context: PropertiesContext
  setContext: (ctx: PropertiesContext) => void
  clearContext: () => void
}

export const usePropertiesStore = create<PropertiesStore>((set) => ({
  context: null,
  setContext: (context) => {
    useAppStore.getState().setRightDockView('properties')
    set({ context })
  },
  clearContext: () => set({ context: null }),
}))
