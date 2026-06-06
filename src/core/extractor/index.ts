import { AppError, ErrorCodes } from "~/core/storage/errors"
import { detectActiveProvider, getProvider } from "~/providers"
import type { Conversation } from "~/types"

/** Extract conversation from the active page provider */
export async function extractFromActivePage(): Promise<Conversation> {
  const provider = detectActiveProvider()
  if (!provider) {
    throw new AppError(
      "No supported AI platform detected on this page.",
      ErrorCodes.NO_ACTIVE_PROVIDER
    )
  }
  return provider.extractConversation()
}

/** Extract using a specific platform id (when provider is known) */
export async function extractFromProvider(platformId: string): Promise<Conversation> {
  const provider = getProvider(platformId)
  if (!provider?.detect()) {
    throw new AppError(
      `Provider ${platformId} is not active on this page.`,
      ErrorCodes.PROVIDER_UNAVAILABLE
    )
  }
  return provider.extractConversation()
}
