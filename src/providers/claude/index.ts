import { AppError, ErrorCodes } from "~/core/storage/errors"
import type { AIProvider, Conversation, Message } from "~/types"
import { generateId } from "~/utils/id"
import { delay, safeClick, setInputValue, waitForElement } from "~/utils/dom"
import { formatConversationForInjection } from "~/utils/conversation-format"
import { textIndicatesLimit } from "~/utils/limit-patterns"

const PLATFORM_ID = "claude"

function isClaudeHost(): boolean {
  return window.location.hostname === "claude.ai"
}

function extractTitle(): string {
  const title =
    document.querySelector("[data-testid='chat-title']")?.textContent?.trim() ??
    document.querySelector("h1")?.textContent?.trim() ??
    document.title.replace(/\s*-\s*Claude.*/i, "").trim()
  return title || "Claude Conversation"
}

function parseMessagesFromDom(): Message[] {
  const messages: Message[] = []

  // Claude groups messages in data-testid containers
  const humanMessages = document.querySelectorAll(
    '[data-testid="user-message"], .font-user-message, [class*="UserMessage"]'
  )
  const assistantMessages = document.querySelectorAll(
    '[data-testid="assistant-message"], .font-claude-message, [class*="AssistantMessage"]'
  )

  if (humanMessages.length > 0 || assistantMessages.length > 0) {
    const maxLen = Math.max(humanMessages.length, assistantMessages.length)
    for (let i = 0; i < maxLen; i++) {
      const userEl = humanMessages[i]
      const asstEl = assistantMessages[i]
      if (userEl) {
        const content = userEl.textContent?.trim() ?? ""
        if (content) messages.push({ id: generateId("msg"), role: "user", content })
      }
      if (asstEl) {
        const content = asstEl.textContent?.trim() ?? ""
        if (content)
          messages.push({ id: generateId("msg"), role: "assistant", content })
      }
    }
    if (messages.length > 0) return messages
  }

  // Fallback: alternating message blocks in main chat
  const blocks = document.querySelectorAll(
    ".prose, [class*='Message'], main .group\\/conversation-turn"
  )
  blocks.forEach((node, index) => {
    const content = node.textContent?.trim() ?? ""
    if (!content || content.length < 2) return
    const isUser =
      node.closest('[data-is-human-message="true"]') !== null ||
      node.className.includes("user")
    messages.push({
      id: generateId("msg"),
      role: isUser ? "user" : index % 2 === 0 ? "user" : "assistant",
      content
    })
  })

  return messages
}

export const claudeProvider: AIProvider = {
  name: "Claude",
  platformId: PLATFORM_ID,
  homepageUrl: "https://claude.ai/new",

  detect(): boolean {
    return isClaudeHost()
  },

  async extractConversation(): Promise<Conversation> {
    const messages = parseMessagesFromDom()
    if (messages.length === 0) {
      throw new AppError(
        "No messages found on this Claude page.",
        ErrorCodes.EXTRACTION_FAILED
      )
    }
    return {
      id: generateId("conv"),
      title: extractTitle(),
      platform: PLATFORM_ID,
      messages,
      extractedAt: new Date().toISOString()
    }
  },

  async injectConversation(conversation: Conversation): Promise<void> {
    const prompt = formatConversationForInjection(conversation)

    const selectors = [
      'div[contenteditable="true"][aria-label*="Write"]',
      'div[contenteditable="true"][data-placeholder]',
      'div.ProseMirror',
      'div[contenteditable="true"]'
    ]

    for (const selector of selectors) {
      try {
        const el = (await waitForElement(selector, 12000)) as HTMLElement
        setInputValue(el, prompt)
        el.focus()
        return
      } catch {
        continue
      }
    }

    throw new AppError(
      "Could not find Claude input field.",
      ErrorCodes.INJECTION_FAILED
    )
  },

  async startNewChat(): Promise<void> {
    const selectors = [
      'a[href="/new"]',
      'button[aria-label*="New chat"]',
      '[data-testid="new-chat-button"]'
    ]

    for (const selector of selectors) {
      const btn = document.querySelector(selector)
      if (safeClick(btn)) {
        await delay(500)
        return
      }
    }

    window.location.href = this.homepageUrl
  },

  async detectLimitReached(): Promise<boolean> {
    return textIndicatesLimit(document.body.innerText)
  }
}
