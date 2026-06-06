import { AppError, ErrorCodes } from "~/core/storage/errors"
import type { AIProvider, Conversation, Message } from "~/types"
import { generateId } from "~/utils/id"
import { delay, safeClick, setInputValue, waitForElement } from "~/utils/dom"
import { formatConversationForInjection } from "~/utils/conversation-format"
import { textIndicatesLimit } from "~/utils/limit-patterns"

const PLATFORM_ID = "gemini"

function isGeminiHost(): boolean {
  return window.location.hostname.includes("gemini.google.com")
}

function extractTitle(): string {
  const title =
    document.querySelector(".conversation-title")?.textContent?.trim() ??
    document.title.replace(/\s*-\s*Gemini.*/i, "").trim()
  return title || "Gemini Conversation"
}

function parseMessagesFromDom(): Message[] {
  const messages: Message[] = []

  // Gemini conversation turns
  const turnSelectors = [
    "message-content",
    ".model-response-text",
    ".query-text",
    "[data-message-id]",
    ".conversation-container user-query, .conversation-container model-response"
  ]

  const userBlocks = document.querySelectorAll(
    'user-query, [class*="user-query"], .query-text-line'
  )
  const modelBlocks = document.querySelectorAll(
    'model-response, [class*="model-response"], .model-response-text'
  )

  if (userBlocks.length > 0 || modelBlocks.length > 0) {
    const maxLen = Math.max(userBlocks.length, modelBlocks.length)
    for (let i = 0; i < maxLen; i++) {
      const userEl = userBlocks[i]
      const modelEl = modelBlocks[i]
      if (userEl) {
        const content = userEl.textContent?.trim() ?? ""
        if (content) {
          messages.push({ id: generateId("msg"), role: "user", content })
        }
      }
      if (modelEl) {
        const content = modelEl.textContent?.trim() ?? ""
        if (content) {
          messages.push({ id: generateId("msg"), role: "assistant", content })
        }
      }
    }
    if (messages.length > 0) return messages
  }

  // Generic fallback: paired message containers
  const containers = document.querySelectorAll(
    ".conversation-container > *, .chat-history > *"
  )
  containers.forEach((node, index) => {
    const text = node.textContent?.trim() ?? ""
    if (!text) return
    const role: Message["role"] = index % 2 === 0 ? "user" : "assistant"
    messages.push({ id: generateId("msg"), role, content: text })
  })

  // Last resort: rich-text areas in chat
  if (messages.length === 0) {
    document.querySelectorAll(".message-content, rich-text").forEach((node, index) => {
      const content = node.textContent?.trim() ?? ""
      if (!content) return
      messages.push({
        id: generateId("msg"),
        role: index % 2 === 0 ? "user" : "assistant",
        content
      })
    })
  }

  void turnSelectors
  return messages
}

export const geminiProvider: AIProvider = {
  name: "Gemini",
  platformId: PLATFORM_ID,
  homepageUrl: "https://gemini.google.com/app",

  detect(): boolean {
    return isGeminiHost()
  },

  async extractConversation(): Promise<Conversation> {
    const messages = parseMessagesFromDom()
    if (messages.length === 0) {
      throw new AppError(
        "No messages found on this Gemini page.",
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

    // Click into the prompt area first — Gemini lazy-loads the editor
    const clickTargets = [
      'div[contenteditable="true"]',
      ".ql-editor",
      "rich-textarea",
      '[aria-label*="Enter a prompt"]',
      '[placeholder*="Enter"]'
    ]
    for (const sel of clickTargets) {
      const t = document.querySelector(sel)
      if (t instanceof HTMLElement) {
        t.click()
        t.focus()
        break
      }
    }

    await delay(800)

    const selectors = [
      'div[contenteditable="true"][aria-label*="Enter"]',
      'div[contenteditable="true"][role="textbox"]',
      ".ql-editor[contenteditable='true']",
      ".ql-editor",
      "rich-textarea div[contenteditable='true']",
      "rich-textarea",
      'div[contenteditable="true"]',
      'textarea[aria-label*="prompt"]',
      "rich-textarea textarea"
    ]

    for (const selector of selectors) {
      try {
        const el = (await waitForElement(selector, 20000)) as HTMLElement
        setInputValue(el, prompt)
        el.focus()
        await delay(300)
        if ((el.textContent ?? "").length > 20) return
      } catch {
        continue
      }
    }

    throw new AppError(
      "Could not find Gemini input field. Click the message box, then try History → Continue in Gemini.",
      ErrorCodes.INJECTION_FAILED
    )
  },

  async startNewChat(): Promise<void> {
    const selectors = [
      'button[aria-label*="New chat"]',
      'a[aria-label*="New chat"]',
      ".new-chat-button",
      'button[data-test-id="new-chat-button"]'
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
