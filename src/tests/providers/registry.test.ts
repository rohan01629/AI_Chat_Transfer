import { beforeEach, describe, expect, it } from "vitest"

import { initProviders } from "~/providers"
import {
  detectActiveProvider,
  getAllProviders,
  getProvider,
  registerProvider
} from "~/providers/registry"
import type { AIProvider, Conversation } from "~/types"

const mockProvider = (platformId: string, detectResult: boolean): AIProvider => ({
  name: platformId,
  platformId,
  homepageUrl: `https://example.com/${platformId}`,
  detect: () => detectResult,
  extractConversation: async (): Promise<Conversation> => ({
    id: "x",
    title: "t",
    platform: platformId,
    messages: [],
    extractedAt: new Date().toISOString()
  }),
  injectConversation: async () => undefined,
  startNewChat: async () => undefined,
  detectLimitReached: async () => false
})

describe("provider registry", () => {
  beforeEach(() => {
    initProviders()
  })

  it("registers built-in providers", () => {
    expect(getAllProviders().length).toBeGreaterThanOrEqual(3)
    expect(getProvider("chatgpt")).toBeDefined()
    expect(getProvider("gemini")).toBeDefined()
    expect(getProvider("claude")).toBeDefined()
  })

  it("detects active provider when detect returns true", () => {
    registerProvider(mockProvider("custom", true))
    const active = detectActiveProvider()
    expect(active?.platformId).toBe("custom")
  })
})
