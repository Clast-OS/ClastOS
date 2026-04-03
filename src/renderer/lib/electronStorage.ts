import type { StateStorage } from 'zustand/middleware'

/**
 * Custom Zustand storage backend backed by electron-store (disk file).
 * Survives renderer reloads, screen saver, app restarts, and system sleep.
 */
export const electronStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    try {
      const value = await window.electronAPI.storeGet(name)
      return value ? JSON.stringify(value) : null
    } catch {
      return null
    }
  },

  setItem: async (name: string, value: string): Promise<void> => {
    try {
      await window.electronAPI.storeSet(name, JSON.parse(value))
    } catch (_e) {
      // fail silently — state will be re-derived
    }
  },

  removeItem: async (name: string): Promise<void> => {
    try {
      await window.electronAPI.storeDelete(name)
    } catch (_e) {
      // fail silently
    }
  },
}
