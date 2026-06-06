import { describe, expect, it } from "vitest"

import { formatConversationForInjection } from "~/utils/conversation-format"
import type { Conversation } from "~/types"

/**
 * Integration-style test for the continue flow payload shape.
 * Full E2E requires a browser environment with extension APIs.
 */
describe("continue flow integration", () => {
  it("builds injectable prompt from multi-turn conversation", () => {
    const conversation: Conversation = {
      id: "c1",
      title: "Architecture Review",
      platform: "claude",
      extractedAt: new Date().toISOString(),
      messages: [
        { id: "1", role: "user", content: "Design a Chrome extension." },
        {
          id: "2",
          role: "assistant",
          content: "Use Plasmo with provider adapters."
        },
        { id: "3", role: "user", content: "Add IndexedDB storage." }
      ]
    }

    const prompt = formatConversationForInjection(conversation)
    expect(prompt).toMatch(/continued from another AI platform/i)
    expect(prompt).toContain("Design a Chrome extension.")
    expect(prompt).toContain("Add IndexedDB storage.")
    expect(prompt).not.toMatch(/auto-send/i)
  })
})
