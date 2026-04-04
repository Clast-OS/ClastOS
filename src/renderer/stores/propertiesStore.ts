import { create } from 'zustand'
import type { PropertiesContext } from '../properties/types'

interface PropertiesStore {
  context: PropertiesContext
  setContext: (ctx: PropertiesContext) => void
  clearContext: () => void
}

export const usePropertiesStore = create<PropertiesStore>((set) => ({
  context: null,
  setContext: (context) => set({ context }),
  clearContext: () => set({ context: null }),
}))
