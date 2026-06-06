import { useEffect, useState } from "react"

import { LimitBanner } from "~/components/sidebar/LimitBanner"
import { LoadingSpinner } from "~/components/LoadingSpinner"
import { detectActiveProvider } from "~/providers"
import { initProviders } from "~/providers"
import { extractFromActivePage } from "~/core/extractor"
import { looksIncomplete } from "~/providers/chatgpt/api-extract"
import { injectOnActivePage } from "~/core/injector"
import { getPendingInjection, clearPendingInjection } from "~/core/router"
import { getFriendlyErrorMessage } from "~/core/storage/errors"
import { useSettingsStore } from "~/hooks/useSettingsStore"
import { useSidebarDrag } from "~/hooks/useSidebarDrag"
import { useSidebarStore } from "~/hooks/useSidebarStore"
import { useToastStore } from "~/hooks/useToast"
import type { Conversation, PlatformId } from "~/types"
import { exportConversation } from "~/utils/conversation-format"
import { openExtensionOptions } from "~/utils/open-page"
import { sendToBackground } from "~/utils/messaging"

initProviders()

const PLATFORMS: { id: PlatformId; label: string }[] = [
  { id: "chatgpt", label: "ChatGPT" },
  { id: "gemini", label: "Gemini" },
  { id: "claude", label: "Claude" }
]

