import { getPlatformHomepage } from "~/providers/platform-urls"
import type { Conversation } from "~/types"

const PENDING_INJECTION_KEY = "pendingInjection"

export interface PendingInjection {
  conversation: Conversation
  targetPlatform: string
  createdAt: string
}

/** Store conversation for injection after target tab loads */
export async function setPendingInjection(
  conversation: Conversation,
  targetPlatform: string
): Promise<void> {
  const payload: PendingInjection = {
    conversation,
    targetPlatform,
    createdAt: new Date().toISOString()
  }
  // local storage survives until injection succeeds (session was clearing too early)
  await chrome.storage.local.set({ [PENDING_INJECTION_KEY]: payload })
}

export async function getPendingInjection(): Promise<PendingInjection | null> {
  const result = await chrome.storage.local.get(PENDING_INJECTION_KEY)
  const pending = result[PENDING_INJECTION_KEY] as PendingInjection | undefined
  return pending ?? null
}

export async function clearPendingInjection(): Promise<void> {
  await chrome.storage.local.remove(PENDING_INJECTION_KEY)
}

/** Open target AI platform in a new tab and queue injection */
export async function openPlatformTab(targetPlatform: string): Promise<number> {
  const url = getPlatformHomepage(targetPlatform)
  const tab = await chrome.tabs.create({ url, active: true })
  return tab.id ?? -1
}

/** Wait until tab status is complete */
export function waitForTabLoad(tabId: number, timeoutMs = 30000): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener)
      reject(new Error("Tab load timeout"))
    }, timeoutMs)

    const listener = (
      updatedTabId: number,
      changeInfo: chrome.tabs.TabChangeInfo
    ) => {
      if (updatedTabId === tabId && changeInfo.status === "complete") {
        clearTimeout(timer)
        chrome.tabs.onUpdated.removeListener(listener)
        resolve()
      }
    }

    chrome.tabs.onUpdated.addListener(listener)
    void chrome.tabs.get(tabId).then((tab) => {
      if (tab.status === "complete") {
        clearTimeout(timer)
        chrome.tabs.onUpdated.removeListener(listener)
        resolve()
      }
    })
  })
}
