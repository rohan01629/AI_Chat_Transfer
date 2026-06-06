import { useEffect } from "react"

import { LoadingSpinner } from "~/components/LoadingSpinner"
import { useHistoryStore } from "~/hooks/useHistoryStore"
import { useToastStore } from "~/hooks/useToast"
import type { Conversation, ExportFormat } from "~/types"
import { sendToBackground } from "~/utils/messaging"

interface HistoryListProps {
  onContinue?: (conversation: Conversation, platform: string) => void
}

const PLATFORMS = [
  { id: "chatgpt", label: "ChatGPT" },
  { id: "gemini", label: "Gemini" },
  { id: "claude", label: "Claude" }
]

export function HistoryList({ onContinue }: HistoryListProps) {
  const {
    conversations,
    loading,
    searchQuery,
    platformFilter,
    loadHistory,
    setSearchQuery,
    setPlatformFilter,
    deleteItem
  } = useHistoryStore()
  const showToast = useToastStore((s) => s.show)

  useEffect(() => {
    void loadHistory()
  }, [loadHistory])

  const handleExport = async (conv: Conversation, format: ExportFormat) => {
    const res = await sendToBackground<
      { conversationId: string; format: ExportFormat },
      { content: string; mimeType: string; extension: string }
    >({
      type: "EXPORT_CONVERSATION",
      payload: { conversationId: conv.id, format }
    })
    if (res.success && res.data) {
      const safeTitle = conv.title.replace(/[^\w.-]+/g, "_").slice(0, 60)
      const dl = await sendToBackground({
        type: "DOWNLOAD_FILE",
        payload: {
          content: res.data.content,
          filename: `${safeTitle}.${res.data.extension}`,
          mimeType: res.data.mimeType
        }
      })
      if (dl.success) showToast("Export started — check Downloads.", "success")
      else showToast(dl.error ?? "Export failed.", "error")
    } else {
      showToast(res.error ?? "Export failed.", "error")
    }
  }

  if (loading && conversations.length === 0) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner label="Loading history…" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          className="input-field flex-1"
          placeholder="Search conversations…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <select
          className="input-field sm:w-44"
          value={platformFilter ?? ""}
          onChange={(e) => setPlatformFilter(e.target.value || null)}>
          <option value="">All platforms</option>
          {PLATFORMS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      {conversations.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-500">
          No saved conversations yet. Extract a chat from an AI platform to get started.
        </p>
      ) : (
        <ul className="space-y-3">
          {conversations.map((conv) => (
            <li key={conv.id} className="card animate-fade-in">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-medium text-white">{conv.title}</h3>
                  <p className="mt-1 text-xs text-gray-500">
                    {conv.platform} · {conv.messages.length} messages ·{" "}
                    {new Date(conv.extractedAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {PLATFORMS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="btn-ghost text-xs"
                      onClick={() => onContinue?.(conv, p.id)}>
                      → {p.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="btn-ghost text-xs"
                    onClick={() => void handleExport(conv, "markdown")}>
                    Export
                  </button>
                  <button
                    type="button"
                    className="btn-ghost text-xs text-red-400 hover:text-red-300"
                    onClick={() => void deleteItem(conv.id)}>
                    Delete
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
