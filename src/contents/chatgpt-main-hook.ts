import type { PlasmoCSConfig } from "plasmo"

import type { PageSwitcherBridge } from "~/background/chatgpt-page-scripts"
import {
  parseChatGptMessagesFromDocument,
  restoreChatGptScrollAfterExtract,
  scrollChatGptThread,
  scrollChatGptThreadStep,
  scrollChatGptThreadToBottom,
  scrollChatGptThreadToTop
} from "~/providers/chatgpt/dom-extract"

export const config: PlasmoCSConfig = {
  matches: ["https://chatgpt.com/*", "https://chat.openai.com/*"],
  world: "MAIN",
  run_at: "document_start"
}

const CONV_ID_RE = /\/conversation\/([0-9a-f-]{36})/i

type ConvCache = {
  conversationId: string | null
  data: unknown
  at: number
} | null

type PageWin = Window & {
  __AI_SWITCHER_HOOKED__?: boolean
  __AI_SWITCHER_CONV_CACHE__?: ConvCache
  fetch: typeof fetch
  XMLHttpRequest: typeof XMLHttpRequest
}

function cacheConversationResponse(win: PageWin, url: string, data: unknown): void {
  const idMatch = url.match(CONV_ID_RE)
  win.__AI_SWITCHER_CONV_CACHE__ = {
    conversationId: idMatch?.[1] ?? null,
    data,
    at: Date.now()
  }
}

async function getAccessToken(): Promise<string | null> {
  const origin = window.location.origin
  try {
    const res = await fetch(`${origin}/api/auth/session`, {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json" }
    })
    if (!res.ok) return null
    const data = (await res.json()) as { accessToken?: string }
    return typeof data.accessToken === "string" ? data.accessToken : null
  } catch {
    return null
  }
}

function installFetchHook(): void {
  const win = window as PageWin
  if (win.__AI_SWITCHER_HOOKED__) return

  win.__AI_SWITCHER_HOOKED__ = true
  win.__AI_SWITCHER_CONV_CACHE__ = null

  const originalFetch = win.fetch.bind(win)

  win.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const response = await originalFetch(input, init)

    try {
      const url =
        typeof input === "string"
          ? input
          : input instanceof Request
            ? input.url
            : String(input)

      if (
        url.includes("/backend-api/conversation/") &&
        !url.includes("/conversations") &&
        response.ok
      ) {
        const clone = response.clone()
        const data = await clone.json()
        cacheConversationResponse(win, url, data)
      }
    } catch {
      /* ignore */
    }

    return response
  }

  const XHR = win.XMLHttpRequest
  const open = XHR.prototype.open
  const send = XHR.prototype.send

  XHR.prototype.open = function (
    method: string,
    url: string | URL,
    ...rest: unknown[]
  ) {
    ;(this as XMLHttpRequest & { __aiSwitcherUrl?: string }).__aiSwitcherUrl =
      String(url)
    return open.apply(this, [method, url, ...rest] as Parameters<typeof open>)
  }

  XHR.prototype.send = function (...args: unknown[]) {
    this.addEventListener("load", function () {
      try {
        const url = (this as XMLHttpRequest & { __aiSwitcherUrl?: string })
          .__aiSwitcherUrl
        if (
          !url ||
          !url.includes("/backend-api/conversation/") ||
          url.includes("/conversations") ||
          this.status < 200 ||
          this.status >= 300
        ) {
          return
        }
        const data = JSON.parse(this.responseText)
        cacheConversationResponse(win, url, data)
      } catch {
        /* ignore */
      }
    })
    return send.apply(this, args as Parameters<typeof send>)
  }
}

async function fetchConversation(convId: string): Promise<unknown> {
  const win = window as PageWin
  const cache = win.__AI_SWITCHER_CONV_CACHE__
  if (cache?.data && cache.conversationId === convId) {
    return cache.data
  }

  const token = await getAccessToken()
  if (!token) return null

  const origin = window.location.origin
  const hosts =
    origin.includes("chatgpt") || origin.includes("openai")
      ? [origin]
      : ["https://chatgpt.com", "https://chat.openai.com"]

  for (const host of hosts) {
    try {
      const url = `${host}/backend-api/conversation/${encodeURIComponent(convId)}`
      const res = await fetch(url, {
        method: "GET",
        credentials: "include",
        headers: {
          Accept: "*/*",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        }
      })
      if (res.ok) {
        const data = await res.json()
        cacheConversationResponse(win, url, data)
        return data
      }
    } catch {
      /* try next */
    }
  }

  return null
}

installFetchHook()

const bridge: PageSwitcherBridge = {
  extractDom: () => parseChatGptMessagesFromDocument(document),
  scrollThread: () => scrollChatGptThread(document),
  scrollStep: () => scrollChatGptThreadStep(document),
  scrollToTop: () => scrollChatGptThreadToTop(document),
  scrollToBottom: () => scrollChatGptThreadToBottom(document),
  restoreScroll: () => restoreChatGptScrollAfterExtract(document),
  getCache: () => (window as PageWin).__AI_SWITCHER_CONV_CACHE__ ?? null,
  fetchConversation
}

window.__AI_SWITCHER_BRIDGE__ = bridge
