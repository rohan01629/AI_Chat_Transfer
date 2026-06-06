import { create } from "zustand"

import {
  filterHistory,
  listHistory,
  removeFromHistory,
  searchHistory
} from "~/core/history"
import type { Conversation } from "~/types"

interface HistoryState {
  conversations: Conversation[]
  loading: boolean
  searchQuery: string
  platformFilter: string | null
  loadHistory: () => Promise<void>
  setSearchQuery: (query: string) => void
  setPlatformFilter: (platform: string | null) => void
  refresh: () => Promise<void>
  deleteItem: (id: string) => Promise<void>
}

export const useHistoryStore = create<HistoryState>((set, get) => ({
  conversations: [],
  loading: false,
  searchQuery: "",
  platformFilter: null,

  loadHistory: async () => {
    set({ loading: true })
    const { searchQuery, platformFilter } = get()
    let items = searchQuery
      ? await searchHistory(searchQuery)
      : await listHistory()
    if (platformFilter) {
      items = items.filter((c) => c.platform === platformFilter)
    } else if (!searchQuery) {
      items = await filterHistory(null)
    }
    set({ conversations: items, loading: false })
  },

  setSearchQuery: (query) => {
    set({ searchQuery: query })
    void get().refresh()
  },

  setPlatformFilter: (platform) => {
    set({ platformFilter: platform })
    void get().refresh()
  },

  refresh: async () => {
    await get().loadHistory()
  },

  deleteItem: async (id) => {
    await removeFromHistory(id)
    await get().refresh()
  }
}))
