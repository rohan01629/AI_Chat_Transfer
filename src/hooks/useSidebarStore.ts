import { create } from "zustand"

import { getSidebarPosition, saveSidebarPosition } from "~/core/storage/db"
import type { SidebarPosition } from "~/types"
import { DEFAULT_SIDEBAR_POSITION } from "~/types"

interface SidebarState extends SidebarPosition {
  loaded: boolean
  limitBannerVisible: boolean
  loadPosition: () => Promise<void>
  setPosition: (x: number, y: number) => void
  toggleCollapsed: () => void
  persist: () => Promise<void>
  setLimitBannerVisible: (visible: boolean) => void
}

export const useSidebarStore = create<SidebarState>((set, get) => ({
  ...DEFAULT_SIDEBAR_POSITION,
  loaded: false,
  limitBannerVisible: false,

  loadPosition: async () => {
    const pos = await getSidebarPosition()
    set({ ...pos, loaded: true })
  },

  setPosition: (x, y) => set({ x, y }),

  toggleCollapsed: () => set((s) => ({ collapsed: !s.collapsed })),

  persist: async () => {
    const { x, y, collapsed } = get()
    await saveSidebarPosition({ x, y, collapsed })
  },

  setLimitBannerVisible: (visible) => set({ limitBannerVisible: visible })
}))
