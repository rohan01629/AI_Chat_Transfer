import { sendToBackground } from "~/utils/messaging"

/** Open the extension options/history page (works from content scripts) */
export async function openExtensionOptions(): Promise<void> {
  const res = await sendToBackground({ type: "OPEN_OPTIONS" })
  if (!res.success) {
    // Fallback if background unavailable
    await chrome.tabs.create({
      url: chrome.runtime.getURL("options.html"),
      active: true
    })
  }
}
