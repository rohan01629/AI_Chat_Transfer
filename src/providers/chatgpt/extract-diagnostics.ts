import type { Message } from "~/types"
import {
  countRoles,
  hasMegaMergedMessage,
  maxConsecutiveUsers
} from "~/providers/chatgpt/api-extract"

export type { ExtractDiagnostics }

export interface ExtractDiagnostics {
  domCount: number
  apiCount: number
  mergedCount: number
  source: string
  users: number
  assistants: number
  maxMessageChars: number
  megaMessage: boolean
  startsWithUser: boolean
  maxConsecutiveUsers: number
}

export function buildExtractDiagnostics(
  messages: Message[],
  domCount: number,
  apiCount: number,
  source: string
): ExtractDiagnostics {
  const { users, assistants } = countRoles(messages)
  const maxMessageChars = messages.length
    ? Math.max(...messages.map((m) => m.content.length))
    : 0

  return {
    domCount,
    apiCount,
    mergedCount: messages.length,
    source,
    users,
    assistants,
    maxMessageChars,
    megaMessage: hasMegaMergedMessage(messages),
    startsWithUser: messages[0]?.role === "user",
    maxConsecutiveUsers: maxConsecutiveUsers(messages)
  }
}

export function logExtractDiagnostics(diag: ExtractDiagnostics): void {
  console.info(
    `[AI Switcher] Extract diagnostics: source=${diag.source} merged=${diag.mergedCount} (dom=${diag.domCount} api=${diag.apiCount}) users=${diag.users} assistants=${diag.assistants} maxMsgChars=${diag.maxMessageChars} mega=${diag.megaMessage} startsUser=${diag.startsWithUser} maxUserStreak=${diag.maxConsecutiveUsers}`
  )
}
