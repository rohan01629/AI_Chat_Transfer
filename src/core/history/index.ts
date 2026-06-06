import {
  deleteConversation,
  filterConversationsByPlatform,
  getAllConversations,
  getConversation,
  saveConversation,
  searchConversations
} from "~/core/storage/db"
import type { Conversation } from "~/types"

export async function saveToHistory(conversation: Conversation): Promise<Conversation> {
  await saveConversation(conversation)
  return conversation
}

export async function listHistory(): Promise<Conversation[]> {
  return getAllConversations()
}

export async function findInHistory(id: string): Promise<Conversation | undefined> {
  return getConversation(id)
}

export async function removeFromHistory(id: string): Promise<void> {
  await deleteConversation(id)
}

export async function searchHistory(query: string): Promise<Conversation[]> {
  return searchConversations(query)
}

export async function filterHistory(platform: string | null): Promise<Conversation[]> {
  return filterConversationsByPlatform(platform)
}
