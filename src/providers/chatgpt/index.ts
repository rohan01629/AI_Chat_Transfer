import { getSettings } from "~/core/storage/db"
import { AppError, ErrorCodes } from "~/core/storage/errors"
import type { AIProvider, Conversation, Message } from "~/types"
import type { ExtractChatGptDomPayload } from "~/types/messages"
import { generateId } from "~/utils/id"
import { delay, safeClick, setInputValue, waitForElement } from "~/utils/dom"
import { formatConversationForInjection } from "~/utils/conversation-format"
import { textIndicatesLimit } from "~/utils/limit-patterns"
import {
  captureChatScrollSnapshot,
  countChatGptRoleNodes,
  mergeDomMessageLists,
  parseChatGptMessagesFromDocument,
  restoreChatGptScrollAfterExtract
} from "~/providers/chatgpt/dom-extract"
import {
  countRoles,
  fetchMessagesFromChatGptApi,
  getConversationIdFromUrl,
  looksIncomplete,
  pickExtractionResult,
  resolveConversationId
} from "~/providers/chatgpt/api-extract"
import {
  buildExtractDiagnostics,
  logExtractDiagnostics
} from "~/providers/chatgpt/extract-diagnostics"
import { sendToBackground } from "~/utils/messaging"

const PLATFORM_ID = "chatgpt"

function extractTitle(): string {
  const titleEl =
    document.querySelector("nav [aria-label*='Chat']") ??
    document.querySelector("title")
  const raw = titleEl?.textContent?.trim() ?? document.title
  return raw.replace(/\s*-\s*ChatGPT.*$/i, "").trim() || "ChatGPT Conversation"
}

async function ensurePageHook(): Promise<void> {
  await sendToBackground({ type: "INSTALL_CHATGPT_PAGE_HOOK" })
}

function domToMessages(
  items: Array<{ id: string; role: "user" | "assistant"; content: string }>
): Message[] {
  return items.map((m) => ({
    id: m.id || generateId("msg"),
    role: m.role,
    content: m.content
  }))
}

function readVisibleDomMessages(): Message[] {
  return domToMessages(parseChatGptMessagesFromDocument(document))
}

async function readDomViaBackground(
  scroll: boolean
): Promise<Message[]> {
  const res = await sendToBackground<
    ExtractChatGptDomPayload,
    Array<{ id: string; role: "user" | "assistant"; content: string }>
  >({
    type: "EXTRACT_CHATGPT_DOM",
    payload: { scroll }
  })

  if (!res.success || !Array.isArray(res.data)) return []
  return domToMessages(res.data)
}

async function waitForChatMessages(maxMs = 20000): Promise<void> {
  const start = Date.now()
  while (Date.now() - start < maxMs) {
    if (countChatGptRoleNodes(document) > 0) return
    await delay(400)
  }
}

function shouldScrollDomFallback(
  apiMessages: Message[],
  domVisible: Message[],
  scrollSetting: boolean
): boolean {
  if (apiMessages.length === 0) return scrollSetting
  if (looksIncomplete(apiMessages)) return true
  if (domVisible.length > apiMessages.length + 2) return true
  return false
}

