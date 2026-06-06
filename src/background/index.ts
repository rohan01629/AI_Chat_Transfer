import { saveToHistory } from "~/core/history"
import { retryInjectOnTab } from "~/core/injector/retry"
import {
  clearPendingInjection,
  openPlatformTab,
  setPendingInjection,
  waitForTabLoad
} from "~/core/router"
import {
  deleteConversation,
  getAllConversations,
  getConversation,
  getSettings,
  saveSettings
} from "~/core/storage/db"
import { getFriendlyErrorMessage } from "~/core/storage/errors"
import { fetchChatGptConversationInBackground } from "~/background/chatgpt-auth"
import {
  extractMessagesFromDomMain,
  fetchChatGptConversationMain,
  getChatGptPageCacheMain,
  getConversationIdFromPerformanceMain,
  scrollChatGptThreadMain,
  scrollChatGptThreadStepMain,
  scrollChatGptThreadToBottomMain,
  scrollChatGptThreadToTopMain
} from "~/background/chatgpt-page-scripts"

// Parcel resolves the built MAIN-world hook bundle filename at compile time
// @ts-expect-error — parcel url: import
import chatgptMainHookUrl from "url:../contents/chatgpt-main-hook"

function mainHookScriptFile(): string {
  const path = String(chatgptMainHookUrl)
  return path.split("/").pop()?.split("?")[0] ?? "chatgpt-main-hook.js"
}

async function ensureChatGptMainBridge(tabId: number): Promise<void> {
  const [check] = await chrome.scripting.executeScript({
    target: { tabId },
    world: "MAIN",
    func: () =>
      Boolean(
        (window as Window & { __AI_SWITCHER_BRIDGE__?: unknown })
          .__AI_SWITCHER_BRIDGE__
      )
  })

  if (check?.result) return

  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      world: "MAIN",
      files: [mainHookScriptFile()]
    })
  } catch (error) {
    console.warn("[AI Switcher] ChatGPT main hook inject failed:", error)
  }
}
import { exportConversation } from "~/utils/conversation-format"
import type { ChatGptApiConversation } from "~/providers/chatgpt/api-types"
import type { AppSettings, Conversation, ExportFormat } from "~/types"
import type {
  BackgroundRequest,
  BackgroundResponse,
  ContinueOnPlatformPayload,
  DownloadFilePayload
} from "~/types/messages"

export {}

chrome.runtime.onInstalled.addListener(() => {
  console.info("[AI Conversation Switcher] Extension installed — all data stays local.")
})

async function continueOnPlatform(
  payload: ContinueOnPlatformPayload,
  senderTabId?: number
): Promise<BackgroundResponse<{ tabId: number }>> {
  try {
    let conversation: Conversation | undefined = payload.conversation

    if (!conversation && payload.conversationId) {
      conversation = await getConversation(payload.conversationId)
    }

    if (!conversation && senderTabId) {
      try {
        const extractResponse = (await chrome.tabs.sendMessage(senderTabId, {
          type: "EXTRACT_NOW"
        })) as { success?: boolean; conversation?: Conversation }
        conversation = extractResponse?.conversation
      } catch {
        // Content script may not respond
      }
    }

    if (!conversation?.messages?.length) {
      return {
        success: false,
        error: "No conversation to transfer. Click Extract Chat first, then try again."
      }
    }

    await saveToHistory(conversation)
    await setPendingInjection(conversation, payload.targetPlatform)

    const tabId = await openPlatformTab(payload.targetPlatform)
    if (tabId < 0) {
      return { success: false, error: "Failed to open target tab." }
    }

    await waitForTabLoad(tabId)
    await new Promise((r) => setTimeout(r, 1500))

    const injectResult = await retryInjectOnTab(tabId)

    if (!injectResult.injected) {
      return {
        success: false,
        error: injectResult.error ?? "Could not paste into the chat box on the new tab."
      }
    }

    await clearPendingInjection()
    return { success: true, data: { tabId } }
  } catch (error) {
    return { success: false, error: getFriendlyErrorMessage(error) }
  }
}

function downloadViaDataUrl(payload: DownloadFilePayload): Promise<number> {
  const dataUrl = `data:${payload.mimeType};charset=utf-8,${encodeURIComponent(payload.content)}`
  return chrome.downloads.download({
    url: dataUrl,
    filename: payload.filename,
    saveAs: true
  })
}

