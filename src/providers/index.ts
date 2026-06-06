import { registerProvider } from "~/providers/registry"
import { chatGptProvider } from "~/providers/chatgpt"
import { geminiProvider } from "~/providers/gemini"
import { claudeProvider } from "~/providers/claude"

/** Initialize all built-in providers — extend by adding adapters here */
export function initProviders(): void {
  registerProvider(chatGptProvider)
  registerProvider(geminiProvider)
  registerProvider(claudeProvider)
}

export { detectActiveProvider, getProvider, getAllProviders } from "~/providers/registry"
export { getPlatformHomepage, PLATFORM_URLS } from "~/providers/platform-urls"
