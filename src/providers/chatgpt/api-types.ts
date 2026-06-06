export interface ChatGptApiMessageContent {
  content_type?: string
  parts?: unknown[]
  text?: string
  language?: string
}

export interface ChatGptApiNode {
  id?: string
  message?: {
    id?: string
    author?: { role?: string }
    role?: string
    create_time?: number
    update_time?: number | null
    content?: ChatGptApiMessageContent | string | null
    metadata?: Record<string, unknown>
  } | null
  parent?: string | null
  children?: string[]
}

export interface ChatGptApiConversation {
  title?: string
  current_node?: string
  mapping?: Record<string, ChatGptApiNode>
}
