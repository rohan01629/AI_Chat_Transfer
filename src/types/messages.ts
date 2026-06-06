export type BackgroundMessageType =
  | "EXTRACT_AND_SAVE"
  | "CONTINUE_ON_PLATFORM"
  | "START_NEW_CHAT"
  | "AUTO_SAVE"
  | "GET_SETTINGS"
  | "UPDATE_SETTINGS"
  | "GET_HISTORY"
  | "DELETE_CONVERSATION"
  | "EXPORT_CONVERSATION"
  | "INJECT_CONVERSATION"
  | "OPEN_OPTIONS"
  | "DOWNLOAD_FILE"
  | "FETCH_CHATGPT_CONVERSATION"
  | "INSTALL_CHATGPT_PAGE_HOOK"
  | "GET_CHATGPT_PAGE_CACHE"
  | "RESOLVE_CHATGPT_CONVERSATION_ID"
  | "EXTRACT_CHATGPT_DOM"
  | "SCROLL_CHATGPT_THREAD"
  | "PING"

export interface ExtractChatGptDomPayload {
  /** When false, only reads currently rendered turns (no programmatic scrolling). */
  scroll?: boolean
}

export interface BackgroundRequest<T = unknown> {
  type: BackgroundMessageType
  payload?: T
}

export interface BackgroundResponse<T = unknown> {
  success: boolean
  data?: T
  error?: string
}

export interface ContinueOnPlatformPayload {
  targetPlatform: string
  conversationId?: string
  conversation?: import("~/types").Conversation
}

export interface DownloadFilePayload {
  content: string
  filename: string
  mimeType: string
}

export interface InjectConversationPayload {
  conversation: import("~/types").Conversation
}
