import type { PlatformId } from "~/types"

export const PLATFORM_URLS: Record<PlatformId, string> = {
  chatgpt: "https://chatgpt.com/",
  gemini: "https://gemini.google.com/app",
  claude: "https://claude.ai/new"
}

export function getPlatformHomepage(platformId: string): string {
  return PLATFORM_URLS[platformId as PlatformId] ?? PLATFORM_URLS.chatgpt
}
