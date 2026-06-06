/**
 * Scripts injected into ChatGPT page MAIN world.
 * Keep as plain functions for chrome.scripting.executeScript.
 */

export type PageHookCache = {
  conversationId: string | null
  data: unknown
  at: number
} | null

/** Install fetch interceptor — caches /backend-api/conversation/{id} responses */
export function installChatGptPageHook(): boolean {
  const win = window as Window & {
    __AI_SWITCHER_HOOKED__?: boolean
    __AI_SWITCHER_CONV_CACHE__?: PageHookCache
    fetch: typeof fetch
  }

  if (win.__AI_SWITCHER_HOOKED__) return true

  win.__AI_SWITCHER_HOOKED__ = true
  win.__AI_SWITCHER_CONV_CACHE__ = null

  const originalFetch = win.fetch.bind(win)

  win.fetch = async (
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> => {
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
        const idMatch = url.match(/\/conversation\/([a-f0-9-]{36})/i)
        win.__AI_SWITCHER_CONV_CACHE__ = {
          conversationId: idMatch?.[1] ?? null,
          data,
          at: Date.now()
        }
      }
    } catch {
      // ignore cache errors
    }

    return response
  }

  return true
}

export function getChatGptPageCache(): PageHookCache {
  const win = window as Window & { __AI_SWITCHER_CONV_CACHE__?: PageHookCache }
  return win.__AI_SWITCHER_CONV_CACHE__ ?? null
}
