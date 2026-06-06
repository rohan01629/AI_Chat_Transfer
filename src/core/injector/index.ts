import { AppError, ErrorCodes } from "~/core/storage/errors"
import { detectActiveProvider, getProvider } from "~/providers"
import type { Conversation } from "~/types"

/** Inject conversation into the active page's chat input — does NOT auto-send */
export async function injectOnActivePage(conversation: Conversation): Promise<void> {
  const provider = detectActiveProvider()
  if (!provider) {
    throw new AppError(
      "No supported AI platform detected for injection.",
      ErrorCodes.NO_ACTIVE_PROVIDER
    )
  }
  await provider.injectConversation(conversation)
}

export async function injectOnProvider(
  platformId: string,
  conversation: Conversation
): Promise<void> {
  const provider = getProvider(platformId)
  if (!provider) {
    throw new AppError(`Unknown platform: ${platformId}`, ErrorCodes.PROVIDER_UNAVAILABLE)
  }
  await provider.injectConversation(conversation)
}