async function extractAllMessages(): Promise<{
  messages: Message[]
  title?: string
  source: string
}> {
  const scrollSnapshot = captureChatScrollSnapshot(document)

  await ensurePageHook()
  await delay(300)
  await waitForChatMessages()

  try {
    const settings = await getSettings()

    let conversationId = await resolveConversationId()
    if (!conversationId) {
      await delay(1000)
      conversationId = await resolveConversationId()
    }

    let apiMessages: Message[] = []
    let apiTitle: string | undefined

    if (conversationId) {
      const apiResult = await fetchMessagesFromChatGptApi(conversationId)
      apiMessages = apiResult?.messages ?? []
      apiTitle = apiResult?.title
      if (apiResult?.error && apiMessages.length === 0) {
        console.debug("[AI Switcher] ChatGPT API:", apiResult.error)
      }
    }

    const domVisible = readVisibleDomMessages()
    let domMessages = domVisible

    const needsDomScroll = shouldScrollDomFallback(
      apiMessages,
      domVisible,
      settings.scrollToLoadBeforeExtract
    )

    if (needsDomScroll) {
      console.info(
        "[AI Switcher] DOM scroll fallback (API incomplete or unavailable)."
      )
      const fromScroll = await readDomViaBackground(true)
      domMessages = domToMessages(
        mergeDomMessageLists(
          domVisible.map((m) => ({ id: m.id, role: m.role, content: m.content })),
          fromScroll.map((m) => ({ id: m.id, role: m.role, content: m.content }))
        )
      )
    } else {
      const fromMain = await readDomViaBackground(false)
      if (fromMain.length > domVisible.length) {
        domMessages = domToMessages(
          mergeDomMessageLists(
            domVisible.map((m) => ({ id: m.id, role: m.role, content: m.content })),
            fromMain.map((m) => ({ id: m.id, role: m.role, content: m.content }))
          )
        )
      }
    }

    if (domMessages.length === 0) {
      domMessages = domVisible
    }

    const { messages, source } = pickExtractionResult(domMessages, apiMessages)

    if (messages.length > 0) {
      logExtractDiagnostics(
        buildExtractDiagnostics(messages, domMessages.length, apiMessages.length, source)
      )
      return {
        messages,
        title: apiTitle ?? extractTitle(),
        source
      }
    }

    const urlId = getConversationIdFromUrl()
    if (!urlId && !conversationId) {
      throw new AppError(
        "Open a saved ChatGPT chat first (address bar should show chatgpt.com/c/... with a long id). New unsaved chats cannot be extracted yet.",
        ErrorCodes.EXTRACTION_FAILED
      )
    }

    const roleCount = countChatGptRoleNodes(document)
    throw new AppError(
      roleCount === 0
        ? "No chat messages detected. Use npm run build, load build/chrome-mv3-prod, hard-refresh ChatGPT (Ctrl+Shift+R), then try Extract."
        : `Only ${domMessages.length} messages could be read. Enable scroll fallback in Settings or open a saved /c/... chat while logged in.`,
      ErrorCodes.EXTRACTION_FAILED
    )
  } finally {
    restoreChatGptScrollAfterExtract(document, scrollSnapshot)
  }
}

export const chatGptProvider: AIProvider = {
  name: "ChatGPT",
  platformId: PLATFORM_ID,
  homepageUrl: "https://chatgpt.com/",

  detect(): boolean {
    const host = window.location.hostname
    return host === "chatgpt.com" || host === "chat.openai.com"
  },

  async extractConversation(): Promise<Conversation> {
    const { messages, title, source } = await extractAllMessages()
    const { users, assistants } = countRoles(messages)

    console.info(
      `[AI Switcher] ChatGPT extract: ${users} user, ${assistants} assistant (${source}, ${messages.length} total)`
    )

    if (looksIncomplete(messages)) {
      console.debug(
        `[AI Switcher] Conversation may be incomplete (${assistants} assistant vs ${users} user).`
      )
    }

    return {
      id: generateId("conv"),
      title: title?.trim() || extractTitle(),
      platform: PLATFORM_ID,
      messages,
      extractedAt: new Date().toISOString()
    }
  },

  async injectConversation(conversation: Conversation): Promise<void> {
    const prompt = formatConversationForInjection(conversation)

    const selectors = [
      "#prompt-textarea",
      'textarea[placeholder*="Message"]',
      'div[contenteditable="true"]#prompt-textarea',
      'div[contenteditable="true"][data-placeholder]'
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
      "Could not find ChatGPT input field.",
      ErrorCodes.INJECTION_FAILED
    )
  },

  async startNewChat(): Promise<void> {
    const selectors = [
      'a[href="/"]',
      '[data-testid="create-new-chat-button"]',
      'nav a:has(span):first-child'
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
