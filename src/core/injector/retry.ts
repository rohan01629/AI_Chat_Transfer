import { delay } from "~/utils/dom"

export interface InjectAttemptResult {
  success: boolean
  injected?: boolean
  error?: string
}

/** Retry tab messaging until content script injects or attempts exhausted */
export async function retryInjectOnTab(
  tabId: number,
  maxAttempts = 25,
  intervalMs = 1500
): Promise<InjectAttemptResult> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = (await chrome.tabs.sendMessage(tabId, {
        type: "INJECT_PENDING"
      })) as InjectAttemptResult | undefined

      if (result?.injected) {
        return { success: true, injected: true }
      }

      if (result?.success === false && result.error?.includes("Could not find")) {
        // DOM ready but input missing — keep retrying
      }
    } catch {
      // Content script not ready yet
    }

    await delay(intervalMs)
  }

  return {
    success: false,
    injected: false,
    error: "Timed out waiting to paste conversation. Try clicking in the chat box on the new tab."
  }
}