chrome.runtime.onMessage.addListener(
  (
    message: BackgroundRequest,
    sender,
    sendResponse: (response: BackgroundResponse) => void
  ) => {
    void (async () => {
      try {
        switch (message.type) {
          case "PING":
            sendResponse({ success: true, data: "pong" })
            return

          case "OPEN_OPTIONS": {
            const url = chrome.runtime.getURL("options.html")
            await chrome.tabs.create({ url, active: true })
            sendResponse({ success: true })
            return
          }

          case "INSTALL_CHATGPT_PAGE_HOOK": {
            const tabId = sender.tab?.id
            if (!tabId) {
              sendResponse({ success: false, error: "No ChatGPT tab found." })
              return
            }
            await ensureChatGptMainBridge(tabId)
            sendResponse({ success: true })
            return
          }

          case "SCROLL_CHATGPT_THREAD": {
            const tabId = sender.tab?.id
            if (!tabId) {
              sendResponse({ success: false })
              return
            }
            await ensureChatGptMainBridge(tabId)
            await chrome.scripting.executeScript({
              target: { tabId },
              world: "MAIN",
              func: scrollChatGptThreadMain
            })
            sendResponse({ success: true })
            return
          }

          case "RESOLVE_CHATGPT_CONVERSATION_ID": {
            const tabId = sender.tab?.id
            if (!tabId) {
              sendResponse({ success: false, error: "No ChatGPT tab found." })
              return
            }

            await ensureChatGptMainBridge(tabId)

            const [perfResult] = await chrome.scripting.executeScript({
              target: { tabId },
              world: "MAIN",
              func: getConversationIdFromPerformanceMain
            })

            const fromPerf = perfResult?.result ?? null
            if (fromPerf) {
              sendResponse({ success: true, data: { conversationId: fromPerf } })
              return
            }

            const [cacheResult] = await chrome.scripting.executeScript({
              target: { tabId },
              world: "MAIN",
              func: getChatGptPageCacheMain
            })

            sendResponse({
              success: true,
              data: { conversationId: cacheResult?.result?.conversationId ?? null }
            })
            return
          }

          case "GET_CHATGPT_PAGE_CACHE": {
            const tabId = sender.tab?.id
            if (!tabId) {
              sendResponse({ success: false, error: "No tab" })
              return
            }

            await ensureChatGptMainBridge(tabId)

            const [cacheResult] = await chrome.scripting.executeScript({
              target: { tabId },
              world: "MAIN",
              func: getChatGptPageCacheMain
            })

            const cache = cacheResult?.result
            if (cache?.data) {
              sendResponse({
                success: true,
                data: {
                  conversationId: cache.conversationId,
                  conversation: cache.data as ChatGptApiConversation
                }
              })
              return
            }

            sendResponse({ success: false })
            return
          }

          case "FETCH_CHATGPT_CONVERSATION": {
            const { conversationId } = message.payload as { conversationId: string }
            const tabId = sender.tab?.id

            const readPageCache = async (): Promise<ChatGptApiConversation | null> => {
              if (!tabId) return null
              await ensureChatGptMainBridge(tabId)
              const [cacheResult] = await chrome.scripting.executeScript({
                target: { tabId },
                world: "MAIN",
                func: getChatGptPageCacheMain
              })
              const cache = cacheResult?.result
              if (cache?.data && cache.conversationId === conversationId) {
                return cache.data as ChatGptApiConversation
              }
              return null
            }

            const mappingSize = (data: ChatGptApiConversation | null | undefined) =>
              data?.mapping ? Object.keys(data.mapping).length : 0

            const fromBackground = await fetchChatGptConversationInBackground(
              conversationId
            )
            const fromCache = await readPageCache()

            if (fromBackground && fromCache) {
              const bg = fromBackground as ChatGptApiConversation
              const ca = fromCache
              sendResponse({
                success: true,
                data: mappingSize(bg) >= mappingSize(ca) ? bg : ca
              })
              return
            }

            if (fromBackground) {
              sendResponse({
                success: true,
                data: fromBackground as ChatGptApiConversation
              })
              return
            }

            if (fromCache) {
              sendResponse({ success: true, data: fromCache })
              return
            }

            if (tabId) {
              const [result] = await chrome.scripting.executeScript({
                target: { tabId },
                world: "MAIN",
                func: fetchChatGptConversationMain,
                args: [conversationId]
              })
              const data = result?.result ?? null
              if (data) {
                sendResponse({ success: true, data: data as ChatGptApiConversation })
                return
              }

              await new Promise((r) => setTimeout(r, 500))
              const retry = await readPageCache()
              if (retry) {
                sendResponse({ success: true, data: retry })
                return
              }
            }

            // No error string — content script falls back to DOM without alarming the user
            sendResponse({ success: false })
            return
          }

          case "EXTRACT_CHATGPT_DOM": {
            const tabId = sender.tab?.id
            if (!tabId) {
              sendResponse({ success: false })
              return
            }

            const { scroll = false } = (message.payload ?? {}) as {
              scroll?: boolean
            }

            await ensureChatGptMainBridge(tabId)

            type DomMsg = {
              id: string
              role: "user" | "assistant"
              content: string
            }

            const order: string[] = []
            const byId = new Map<string, DomMsg>()

            const addBatch = (batch: DomMsg[] | undefined) => {
              if (!batch?.length) return
              for (const msg of batch) {
                if (!byId.has(msg.id)) order.push(msg.id)
                const prev = byId.get(msg.id)
                if (!prev || msg.content.length > prev.content.length) {
                  byId.set(msg.id, msg)
                }
              }
            }

            const readDom = async () => {
              const [result] = await chrome.scripting.executeScript({
                target: { tabId },
                world: "MAIN",
                func: extractMessagesFromDomMain
              })
              addBatch(result?.result as DomMsg[] | undefined)
            }

            if (!scroll) {
              await readDom()
              sendResponse({
                success: true,
                data: order.map((id) => byId.get(id)!)
              })
              return
            }

            await chrome.scripting.executeScript({
              target: { tabId },
              world: "MAIN",
              func: scrollChatGptThreadToBottomMain
            })
            await readDom()

            let stable = 0
            let lastSize = 0

            for (let i = 0; i < 100; i++) {
              const [canScroll] = await chrome.scripting.executeScript({
                target: { tabId },
                world: "MAIN",
                func: scrollChatGptThreadStepMain
              })

              await new Promise((r) => setTimeout(r, 220))
              await readDom()

              const size = byId.size
              if (size === lastSize) stable++
              else {
                stable = 0
                lastSize = size
              }

              if (!canScroll?.result && stable >= 2) break
              if (stable >= 5) break
            }

            await chrome.scripting.executeScript({
              target: { tabId },
              world: "MAIN",
              func: scrollChatGptThreadToBottomMain
            })
            await new Promise((r) => setTimeout(r, 250))

            sendResponse({
              success: true,
              data: order.map((id) => byId.get(id)!)
            })
            return
          }

          case "DOWNLOAD_FILE": {
            const payload = message.payload as DownloadFilePayload
            await downloadViaDataUrl(payload)
            sendResponse({ success: true })
            return
          }

          case "GET_SETTINGS": {
            const settings = await getSettings()
            sendResponse({ success: true, data: settings })
            return
          }

          case "UPDATE_SETTINGS": {
            await saveSettings(message.payload as AppSettings)
            sendResponse({ success: true })
            return
          }

          case "GET_HISTORY": {
            const history = await getAllConversations()
            sendResponse({ success: true, data: history })
            return
          }

          case "DELETE_CONVERSATION": {
            const id = message.payload as string
            await deleteConversation(id)
            sendResponse({ success: true })
            return
          }

          case "EXPORT_CONVERSATION": {
            const { conversationId, format } = message.payload as {
              conversationId: string
              format: ExportFormat
            }
            const conv = await getConversation(conversationId)
            if (!conv) {
              sendResponse({ success: false, error: "Conversation not found." })
              return
            }
            const exported = exportConversation(conv, format)
            sendResponse({ success: true, data: exported })
            return
          }

          case "CONTINUE_ON_PLATFORM": {
            const result = await continueOnPlatform(
              message.payload as ContinueOnPlatformPayload,
              sender.tab?.id
            )
            sendResponse(result)
            return
          }

          case "AUTO_SAVE": {
            const conversation = message.payload as Conversation
            if (conversation?.messages?.length) {
              await saveToHistory(conversation)
            }
            sendResponse({ success: true })
            return
          }

          default:
            sendResponse({ success: false, error: "Unknown message type." })
        }
      } catch (error) {
        sendResponse({ success: false, error: getFriendlyErrorMessage(error) })
      }
    })()

    return true
  }
)
