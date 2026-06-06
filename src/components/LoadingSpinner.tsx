interface LoadingSpinnerProps {
  label?: string
  size?: "sm" | "md"
}

export function LoadingSpinner({ label, size = "md" }: LoadingSpinnerProps) {
  const dim = size === "sm" ? "h-4 w-4" : "h-6 w-6"
  return (
    <div className="flex items-center gap-2 text-gray-400">
      <div
        className={`${dim} animate-spin rounded-full border-2 border-surface-border border-t-accent`}
        role="status"
        aria-label={label ?? "Loading"}
      />
      {label && <span className="text-sm">{label}</span>}
    </div>
  )
}
