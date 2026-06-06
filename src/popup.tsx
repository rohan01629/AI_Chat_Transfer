import "./style.css"

import { useEffect, useState } from "react"

import { LoadingSpinner } from "~/components/LoadingSpinner"
import { detectActiveProvider, initProviders } from "~/providers"
import { sendToBackground } from "~/utils/messaging"
import type { PlatformId } from "~/types"

initProviders()

function IndexPopup() {
  const [activeTab, setActiveTab] = useState<chrome.tabs.Tab | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    void chrome.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
      setActiveTab(tabs[0] ?? null)
      setLoading(false)
    })
  }, [])

  const isAiTab =
    activeTab?.url?.includes("chatgpt.com") ||
    activeTab?.url?.includes("chat.openai.com") ||
    activeTab?.url?.includes("gemini.google.com") ||
    activeTab?.url?.includes("claude.ai")

  const continueOn = async (platform: PlatformId) => {
    const res = await sendToBackground<{ targetPlatform: string }, unknown>({
      type: "CONTINUE_ON_PLATFORM",
      payload: { targetPlatform: platform }
    })
    if (!res.success) alert(res.error ?? "Failed to switch.")
    window.close()
  }

  if (loading) {
    return (
      <div className="flex w-80 items-center justify-center bg-surface p-8 dark">
        <LoadingSpinner label="Loading…" />
      </div>
    )
  }

  return (
    <div className="dark w-80 bg-surface p-4 text-gray-100">
      <header className="mb-4 border-b border-surface-border pb-3">
        <h1 className="text-lg font-semibold text-white">AI Conversation Switcher</h1>
        <p className="mt-1 text-xs text-gray-500">Local-only · No cloud</p>
      </header>

      {isAiTab ? (
        <p className="mb-3 text-sm text-gray-400">
          Use the floating sidebar on the page for quick actions.
        </p>
      ) : (
        <p className="mb-3 text-sm text-amber-200/90">
          Open ChatGPT, Gemini, or Claude to extract and switch conversations.
        </p>
      )}

      <div className="space-y-2">
        <button
          type="button"
          className="btn-primary w-full"
          onClick={() =>
            void chrome.tabs.create({
              url: chrome.runtime.getURL("options.html"),
              active: true
            })
          }>
          History & Settings
        </button>
        <p className="text-center text-xs text-gray-600">Continue in</p>
        {(["chatgpt", "gemini", "claude"] as PlatformId[]).map((p) => (
          <button
            key={p}
            type="button"
            className="btn-secondary w-full capitalize"
            onClick={() => void continueOn(p)}>
            {p}
          </button>
        ))}
      </div>

      {isAiTab && (
        <p className="mt-3 text-xs text-gray-600">
          Active: {detectActiveProvider()?.name ?? "Detecting…"}
        </p>
      )}
    </div>
  )
}

export default IndexPopup
