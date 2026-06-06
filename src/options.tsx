import "./style.css"

import { useState } from "react"

import { HistoryList } from "~/components/history/HistoryList"
import { SettingsForm } from "~/components/settings/SettingsForm"
import { ToastContainer } from "~/components/ToastContainer"
import { useToastStore } from "~/hooks/useToast"
import type { Conversation } from "~/types"
import { sendToBackground } from "~/utils/messaging"

type Tab = "history" | "settings"

function OptionsPage() {
  const [tab, setTab] = useState<Tab>("history")
  const showToast = useToastStore((s) => s.show)

  const handleContinue = async (conversation: Conversation, platform: string) => {
    const res = await sendToBackground<
      { targetPlatform: string; conversationId: string },
      unknown
    >({
      type: "CONTINUE_ON_PLATFORM",
      payload: { targetPlatform: platform, conversationId: conversation.id }
    })
    if (res.success) {
      showToast(`Opening ${platform}. Review the prompt before sending.`, "success")
    } else {
      showToast(res.error ?? "Failed to continue conversation.", "error")
    }
  }

  return (
    <div className="dark min-h-screen bg-surface text-gray-100">
      <div className="mx-auto max-w-3xl px-6 py-10">
        <header className="mb-8">
          <h1 className="text-2xl font-bold text-white">AI Conversation Switcher</h1>
          <p className="mt-2 text-sm text-gray-500">
            History, export, and settings — stored locally in your browser.
          </p>
        </header>

        <nav className="mb-6 flex gap-2 border-b border-surface-border pb-2">
          <TabButton active={tab === "history"} onClick={() => setTab("history")}>
            Conversation History
          </TabButton>
          <TabButton active={tab === "settings"} onClick={() => setTab("settings")}>
            Settings
          </TabButton>
        </nav>

        {tab === "history" ? (
          <HistoryList onContinue={(c, p) => void handleContinue(c, p)} />
        ) : (
          <SettingsForm />
        )}
      </div>
      <ToastContainer />
    </div>
  )
}

function TabButton({
  active,
  onClick,
  children
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
        active
          ? "bg-accent text-white"
          : "text-gray-400 hover:bg-surface-elevated hover:text-white"
      }`}
      onClick={onClick}>
      {children}
    </button>
  )
}

export default OptionsPage
