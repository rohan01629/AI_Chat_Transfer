import type { BackgroundRequest, BackgroundResponse } from "~/types/messages"

/** Send a typed message to the background service worker */
export async function sendToBackground<TPayload, TResult>(
  request: BackgroundRequest<TPayload>
): Promise<BackgroundResponse<TResult>> {
  try {
    const response = await chrome.runtime.sendMessage(request)
    return (response ?? { success: false, error: "No response" }) as BackgroundResponse<TResult>
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error)
    const friendly =
      raw.includes("Extension context invalidated") ||
      raw.includes("context invalidated")
        ? "Extension was reloaded. Refresh this page and try Extract again."
        : raw
    return {
      success: false,
      error: friendly
    }
  }
}
