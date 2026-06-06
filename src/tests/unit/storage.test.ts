import { beforeEach, describe, expect, it } from "vitest"

import {
  clearDatabase,
  getAllConversations,
  saveConversation,
  searchConversations
} from "~/core/storage/db"
import type { Conversation } from "~/types"

const sample: Conversation = {
  id: "conv_test",
  title: "Storage Test",
  platform: "gemini",
  messages: [{ id: "m1", role: "user", content: "test query" }],
  extractedAt: new Date().toISOString()
}

describe("IndexedDB storage", () => {
  beforeEach(async () => {
    await clearDatabase()
  })

  it("saves and retrieves conversations", async () => {
    await saveConversation(sample)
    const all = await getAllConversations()
    expect(all).toHaveLength(1)
    expect(all[0]?.title).toBe("Storage Test")
  })

  it("searches by content", async () => {
    await saveConversation(sample)
    const results = await searchConversations("test query")
    expect(results).toHaveLength(1)
  })
})
