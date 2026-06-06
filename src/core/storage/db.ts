import { openDB, type DBSchema, type IDBPDatabase } from "idb"

import type { AppSettings, Conversation, SidebarPosition } from "~/types"
import { DEFAULT_SETTINGS, DEFAULT_SIDEBAR_POSITION } from "~/types"

const DB_NAME = "ai-conversation-switcher"
const DB_VERSION = 1

interface SwitcherDB extends DBSchema {
  conversations: {
    key: string
    value: Conversation
    indexes: { "by-platform": string; "by-extractedAt": string; "by-title": string }
  }
  settings: {
    key: string
    value: AppSettings
  }
  meta: {
    key: string
    value: SidebarPosition | Record<string, unknown>
  }
}

let dbPromise: Promise<IDBPDatabase<SwitcherDB>> | null = null

function getDb(): Promise<IDBPDatabase<SwitcherDB>> {
  if (!dbPromise) {
    dbPromise = openDB<SwitcherDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const convStore = db.createObjectStore("conversations", { keyPath: "id" })
        convStore.createIndex("by-platform", "platform")
        convStore.createIndex("by-extractedAt", "extractedAt")
        convStore.createIndex("by-title", "title")

        db.createObjectStore("settings", { keyPath: "id" as never })
        db.createObjectStore("meta", { keyPath: "key" as never })
      }
    })
  }
  return dbPromise
}

const SETTINGS_KEY = "app"
const SIDEBAR_KEY = "sidebar-position"

export async function saveConversation(conversation: Conversation): Promise<void> {
  const db = await getDb()
  await db.put("conversations", conversation)
}

export async function getConversation(id: string): Promise<Conversation | undefined> {
  const db = await getDb()
  return db.get("conversations", id)
}

export async function getAllConversations(): Promise<Conversation[]> {
  const db = await getDb()
  const all = await db.getAll("conversations")
  return all.sort(
    (a, b) => new Date(b.extractedAt).getTime() - new Date(a.extractedAt).getTime()
  )
}

export async function deleteConversation(id: string): Promise<void> {
  const db = await getDb()
  await db.delete("conversations", id)
}

export async function searchConversations(query: string): Promise<Conversation[]> {
  const all = await getAllConversations()
  const q = query.trim().toLowerCase()
  if (!q) return all
  return all.filter(
    (c) =>
      c.title.toLowerCase().includes(q) ||
      c.platform.toLowerCase().includes(q) ||
      c.messages.some((m) => m.content.toLowerCase().includes(q))
  )
}

export async function filterConversationsByPlatform(
  platform: string | null
): Promise<Conversation[]> {
  const all = await getAllConversations()
  if (!platform) return all
  return all.filter((c) => c.platform === platform)
}

export async function getSettings(): Promise<AppSettings> {
  const db = await getDb()
  const stored = await db.get("settings", SETTINGS_KEY)
  if (!stored) return { ...DEFAULT_SETTINGS }
  const { id: _id, ...rest } = stored as AppSettings & { id?: string }
  return { ...DEFAULT_SETTINGS, ...rest }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getDb()
  await db.put("settings", { ...settings, id: SETTINGS_KEY } as AppSettings & {
    id: string
  })
}

export async function getSidebarPosition(): Promise<SidebarPosition> {
  const db = await getDb()
  const stored = await db.get("meta", SIDEBAR_KEY)
  return (stored as SidebarPosition | undefined) ?? { ...DEFAULT_SIDEBAR_POSITION }
}

export async function saveSidebarPosition(position: SidebarPosition): Promise<void> {
  const db = await getDb()
  await db.put("meta", { key: SIDEBAR_KEY, ...position })
}

/** Reset DB — used in tests */
export async function clearDatabase(): Promise<void> {
  const db = await getDb()
  await db.clear("conversations")
}
