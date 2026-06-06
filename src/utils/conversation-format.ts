import type { Conversation, ExportFormat } from "~/types"

/** Format messages for continuation prompt injection */
export function formatConversationForInjection(conversation: Conversation): string {
  const lines = conversation.messages.map((m) => {
    const role = m.role === "user" ? "User" : "Assistant"
    return `${role}: ${m.content}`
  })

  return `This conversation is being continued from another AI platform.

Read the entire conversation below.

Continue naturally from the latest message.

===== CONVERSATION =====

${lines.join("\n\n")}

===== END =====

Continue from the latest point.`
}

export function conversationToTxt(conversation: Conversation): string {
  const header = `${conversation.title}\nPlatform: ${conversation.platform}\nExtracted: ${conversation.extractedAt}\n\n`
  const body = conversation.messages
    .map((m) => `[${m.role.toUpperCase()}]${m.timestamp ? ` (${m.timestamp})` : ""}\n${m.content}`)
    .join("\n\n---\n\n")
  return header + body
}

export function conversationToMarkdown(conversation: Conversation): string {
  const header = `# ${conversation.title}\n\n- **Platform:** ${conversation.platform}\n- **Extracted:** ${conversation.extractedAt}\n\n`
  const body = conversation.messages
    .map((m) => {
      const label = m.role === "user" ? "You" : "Assistant"
      return `### ${label}${m.timestamp ? ` _(${m.timestamp})_` : ""}\n\n${m.content}`
    })
    .join("\n\n")
  return header + body
}

export function conversationToJson(conversation: Conversation): string {
  return JSON.stringify(conversation, null, 2)
}

export function exportConversation(
  conversation: Conversation,
  format: ExportFormat
): { content: string; mimeType: string; extension: string } {
  switch (format) {
    case "txt":
      return {
        content: conversationToTxt(conversation),
        mimeType: "text/plain",
        extension: "txt"
      }
    case "markdown":
      return {
        content: conversationToMarkdown(conversation),
        mimeType: "text/markdown",
        extension: "md"
      }
    case "json":
      return {
        content: conversationToJson(conversation),
        mimeType: "application/json",
        extension: "json"
      }
  }
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
