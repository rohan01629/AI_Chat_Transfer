import { useEffect } from "react"

import { LoadingSpinner } from "~/components/LoadingSpinner"
import { useSettingsStore } from "~/hooks/useSettingsStore"
import { useToastStore } from "~/hooks/useToast"
import type { ExportFormat } from "~/types"

export function SettingsForm() {
  const { settings, loaded, loadSettings, updateSettings } = useSettingsStore()
  const showToast = useToastStore((s) => s.show)

  useEffect(() => {
    void loadSettings()
  }, [loadSettings])

  if (!loaded) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner label="Loading settings…" />
      </div>
    )
  }

  const handleToggle = async (
    key:
      | "autoSave"
      | "limitDetection"
      | "sidebarVisible"
      | "scrollToLoadBeforeExtract",
    value: boolean
  ) => {
    await updateSettings({ [key]: value })
    showToast("Settings saved.", "success")
  }

  return (
    <div className="space-y-6">
      <ToggleRow
        label="Auto-save conversations"
        description="Save snapshots on new messages, responses, and when closing tabs."
        checked={settings.autoSave}
        onChange={(v) => void handleToggle("autoSave", v)}
      />
      <ToggleRow
        label="Limit detection"
        description="Show a banner when usage limits may have been reached."
        checked={settings.limitDetection}
        onChange={(v) => void handleToggle("limitDetection", v)}
      />
      <ToggleRow
        label="Show floating sidebar"
        description="Display the quick-action sidebar on supported AI sites."
        checked={settings.sidebarVisible}
        onChange={(v) => void handleToggle("sidebarVisible", v)}
      />
      <ToggleRow
        label="Scroll chat before extract"
        description="Only when the ChatGPT API cannot return full history: scroll the thread during Extract to load older messages. Normal browsing scroll is never changed."
        checked={settings.scrollToLoadBeforeExtract}
        onChange={(v) => void handleToggle("scrollToLoadBeforeExtract", v)}
      />

      <div className="card">
        <label className="block text-sm font-medium text-gray-200">
          Default export format
        </label>
        <select
          className="input-field mt-2"
          value={settings.defaultExportFormat}
          onChange={(e) =>
            void updateSettings({
              defaultExportFormat: e.target.value as ExportFormat
            }).then(() => showToast("Settings saved.", "success"))
          }>
          <option value="markdown">Markdown</option>
          <option value="txt">Plain text</option>
          <option value="json">JSON</option>
        </select>
      </div>

      <p className="text-xs text-gray-500">
        Privacy: All data is stored locally in IndexedDB. No backend, analytics, or
        tracking.
      </p>
    </div>
  )
}

function ToggleRow({
  label,
  description,
  checked,
  onChange
}: {
  label: string
  description: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <div className="card flex items-start justify-between gap-4">
      <div>
        <p className="font-medium text-gray-100">{label}</p>
        <p className="mt-1 text-sm text-gray-500">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${
          checked ? "bg-accent" : "bg-surface-border"
        }`}
        onClick={() => onChange(!checked)}>
        <span
          className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition ${
            checked ? "translate-x-5" : ""
          }`}
        />
      </button>
    </div>
  )
}
