/**
 * Self-contained functions for chrome.scripting.executeScript (MAIN world).
 * Must not import other modules — Chrome serializes only the function body.
 * Full implementations live on window.__AI_SWITCHER_* (set by chatgpt-main-hook.ts).
 */

export type PageSwitcherBridge = {
  extractDom: () => Array<{ id: string; role: "user" | "assistant"; content: string }>
  scrollThread: () => void
  scrollStep: () => boolean
  scrollToTop: () => void
  scrollToBottom: () => void
  restoreScroll: () => void
  getCache: () => {
    conversationId: string | null
    data: unknown
    at: number
  } | null
  fetchConversation: (convId: string) => Promise<unknown>
}

declare global {
  interface Window {
    __AI_SWITCHER_BRIDGE__?: PageSwitcherBridge
  }
}

/** Tiny stubs — safe to serialize; delegate to MAIN hook bridge. */
export function extractMessagesFromDomMain(): Array<{
  id: string
  role: "user" | "assistant"
  content: string
}> {
  return window.__AI_SWITCHER_BRIDGE__?.extractDom() ?? []
}

export function scrollChatGptThreadMain(): void {
  window.__AI_SWITCHER_BRIDGE__?.scrollThread()
}

export function scrollChatGptThreadStepMain(): boolean {
  return window.__AI_SWITCHER_BRIDGE__?.scrollStep() ?? false
}

export function scrollChatGptThreadToTopMain(): void {
  window.__AI_SWITCHER_BRIDGE__?.scrollToTop()
}

export function scrollChatGptThreadToBottomMain(): void {
  window.__AI_SWITCHER_BRIDGE__?.scrollToBottom()
}

export function restoreChatGptScrollMain(): void {
  window.__AI_SWITCHER_BRIDGE__?.restoreScroll()
}

export function getChatGptPageCacheMain(): {
  conversationId: string | null
  data: unknown
  at: number
} | null {
  return window.__AI_SWITCHER_BRIDGE__?.getCache() ?? null
}

export async function fetchChatGptConversationMain(
  convId: string
): Promise<unknown> {
  const bridge = window.__AI_SWITCHER_BRIDGE__
  if (!bridge) return null
  return bridge.fetchConversation(convId)
}

export function installChatGptPageHookMain(): boolean {
  return window.__AI_SWITCHER_BRIDGE__ != null
}

export function getConversationIdFromPerformanceMain(): string | null {
  const CONV_ID_RE =
    /(?:\/backend-api\/conversation\/|\/c\/)([0-9a-f-]{36})/i
  const entries = performance.getEntriesByType(
    "resource"
  ) as PerformanceResourceTiming[]
  for (let i = entries.length - 1; i >= 0; i--) {
    const match = entries[i]?.name.match(CONV_ID_RE)
    if (match?.[1]) return match[1]
  }
  return null
}
