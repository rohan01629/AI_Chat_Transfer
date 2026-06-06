import type { AIProvider } from "~/types"

const providers = new Map<string, AIProvider>()

/** Register a provider adapter — call once per platform at module load */
export function registerProvider(provider: AIProvider): void {
  if (providers.has(provider.platformId)) return
  providers.set(provider.platformId, provider)
}

export function getProvider(platformId: string): AIProvider | undefined {
  return providers.get(platformId)
}

export function getAllProviders(): AIProvider[] {
  return Array.from(providers.values())
}

/** Detect which provider matches the current page URL and DOM */
export function detectActiveProvider(): AIProvider | null {
  for (const provider of providers.values()) {
    if (provider.detect()) return provider
  }
  return null
}
