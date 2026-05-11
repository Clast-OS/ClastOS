import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { electronStorage } from '../../lib/electronStorage'
import type { UserNodeRecord } from './types'
import { contractFromRecord, emptyUserNodeContract } from './userNodeContractDraft'
import { defaultPythonSource, defaultWikiSource, type UserNodeEditorDraft } from './userNodeEditorDraft'

export type UserNodeSourceTab = 'python' | 'wiki'
export type UserNodePropertiesTab = 'contract' | 'scope'
export type UserNodeRunTone = 'error' | 'result'

interface UserNodeEditorState {
  draft: UserNodeEditorDraft | null
  activePropertiesTab: UserNodePropertiesTab
  activeSourceTab: UserNodeSourceTab
  lastRunOutput: string | null
  lastRunTone: UserNodeRunTone
  closeDraft: () => void
  mergeDraft: (patch: Partial<UserNodeEditorDraft>) => void
  mergeDraftForId: (id: string, patch: Partial<UserNodeEditorDraft>) => void
  openExistingDraft: (node: UserNodeRecord) => void
  openNewDraft: () => void
  setActivePropertiesTab: (tab: UserNodePropertiesTab) => void
  setActiveSourceTab: (tab: UserNodeSourceTab) => void
  setDraft: (draft: UserNodeEditorDraft) => void
  setLastRunOutput: (value: string | null, tone?: UserNodeRunTone) => void
}

export const useUserNodeEditorStore = create<UserNodeEditorState>()(
  persist(
    (set) => ({
      draft: null,
      activePropertiesTab: 'contract',
      activeSourceTab: 'python',
      lastRunOutput: null,
      lastRunTone: 'result',
      closeDraft: () => set({ draft: null, lastRunOutput: null, lastRunTone: 'result' }),
      mergeDraft: (patch) => set((state) => ({ draft: state.draft ? { ...state.draft, ...patch } : null })),
      mergeDraftForId: (id, patch) => set((state) => {
        if (state.draft?.id !== id) return state
        return { draft: { ...state.draft, ...patch } }
      }),
      openExistingDraft: (node) => set({
        draft: { ...contractFromRecord(node), python_source: '', wiki_source: '' },
        activePropertiesTab: 'contract',
        activeSourceTab: 'python',
        lastRunOutput: null,
        lastRunTone: 'result',
      }),
      openNewDraft: () => set({
        draft: {
          ...emptyUserNodeContract(),
          python_source: defaultPythonSource(),
          wiki_source: defaultWikiSource(),
        },
        activePropertiesTab: 'contract',
        activeSourceTab: 'python',
        lastRunOutput: null,
        lastRunTone: 'result',
      }),
      setActivePropertiesTab: (tab) => set({ activePropertiesTab: tab }),
      setActiveSourceTab: (tab) => set({ activeSourceTab: tab }),
      setDraft: (draft) => set({ draft }),
      setLastRunOutput: (value, tone = 'result') => set({ lastRunOutput: value, lastRunTone: tone }),
    }),
    {
      name: 'clastos-user-node-editor-v1',
      version: 2,
      storage: createJSONStorage(() => electronStorage),
      migrate: (state) => ({
        ...(state as Partial<UserNodeEditorState>),
        draft: null,
      }),
      partialize: (state) => ({
        activePropertiesTab: state.activePropertiesTab,
        activeSourceTab: state.activeSourceTab,
      }),
    },
  ),
)
