import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { electronStorage } from '../../lib/electronStorage'
import type { UserNodeRecord } from './types'
import { contractFromRecord, emptyUserNodeContract } from './userNodeContractDraft'
import { defaultPythonSource, defaultWikiSource, type UserNodeEditorDraft } from './userNodeEditorDraft'

export type UserNodeSourceTab = 'python' | 'wiki'

interface UserNodeEditorState {
  draft: UserNodeEditorDraft | null
  activeSourceTab: UserNodeSourceTab
  closeDraft: () => void
  mergeDraft: (patch: Partial<UserNodeEditorDraft>) => void
  mergeDraftForId: (id: string, patch: Partial<UserNodeEditorDraft>) => void
  openExistingDraft: (node: UserNodeRecord) => void
  openNewDraft: () => void
  setActiveSourceTab: (tab: UserNodeSourceTab) => void
  setDraft: (draft: UserNodeEditorDraft) => void
}

export const useUserNodeEditorStore = create<UserNodeEditorState>()(
  persist(
    (set) => ({
      draft: null,
      activeSourceTab: 'python',
      closeDraft: () => set({ draft: null }),
      mergeDraft: (patch) => set((state) => ({ draft: state.draft ? { ...state.draft, ...patch } : null })),
      mergeDraftForId: (id, patch) => set((state) => {
        if (state.draft?.id !== id) return state
        return { draft: { ...state.draft, ...patch } }
      }),
      openExistingDraft: (node) => set({ draft: { ...contractFromRecord(node), python_source: '', wiki_source: '' }, activeSourceTab: 'python' }),
      openNewDraft: () => set({
        draft: {
          ...emptyUserNodeContract(),
          python_source: defaultPythonSource(),
          wiki_source: defaultWikiSource(),
        },
        activeSourceTab: 'python',
      }),
      setActiveSourceTab: (tab) => set({ activeSourceTab: tab }),
      setDraft: (draft) => set({ draft }),
    }),
    {
      name: 'clastos-user-node-editor-v1',
      storage: createJSONStorage(() => electronStorage),
      partialize: (state) => ({ draft: state.draft, activeSourceTab: state.activeSourceTab }),
    },
  ),
)
