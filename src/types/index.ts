export type MessageRole = "user" | "assistant"

export interface Message {
  id: string
  role: MessageRole
  content: string
  timestamp?: string
}

export interface Conversation {
  id: string
  title: string
  platform: string
  messages: Message[]
  extractedAt: string
}

export interface AIProvider {
  name: string
  platformId: string
  homepageUrl: string

  detect(): boolean

  extractConversation(): Promise<Conversation>

  injectConversation(conversation: Conversation): Promise<void>

  startNewChat(): Promise<void>

  detectLimitReached(): Promise<boolean>
}

export type PlatformId = "chatgpt" | "gemini" | "claude"

export interface PlatformConfig {
  id: PlatformId
  name: string
  homepageUrl: string
  matchPatterns: string[]
}

export type ExportFormat = "txt" | "markdown" | "json"

export interface AppSettings {
  autoSave: boolean
  limitDetection: boolean
  sidebarVisible: boolean
  /** Scroll chat to load all messages before extract (ChatGPT lazy-load) */
  scrollToLoadBeforeExtract: boolean
  defaultExportFormat: ExportFormat
}

export const DEFAULT_SETTINGS: AppSettings = {
  autoSave: true,
  limitDetection: true,
  sidebarVisible: true,
  scrollToLoadBeforeExtract: true,
  defaultExportFormat: "markdown"
}

export interface SidebarPosition {
  x: number
  y: number
  collapsed: boolean
}

export const DEFAULT_SIDEBAR_POSITION: SidebarPosition = {
  x: 24,
  y: 120,
  collapsed: false
}