export function FloatingSidebar() {
  const {
    x,
    y,
    collapsed,
    limitBannerVisible,
    loaded,
    loadPosition,
    setPosition,
    toggleCollapsed,
    persist,
    setLimitBannerVisible
  } = useSidebarStore()
  const { settings, loadSettings } = useSettingsStore()
  const showToast = useToastStore((s) => s.show)
  const [busy, setBusy] = useState(false)
  const activeProvider = detectActiveProvider()

  const { panelRef, startDrag, isDragging } = useSidebarDrag({
    x,
    y,
    setPosition,
    onDragEnd: () => void persist()
  })

  useEffect(() => {
    void loadPosition()
    void loadSettings()
  }, [loadPosition, loadSettings])

  useEffect(() => {
    if (!loaded) return
    const t = setTimeout(() => void persist(), 300)
    return () => clearTimeout(t)
  }, [x, y, collapsed, loaded, persist])

  const handleExtract = async () => {
    setBusy(true)
    try {
      const conversation = await extractFromActivePage()
      const res = await sendToBackground<Conversation, unknown>({
        type: "AUTO_SAVE",
        payload: conversation
      })
      if (res.success) {
        const users = conversation.messages.filter((m) => m.role === "user").length
        const assistants = conversation.messages.filter((m) => m.role === "assistant").length
        const incomplete =
          conversation.platform === "chatgpt" && looksIncomplete(conversation.messages)
        showToast(
          incomplete
            ? `Saved ${conversation.messages.length} messages (${users} yours, ${assistants} AI replies). Some replies may be missing — scroll the full chat and extract again.`
            : `Saved ${conversation.messages.length} messages (${users} yours, ${assistants} AI replies).`,
          incomplete ? "error" : "success"
        )
      } else {
        showToast(res.error ?? "Save failed.", "error")
      }
    } catch (error) {
      showToast(getFriendlyErrorMessage(error), "error")
    } finally {
      setBusy(false)
    }
  }

  const handleContinue = async (targetPlatform: PlatformId) => {
    setBusy(true)
    try {
      const conversation = await extractFromActivePage()
      const res = await sendToBackground<
        { targetPlatform: string; conversation: Conversation },
        { tabId: number }
      >({
        type: "CONTINUE_ON_PLATFORM",
        payload: { targetPlatform, conversation }
      })
      if (res.success) {
        const users = conversation.messages.filter((m) => m.role === "user").length
        const assistants = conversation.messages.filter((m) => m.role === "assistant").length
        showToast(
          `Transferring ${users} questions + ${assistants} AI replies to ${targetPlatform}. Review before sending.`,
          assistants >= users - 1 || users < 3 ? "success" : "info"
        )
        setLimitBannerVisible(false)
      } else {
        showToast(res.error ?? "Could not switch platform.", "error")
      }
    } catch (error) {
      showToast(getFriendlyErrorMessage(error), "error")
    } finally {
      setBusy(false)
    }
  }

  const handleNewChat = async () => {
    const provider = detectActiveProvider()
    if (!provider) {
      showToast("No active AI platform.", "error")
      return
    }
    setBusy(true)
    try {
      await provider.startNewChat()
      showToast("New chat started.", "success")
    } catch (error) {
      showToast(getFriendlyErrorMessage(error), "error")
    } finally {
      setBusy(false)
    }
  }

  const handleExport = async () => {
    setBusy(true)
    try {
      const conversation = await extractFromActivePage()
      const format = settings.defaultExportFormat
      const exported = exportConversation(conversation, format)
      const safeTitle = conversation.title.replace(/[^\w.-]+/g, "_").slice(0, 60)
      const res = await sendToBackground({
        type: "DOWNLOAD_FILE",
        payload: {
          content: exported.content,
          filename: `${safeTitle}.${exported.extension}`,
          mimeType: exported.mimeType
        }
      })
      if (res.success) {
        showToast("Export started — check your Downloads.", "success")
      } else {
        showToast(res.error ?? "Export failed.", "error")
      }
    } catch (error) {
      showToast(getFriendlyErrorMessage(error), "error")
    } finally {
      setBusy(false)
    }
  }

  const openHistory = () => {
    void openExtensionOptions()
  }

  if (!settings.sidebarVisible) return null

  return (
    <div
      ref={panelRef}
      className={`ai-switcher-root fixed z-[2147483646] select-none touch-none ${
        isDragging ? "cursor-grabbing" : ""
      }`}
      style={{ left: x, top: y, width: collapsed ? 48 : 280 }}>
      {limitBannerVisible && settings.limitDetection && (
        <LimitBanner
          onContinue={(p) => void handleContinue(p)}
          onDismiss={() => setLimitBannerVisible(false)}
        />
      )}

      <div
        className={`overflow-hidden rounded-2xl border border-surface-border bg-surface/95 shadow-2xl backdrop-blur-md transition-shadow ${
          isDragging ? "ring-2 ring-accent/40 shadow-accent/20" : ""
        }`}>
        <div className="flex items-center border-b border-surface-border bg-surface-elevated">
          <button
            type="button"
            className="flex shrink-0 cursor-grab items-center justify-center px-2 py-2.5 text-gray-500 hover:text-gray-300 active:cursor-grabbing"
            aria-label="Drag to move sidebar"
            title="Drag to move"
            onPointerDown={startDrag}>
            <DragHandleIcon />
          </button>
          {!collapsed ? (
            <div
              className="min-w-0 flex-1 cursor-grab py-2 pr-1 active:cursor-grabbing"
              onPointerDown={startDrag}
              title="Drag to move">
              <p className="truncate text-sm font-semibold text-white">AI Switcher</p>
              <p className="truncate text-xs text-gray-500">
                {activeProvider?.name ?? "Unknown platform"}
              </p>
            </div>
          ) : (
            <div
              className="flex-1 cursor-grab py-2 active:cursor-grabbing"
              onPointerDown={startDrag}
              aria-hidden
            />
          )}
          <button
            type="button"
            className="btn-ghost shrink-0 px-2"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            {collapsed ? "›" : "‹"}
          </button>
        </div>

        {!collapsed && (
          <div className="space-y-1 p-2">
            {busy ? (
              <div className="flex justify-center py-4">
                <LoadingSpinner size="sm" />
              </div>
            ) : (
              <>
                <SidebarButton onClick={() => void handleExtract()}>
                  Extract Chat
                </SidebarButton>
                <SidebarButton onClick={() => void handleNewChat()}>
                  Start New Chat
                </SidebarButton>
                <div className="my-2 border-t border-surface-border" />
                {PLATFORMS.map((p) => (
                  <SidebarButton key={p.id} onClick={() => void handleContinue(p.id)}>
                    Continue in {p.label}
                  </SidebarButton>
                ))}
                <div className="my-2 border-t border-surface-border" />
                <SidebarButton onClick={openHistory}>Conversation History</SidebarButton>
                <SidebarButton onClick={() => void handleExport()}>Export</SidebarButton>
                <SidebarButton onClick={openHistory}>Settings</SidebarButton>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function DragHandleIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="currentColor"
      aria-hidden
      className="opacity-80">
      <circle cx="4" cy="3" r="1.25" />
      <circle cx="10" cy="3" r="1.25" />
      <circle cx="4" cy="7" r="1.25" />
      <circle cx="10" cy="7" r="1.25" />
      <circle cx="4" cy="11" r="1.25" />
      <circle cx="10" cy="11" r="1.25" />
    </svg>
  )
}

function SidebarButton({
  children,
  onClick
}: {
  children: React.ReactNode
  onClick: () => void
}) {
  return (
    <button type="button" className="btn-ghost w-full text-left" onClick={onClick}>
      {children}
    </button>
  )
}

/** Handle pending injection when arriving on a new platform tab */
export async function tryInjectPending(): Promise<{
  success: boolean
  injected?: boolean
  error?: string
}> {
  const pending = await getPendingInjection()
  if (!pending) {
    return { success: true, injected: false }
  }

  const provider = detectActiveProvider()
  if (!provider || provider.platformId !== pending.targetPlatform) {
    return { success: false, injected: false, error: "Waiting for target platform…" }
  }

  try {
    await injectOnActivePage(pending.conversation)
    await clearPendingInjection()
    return { success: true, injected: true }
  } catch (error) {
    return { success: false, injected: false, error: getFriendlyErrorMessage(error) }
  }
}
