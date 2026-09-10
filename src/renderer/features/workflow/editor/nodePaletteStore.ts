import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { electronStorage } from '../../../lib/electronStorage'
import { userNodeCategoryLabel } from '../../user-nodes/userNodeCategories'

interface NodePaletteState {
  assignments: Record<string, string>
  collapsedCategories: Record<string, boolean>
  customCategories: string[]
  addCategory: (category: string) => void
  assignNodeCategory: (nodeId: string, category: string) => void
  toggleCategoryCollapsed: (category: string) => void
}

export const useNodePaletteStore = create<NodePaletteState>()(
  persist(
    (set) => ({
      assignments: {},
      collapsedCategories: {},
      customCategories: [],
      addCategory: (category) => {
        const label = userNodeCategoryLabel(category)
        set((state) => {
          if (state.customCategories.some((item) => item.toLowerCase() === label.toLowerCase())) return state
          return { customCategories: [...state.customCategories, label] }
        })
      },
      assignNodeCategory: (nodeId, category) => {
        const label = userNodeCategoryLabel(category)
        set((state) => ({
          assignments: { ...state.assignments, [nodeId]: label },
          customCategories: state.customCategories.some((item) => item.toLowerCase() === label.toLowerCase())
            ? state.customCategories
            : [...state.customCategories, label],
        }))
      },
      toggleCategoryCollapsed: (category) => {
        const label = userNodeCategoryLabel(category)
        set((state) => ({
          collapsedCategories: {
            ...state.collapsedCategories,
            [label]: !state.collapsedCategories[label],
          },
        }))
      },
    }),
    {
      name: 'clastos-node-palette-v1',
      storage: createJSONStorage(() => electronStorage),
      partialize: (state) => ({
        assignments: state.assignments,
        collapsedCategories: state.collapsedCategories,
        customCategories: state.customCategories,
      }),
    },
  ),
)
