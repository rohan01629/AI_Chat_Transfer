import type { PlatformId } from "~/types"

interface LimitBannerProps {
  onContinue: (platform: PlatformId) => void
  onDismiss: () => void
}

const PLATFORMS: { id: PlatformId; label: string }[] = [
  { id: "chatgpt", label: "Continue in ChatGPT" },
  { id: "gemini", label: "Continue in Gemini" },
  { id: "claude", label: "Continue in Claude" }
]

export function LimitBanner({ onContinue, onDismiss }: LimitBannerProps) {
  return (
    <div className="animate-slide-in mb-3 rounded-xl border border-amber-500/40 bg-amber-950/90 p-4 shadow-lg">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-amber-100">AI Limit Reached</p>
          <p className="mt-1 text-xs text-amber-200/80">
            Switch to another platform and continue this conversation.
          </p>
        </div>
        <button
          type="button"
          className="text-amber-300 hover:text-white"
          onClick={onDismiss}
          aria-label="Dismiss">
          ×
        </button>
      </div>
      <div className="mt-3 flex flex-col gap-2">
        {PLATFORMS.map((p) => (
          <button
            key={p.id}
            type="button"
            className="btn-secondary w-full text-left text-xs"
            onClick={() => onContinue(p.id)}>
            {p.label}
          </button>
        ))}
      </div>
    </div>
  )
}
