import { describe, expect, it } from "vitest"

import type { Conversation } from "~/types"
import {
  conversationToJson,
  conversationToMarkdown,
  conversationToTxt,
  exportConversation,
  formatConversationForInjection
} from "~/utils/conversation-format"

const sample: Conversation = {
  id: "conv_1",
  title: "Test Chat",
  platform: "chatgpt",
  messages: [
    { id: "m1", role: "user", content: "Hello" },
    { id: "m2", role: "assistant", content: "Hi there!" }
  ],
  extractedAt: "2026-06-01T12:00:00.000Z"
}

describe("conversation-format", () => {
  it("formats injection prompt with conversation block", () => {
    const text = formatConversationForInjection(sample)
    expect(text).toContain("===== CONVERSATION =====")
    expect(text).toContain("User: Hello")
    expect(text).toContain("Assistant: Hi there!")
    expect(text).toContain("Continue from the latest point")
  })

  it("exports txt format", () => {
    const { content, extension } = exportConversation(sample, "txt")
    expect(extension).toBe("txt")
    expect(content).toContain("Test Chat")
    expect(content).toContain("[USER]")
  })

  it("exports markdown format", () => {
    const md = conversationToMarkdown(sample)
    expect(md).toContain("# Test Chat")
    expect(md).toContain("### You")
  })

  it("exports json format", () => {
    const json = conversationToJson(sample)
    const parsed = JSON.parse(json) as Conversation
    expect(parsed.id).toBe("conv_1")
  })

  it("txt includes platform metadata", () => {
    const txt = conversationToTxt(sample)
    expect(txt).toContain("Platform: chatgpt")
  })
})
