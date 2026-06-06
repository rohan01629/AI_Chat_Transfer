import { useToastStore } from "~/hooks/useToast"

export function ToastContainer() {
  const { toasts, dismiss } = useToastStore()

  if (toasts.length === 0) return null

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[2147483647] flex flex-col gap-2">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`animate-fade-in pointer-events-auto max-w-sm rounded-lg border px-4 py-3 text-sm shadow-xl ${
            toast.type === "error"
              ? "border-red-500/40 bg-red-950/95 text-red-100"
              : toast.type === "success"
                ? "border-emerald-500/40 bg-emerald-950/95 text-emerald-100"
                : "border-surface-border bg-surface-elevated text-gray-100"
          }`}
          role="alert">
          <div className="flex items-start justify-between gap-3">
            <span>{toast.message}</span>
            <button
              type="button"
              className="text-gray-400 hover:text-white"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss">
              ×
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}
