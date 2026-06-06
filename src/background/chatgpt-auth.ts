const CHATGPT_ORIGINS = ["https://chatgpt.com", "https://chat.openai.com"] as const

async function cookieHeaderFor(origin: string): Promise<string> {
  const cookies = await chrome.cookies.getAll({ url: origin })
  return cookies.map((c) => `${c.name}=${c.value}`).join("; ")
}

/** Session token using extension cookies (works when page-context fetch does not). */
export async function getChatGptAccessTokenFromCookies(): Promise<string | null> {
  for (const origin of CHATGPT_ORIGINS) {
    try {
      const cookie = await cookieHeaderFor(origin)
      if (!cookie) continue

      const res = await fetch(`${origin}/api/auth/session`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Cookie: cookie
        }
      })

      if (!res.ok) continue

      const data = (await res.json()) as {
        accessToken?: string
        user?: { id?: string }
      }
      if (typeof data.accessToken === "string" && data.accessToken.length > 0) {
        return data.accessToken
      }
    } catch {
      /* try next origin */
    }
  }

  return null
}

async function getSessionMeta(
  origin: string,
  cookie: string
): Promise<{ accessToken: string; accountId?: string } | null> {
  const res = await fetch(`${origin}/api/auth/session`, {
    method: "GET",
    headers: { Accept: "application/json", Cookie: cookie }
  })
  if (!res.ok) return null
  const data = (await res.json()) as {
    accessToken?: string
    user?: { id?: string }
  }
  if (!data.accessToken) return null
  return { accessToken: data.accessToken, accountId: data.user?.id }
}

export async function fetchChatGptConversationInBackground(
  conversationId: string
): Promise<unknown | null> {
  for (const origin of CHATGPT_ORIGINS) {
    try {
      const cookie = await cookieHeaderFor(origin)
      if (!cookie) continue

      const session = await getSessionMeta(origin, cookie)
      if (!session) continue

      const headers: Record<string, string> = {
        Accept: "*/*",
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.accessToken}`,
        Cookie: cookie
      }
      if (session.accountId) {
        headers["ChatGPT-Account-Id"] = session.accountId
      }

      const res = await fetch(
        `${origin}/backend-api/conversation/${encodeURIComponent(conversationId)}`,
        { method: "GET", headers }
      )

      if (res.ok) return await res.json()
    } catch {
      /* try next origin */
    }
  }

  return null
}
