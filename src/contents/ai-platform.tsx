import cssText from "data-text:../style.css"
import type { PlasmoCSConfig, PlasmoGetStyle } from "plasmo"
import { useEffect } from "react"

import { ToastContainer } from "~/components/ToastContainer"
import {
  FloatingSidebar,
  tryInjectPending
} from "~/components/sidebar/FloatingSidebar"
import { extractFromActivePage } from "~/core/extractor"
import { initProviders, detectActiveProvider } from "~/providers"
import { getSettings } from "~/core/storage/db"
import { getFriendlyErrorMessage } from "~/core/storage/errors"
import { useSidebarStore } from "~/hooks/useSidebarStore"
import { textIndicatesLimit } from "~/utils/limit-patterns"
import { sendToBackground } from "~/utils/messaging"
import type { Conversation } from "~/types"

initProviders()

export const config: PlasmoCSConfig = {
  matches: [
    "https://chatgpt.com/*",
    "https://chat.openai.com/*",
    "https://gemini.google.com/*",
    "https://claude.ai/*"
  ],
  run_at: "document_idle"
}

export const getStyle: PlasmoGetStyle = () => {
  const style = document.createElement("style")
  style.textContent = cssText
  return style
}

/** Content-script host: observers, messaging, and overlay UI */
function PlatformHost() {
  const setLimitBannerVisible = useSidebarStore((s) => s.setLimitBannerVisible)

  useEffect(() => {
    document.documentElement.classList.add("dark")

    if (
      window.location.hostname === "chatgpt.com" ||
      window.location.hostname === "chat.openai.com"
    ) {
      void sendToBackground({ type: "INSTALL_CHATGPT_PAGE_HOOK" })
    }

    // Retry injection until pasted (background also retries; this is a backup)
    let attempts = 0
    const maxAttempts = 40
    const injectionTimer = window.setInterval(() => {
      attempts += 1
      void tryInjectPending().then((result) => {
        if (result.injected || attempts >= maxAttempts) {
          window.clearInterval(injectionTimer)
        }
      })
    }, 1500)

    return () => window.clearInterval(injectionTimer)
  }, [])

  useEffect(() => {
    const listener = (
      message: { type: string },
      _sender: chrome.runtime.MessageSender,
      sendResponse: (response: unknown) => void
    ) => {
      void (async () => {
        try {
          if (message.type === "EXTRACT_NOW") {
            const conversation = await extractFromActivePage()
            sendResponse({ success: true, conversation })
            return
          }
          if (message.type === "INJECT_PENDING") {
            const result = await tryInjectPending()
            sendResponse(result)
            return
          }
          sendResponse({ success: false, error: "Unknown message" })
        } catch (error) {
          sendResponse({ success: false, error: getFriendlyErrorMessage(error) })
        }
      })()
      return true
    }

    chrome.runtime.onMessage.addListener(listener)
    return () => chrome.runtime.onMessage.removeListener(listener)
  }, [])

  // Auto-save on DOM changes (new messages / assistant replies)
  useEffect(() => {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null
    let lastMessageCount = 0

    const maybeAutoSave = async () => {
      const settings = await getSettings()
      if (!settings.autoSave) return
      const provider = detectActiveProvider()
      if (!provider) return

      try {
        const conversation = await provider.extractConversation()
        if (conversation.messages.length === lastMessageCount) return
        lastMessageCount = conversation.messages.length
        await sendToBackground<Conversation, unknown>({
          type: "AUTO_SAVE",
          payload: conversation
        })
      } catch {
        // Silent — page may be mid-render
      }
    }

    const observer = new MutationObserver(() => {
      if (debounceTimer) clearTimeout(debounceTimer)
      debounceTimer = setTimeout(() => void maybeAutoSave(), 1200)
    })

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    })

    const onUnload = () => {
      void maybeAutoSave()
    }
    window.addEventListener("beforeunload", onUnload)
    window.addEventListener("pagehide", onUnload)

    return () => {
      observer.disconnect()
      if (debounceTimer) clearTimeout(debounceTimer)
      window.removeEventListener("beforeunload", onUnload)
      window.removeEventListener("pagehide", onUnload)
    }
  }, [])

  // Limit detection via page mutations
  useEffect(() => {
    let shown = false

    const checkLimit = async () => {
      const settings = await getSettings()
      if (!settings.limitDetection || shown) return
      const provider = detectActiveProvider()
      if (!provider) return
      const limited = await provider.detectLimitReached()
      if (limited) {
        shown = true
        setLimitBannerVisible(true)
      }
    }

    const observer = new MutationObserver(() => {
      const text = document.body.innerText
      if (textIndicatesLimit(text)) {
        shown = true
        setLimitBannerVisible(true)
      }
    })

    observer.observe(document.body, { childList: true, subtree: true })
    void checkLimit()

    return () => observer.disconnect()
  }, [setLimitBannerVisible])

  return (
    <>
      <FloatingSidebar />
      <ToastContainer />
    </>
  )
}

export default PlatformHost
