import { create } from "zustand"

import { getSettings, saveSettings } from "~/core/storage/db"
import type { AppSettings } from "~/types"
import { DEFAULT_SETTINGS } from "~/types"

interface SettingsState {
  settings: AppSettings
  loaded: boolean
  loadSettings: () => Promise<void>
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: { ...DEFAULT_SETTINGS },
  loaded: false,

  loadSettings: async () => {
    const settings = await getSettings()
    set({ settings, loaded: true })
  },

  updateSettings: async (partial) => {
    const next = { ...get().settings, ...partial }
    await saveSettings(next)
    set({ settings: next })
  }
}))
