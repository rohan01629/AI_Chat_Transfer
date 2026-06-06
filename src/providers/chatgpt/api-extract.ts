import type { Message } from "~/types"
import { generateId } from "~/utils/id"
import { sendToBackground } from "~/utils/messaging"
import type {
  ChatGptApiConversation,
  ChatGptApiNode
} from "~/providers/chatgpt/api-types"

export type { ChatGptApiConversation, ChatGptApiNode } from "~/providers/chatgpt/api-types"

const UUID_RE =
  /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i

export function getConversationIdFromUrl(url = window.location.href): string | null {
  try {
    const parsed = new URL(url)
    const path = parsed.pathname + parsed.hash

    const pathPatterns = [/\/c\/([0-9a-f-]{36})/i, /\/chat\/([0-9a-f-]{36})/i]
    for (const pattern of pathPatterns) {
      const match = path.match(pattern)
      if (match?.[1]) return match[1]
    }

    const fromQuery =
      parsed.searchParams.get("conversationId") ??
      parsed.searchParams.get("id")
    if (fromQuery && UUID_RE.test(fromQuery)) return fromQuery

    const fromPath = path.match(UUID_RE)
    if (fromPath?.[1] && path.includes("/c/")) return fromPath[1]

    return null
  } catch {
    return null
  }
}

/** Active chat link in sidebar (when URL bar has not updated yet). */
export function getConversationIdFromDom(): string | null {
  const selectors = [
    'a[href*="/c/"][aria-current="page"]',
    'nav a[href*="/c/"][class*="bg-token"]',
    'nav a[href*="/c/"]'
  ]

  for (const selector of selectors) {
    const links = document.querySelectorAll(selector)
    for (const link of links) {
      const href = link.getAttribute("href")
      if (!href) continue
      const id = getConversationIdFromUrl(
        href.startsWith("http") ? href : `${window.location.origin}${href}`
      )
      if (id) return id
    }
  }

  return null
}

interface PageCachePayload {
  conversationId: string | null
  conversation: ChatGptApiConversation
}

/** URL, sidebar link, performance log, or intercepted fetch cache */
export async function resolveConversationId(): Promise<string | null> {
  const fromUrl = getConversationIdFromUrl()
  if (fromUrl) return fromUrl

  const fromDom = getConversationIdFromDom()
  if (fromDom) return fromDom

  const resolved = await sendToBackground<
    Record<string, never>,
    { conversationId: string | null }
  >({
    type: "RESOLVE_CHATGPT_CONVERSATION_ID"
  })

  if (resolved.success && resolved.data?.conversationId) {
    return resolved.data.conversationId
  }

  const cache = await sendToBackground<{ conversationId: string }, PageCachePayload | null>(
    {
      type: "GET_CHATGPT_PAGE_CACHE",
      payload: { conversationId: "" }
    }
  )

  return cache.success ? cache.data?.conversationId ?? null : null
}

const IMAGE_PART_RE =
  /image|asset_pointer|input_image|multimodal|dalle|file_service/i

function partToText(part: unknown): string {
  if (part === null || part === undefined) return ""
  if (typeof part === "string") return part
  if (typeof part !== "object") return ""

  const obj = part as Record<string, unknown>
  const partType = String(obj.content_type ?? obj.type ?? "")

  if (typeof obj.text === "string" && obj.text.trim()) return obj.text
  if (typeof obj.content === "string" && obj.content.trim()) return obj.content
  if (typeof obj.value === "string" && obj.value.trim()) return obj.value
  if (typeof obj.transcript === "string" && obj.transcript.trim()) {
    return obj.transcript
  }
  if (typeof obj.code === "string" && obj.code.trim()) return obj.code
  if (typeof obj.stdout === "string" && obj.stdout.trim()) return obj.stdout
  if (typeof obj.result === "string" && obj.result.trim()) return obj.result
  if (typeof obj.summary === "string" && obj.summary.trim()) return obj.summary
  if (typeof obj.p === "string" && obj.p.trim()) return obj.p

  if (IMAGE_PART_RE.test(partType)) {
    const meta = obj.metadata as Record<string, unknown> | undefined
    const caption = typeof meta?.caption === "string" ? meta.caption : ""
    return caption.trim() ? `[Image: ${caption.trim()}]` : "[Image attachment]"
  }

  if (Array.isArray(obj.parts)) return partsToText(obj.parts)
  if (obj.content && typeof obj.content === "object") {
    return textFromContent(obj.content as Record<string, unknown>)
  }

  for (const key of ["message", "caption", "title", "snippet", "summary"]) {
    const v = obj[key]
    if (typeof v === "string" && v.trim()) return v.trim()
  }

  return ""
}

function partsToText(parts: unknown[] | undefined): string {
  if (!parts?.length) return ""

  return parts
    .map((part) => partToText(part))
    .filter(Boolean)
    .join("\n")
    .trim()
}

function textFromContent(content: Record<string, unknown> | string | null | undefined): string {
  if (!content) return ""
  if (typeof content === "string") return content.trim()

  const type = String(content.content_type ?? content.type ?? "")
  let text = ""

  if (Array.isArray(content.parts)) {
    text = partsToText(content.parts)
  }
  if (!text && typeof content.text === "string") text = content.text.trim()
  if (!text && typeof content.code === "string") text = content.code.trim()

  if (!text && IMAGE_PART_RE.test(type)) {
    return "[Image attachment]"
  }

  if (!text && (type === "code" || type === "execution_output")) {
    text =
      (typeof content.text === "string" ? content.text : "") ||
      (typeof content.stdout === "string" ? content.stdout : "")
  }

  if (!text && (type === "tether_browsing_display" || type === "thoughts" || type === "reasoning")) {
    text =
      (typeof content.result === "string" ? content.result : "") ||
      (typeof content.summary === "string" ? content.summary : "") ||
      (typeof content.text === "string" ? content.text : "")
  }

  if (!text && typeof content.result === "string") text = content.result.trim()
  if (!text && typeof content.summary === "string") text = content.summary.trim()

  return text.trim()
}

function textFromMessageMetadata(metadata: Record<string, unknown> | undefined): string {
  if (!metadata) return ""

  const direct = metadata.message
  if (typeof direct === "string" && direct.trim()) return direct.trim()

  const canvas = metadata.canvas
  if (canvas && typeof canvas === "object") {
    const c = canvas as Record<string, unknown>
    if (typeof c.text === "string" && c.text.trim()) return c.text.trim()
  }

  const aggregate = metadata.aggregate_result
  if (typeof aggregate === "string" && aggregate.trim()) return aggregate.trim()

  return ""
}

/** Unwrap API payloads and drop empty / stale cache objects. */
export function normalizeConversationPayload(
  raw: unknown
): ChatGptApiConversation | null {
  if (!raw || typeof raw !== "object") return null

  const obj = raw as Record<string, unknown>
  const inner =
    obj.mapping && typeof obj.mapping === "object"
      ? obj
      : (obj.conversation as ChatGptApiConversation | undefined) ??
        (obj.data as ChatGptApiConversation | undefined)

  if (!inner?.mapping || typeof inner.mapping !== "object") return null
  if (Object.keys(inner.mapping).length === 0) return null

  return inner as ChatGptApiConversation
}

export function countRawRoleNodes(data: ChatGptApiConversation): number {
  const mapping = data.mapping
  if (!mapping) return 0

  let n = 0
  for (const node of Object.values(mapping)) {
    const msg = node.message
    if (!msg) continue
    const role = (msg.author?.role ?? msg.role ?? "").toLowerCase()
    if (role === "user" || role === "assistant" || role === "tool") n++
  }
  return n
}

function getMessageRole(
  msg: NonNullable<import("~/providers/chatgpt/api-types").ChatGptApiNode["message"]>
): "user" | "assistant" | null {
  const roleRaw = (msg.author?.role ?? msg.role ?? "").toLowerCase()
  if (roleRaw === "user" || roleRaw === "assistant") return roleRaw
  // Tool / plugin output is shown as assistant in the ChatGPT UI
  if (roleRaw === "tool" || roleRaw === "api") return "assistant"
  return null
}

function getMessageTime(
  msg: NonNullable<import("~/providers/chatgpt/api-types").ChatGptApiNode["message"]>
): number {
  const t = msg.create_time ?? msg.update_time
  if (typeof t !== "number") return 0
  return t > 1e12 ? t : t * 1000
}

function messageFromNode(
  node: import("~/providers/chatgpt/api-types").ChatGptApiNode | undefined
): Message | null {
  const msg = node?.message
  if (!msg) return null

  const role = getMessageRole(msg)
  if (!role) return null

  let content = ""
  if (typeof msg.content === "string") {
    content = msg.content.trim()
  } else if (msg.content && typeof msg.content === "object") {
    content = textFromContent(msg.content as Record<string, unknown>)
  }

  if (!content) {
    content = textFromMessageMetadata(msg.metadata)
  }

  // Some assistant nodes store visible text only in nested metadata fields
  if (!content && msg.metadata && typeof msg.metadata === "object") {
    const meta = msg.metadata as Record<string, unknown>
    for (const key of ["content", "display", "rendered_text", "finished_text"]) {
      const v = meta[key]
      if (typeof v === "string" && v.trim()) {
        content = v.trim()
        break
      }
    }
  }

  if (!content || content.length < 1) return null

  const timeMs = getMessageTime(msg)
  return {
    id: msg.id ?? generateId("msg"),
    role,
    content,
    timestamp: timeMs ? new Date(timeMs).toISOString() : undefined
  }
}

export function mappingNodeCount(data: ChatGptApiConversation | null | undefined): number {
  return data?.mapping ? Object.keys(data.mapping).length : 0
}

function deepExtractTextFromMessage(
  msg: NonNullable<ChatGptApiNode["message"]>,
  maxDepth = 8
): string {
  const seen = new Set<object>()
  const chunks: string[] = []

  const walk = (obj: unknown, depth: number) => {
    if (depth > maxDepth || obj === null || obj === undefined) return
    if (typeof obj === "string") {
      const s = obj.trim()
      if (s.length < 2) return
      if (/^[0-9a-f-]{36}$/i.test(s)) return
      if (/^https?:\/\//i.test(s)) return
      chunks.push(s)
      return
    }
    if (typeof obj !== "object") return
    if (seen.has(obj as object)) return
    seen.add(obj as object)

    if (Array.isArray(obj)) {
      for (const item of obj) walk(item, depth + 1)
      return
    }

    const record = obj as Record<string, unknown>
    for (const [key, val] of Object.entries(record)) {
      if (depth === 0 && (key === "author" || key === "recipient" || key === "weight")) {
        continue
      }
      walk(val, depth + 1)
    }
  }

  walk(msg.content, 0)
  if (!chunks.length) walk(msg.metadata, 0)

  const unique = [...new Set(chunks)]
  return unique.sort((a, b) => b.length - a.length)[0]?.trim() ?? ""
}

function messageFromNodeAggressive(
  node: ChatGptApiNode | undefined
): Message | null {
  const standard = messageFromNode(node)
  if (standard) return standard

  const msg = node?.message
  if (!msg) return null
  const role = getMessageRole(msg)
  if (!role) return null

  const content = deepExtractTextFromMessage(msg)
  if (!content) return null

  const timeMs = getMessageTime(msg)
  return {
    id: msg.id ?? generateId("msg"),
    role,
    content,
    timestamp: timeMs ? new Date(timeMs).toISOString() : undefined
  }
}

/** Linear active branch root → current_node with aggressive text recovery. */
export function parseActivePathAggressive(data: ChatGptApiConversation): Message[] {
  const mapping = data.mapping
  const currentNode = data.current_node
  if (!mapping || !currentNode) return []

  const chain: string[] = []
  let nodeId: string | null | undefined = currentNode
  while (nodeId) {
    chain.unshift(nodeId)
    nodeId = mapping[nodeId]?.parent ?? null
  }

  const messages: Message[] = []
  const seen = new Set<string>()
  for (const id of chain) {
    const message = messageFromNodeAggressive(mapping[id])
    if (!message) continue
    if (message.id && seen.has(message.id)) continue
    if (message.id) seen.add(message.id)
    messages.push(message)
  }
  return messages
}

function findRootId(mapping: Record<string, ChatGptApiNode>): string | null {
  for (const [id, node] of Object.entries(mapping)) {
    if (!node.parent) return id
  }
  return null
}

/** True if `nodeId` is an ancestor of `currentNode` (or is current). */
function isOnPathToCurrent(
  mapping: Record<string, ChatGptApiNode>,
  nodeId: string,
  currentNode: string | undefined
): boolean {
  if (!currentNode) return true
  if (nodeId === currentNode) return true
  let cur: string | null | undefined = currentNode
  while (cur) {
    if (cur === nodeId) return true
    cur = mapping[cur]?.parent ?? null
  }
  return false
}

function nodeSortKey(node: ChatGptApiNode | undefined): number {
  const msg = node?.message
  return msg ? getMessageTime(msg) : 0
}

/**
 * Walk the conversation tree in UI order: at each fork, include sibling
 * assistant replies, then continue on the branch toward current_node.
 */
export function parseMessagesFromConversationTree(
  data: ChatGptApiConversation
): Message[] {
  const mapping = data.mapping
  const currentNode = data.current_node
  if (!mapping) return []

  const rootId = findRootId(mapping)
  if (!rootId) return []

  const messages: Message[] = []
  const seenMsgIds = new Set<string>()

  const pushNode = (node: ChatGptApiNode | undefined) => {
    const message = messageFromNode(node)
    if (!message) return
    if (message.id && seenMsgIds.has(message.id)) return
    if (message.id) seenMsgIds.add(message.id)
    messages.push(message)
  }

  const walk = (nodeId: string) => {
    const node = mapping[nodeId]
    if (!node) return

    pushNode(node)

    const children = node.children ?? []
    if (!children.length) return

    const assistants = children
      .filter((cid) => messageFromNode(mapping[cid])?.role === "assistant")
      .sort((a, b) => nodeSortKey(mapping[a]) - nodeSortKey(mapping[b]))

    const onPathContinuations = children
      .filter(
        (cid) =>
          isOnPathToCurrent(mapping, cid, currentNode) &&
          messageFromNode(mapping[cid])?.role !== "assistant"
      )
      .sort((a, b) => nodeSortKey(mapping[a]) - nodeSortKey(mapping[b]))

    for (const cid of assistants) {
      walk(cid)
    }

    for (const cid of onPathContinuations) {
      walk(cid)
    }
  }

  walk(rootId)
  return messages
}

/** Parent chain from root → current_node (active branch only). */
export function parseMessagesFromActivePath(
  data: ChatGptApiConversation
): Message[] {
  const mapping = data.mapping
  const currentNode = data.current_node
  if (!mapping || !currentNode) return []

  const chain: string[] = []
  let nodeId: string | null | undefined = currentNode
  while (nodeId) {
    chain.unshift(nodeId)
    nodeId = mapping[nodeId]?.parent ?? null
  }

  const messages: Message[] = []
  const seen = new Set<string>()
  for (const id of chain) {
    const message = messageFromNode(mapping[id])
    if (!message) continue
    if (message.id && seen.has(message.id)) continue
    if (message.id) seen.add(message.id)
    messages.push(message)
  }
  return messages
}

/**
 * All nodes sorted by create_time — can group users before assistants; kept as fallback.
 */
export function parseAllMessagesFromMapping(
  data: ChatGptApiConversation
): Message[] {
  const mapping = data.mapping
  if (!mapping) return []

  const items: Array<{ message: Message; time: number; index: number }> = []
  let index = 0

  for (const node of Object.values(mapping)) {
    const message = messageFromNode(node)
    if (!message) continue

    const msg = node.message
    const time = msg ? getMessageTime(msg) : 0

    items.push({
      message,
      time: time || index,
      index: index++
    })
  }

  items.sort((a, b) => a.time - b.time || a.index - b.index)

  const seenIds = new Set<string>()
  const messages: Message[] = []

  for (const item of items) {
    const id = item.message.id
    if (id && seenIds.has(id)) continue
    if (id) seenIds.add(id)
    messages.push(item.message)
  }

  return messages
}

function findNodeIdByMessageId(
  mapping: Record<string, ChatGptApiNode>,
  messageId: string | undefined
): string | null {
  if (!messageId) return null
  for (const [nodeId, node] of Object.entries(mapping)) {
    if (node.message?.id === messageId) return nodeId
  }
  return null
}

function isAncestorOf(
  mapping: Record<string, ChatGptApiNode>,
  ancestorId: string,
  descendantId: string
): boolean {
  let cur: string | null | undefined = descendantId
  while (cur) {
    if (cur === ancestorId) return true
    cur = mapping[cur]?.parent ?? null
  }
  return false
}

/** When tree walk skips assistant text, recover replies between consecutive user messages. */
export function fillAssistantGapsFromMapping(
  messages: Message[],
  data: ChatGptApiConversation
): Message[] {
  const mapping = data.mapping
  const currentNode = data.current_node
  if (!mapping || !currentNode || messages.length < 2) return messages

  const result: Message[] = []

  for (let i = 0; i < messages.length; i++) {
    const cur = messages[i]!
    result.push(cur)

    const next = messages[i + 1]
    if (cur.role !== "user") continue

    const userNodeId = findNodeIdByMessageId(mapping, cur.id)
    if (!userNodeId) continue

    const children = mapping[userNodeId]?.children ?? []
    const targetDescendant = next
      ? findNodeIdByMessageId(mapping, next.id)
      : currentNode

    if (!targetDescendant) continue

    for (const childId of children) {
      const candidate = messageFromNodeAggressive(mapping[childId])
      if (candidate?.role !== "assistant") continue
      if (!isAncestorOf(mapping, childId, targetDescendant)) continue
      if (result.some((m) => m.id === candidate.id)) continue
      if (next?.role === "assistant" && next.id === candidate.id) continue
      result.push(candidate)
      break
    }
  }

  return result
}

export function maxConsecutiveUsers(messages: Message[]): number {
  let max = 0
  let streak = 0
  for (const m of messages) {
    if (m.role === "user") {
      streak++
      max = Math.max(max, streak)
    } else {
      streak = 0
    }
  }
  return max
}

/** One message holds most of the text — merged DOM containers or bad full-mapping merge. */
export function hasMegaMergedMessage(messages: Message[]): boolean {
  if (messages.length < 2) return false

  const totalChars = messages.reduce((s, m) => s + m.content.length, 0)
  if (totalChars === 0) return false

  const maxLen = Math.max(...messages.map((m) => m.content.length))
  const { users, assistants } = countRoles(messages)

  if (maxLen > totalChars * 0.55 && messages.length <= 6) return true
  if (assistants <= 1 && users >= 5 && maxLen > 8000) return true

  return false
}

/** Higher score = better match for what the ChatGPT UI shows. */
export function scoreMessageList(messages: Message[]): number {
  if (!messages.length) return -1

  const { users, assistants } = countRoles(messages)
  const maxUsers = maxConsecutiveUsers(messages)

  let score = messages.length * 10 + assistants * 25
  score -= maxUsers * 20

  if (looksIncomplete(messages)) score -= 500
  if (hasMegaMergedMessage(messages)) score -= 2000
  if (assistants >= users - 1 && users > 0) score += 30

  return score
}

export function pickBestMessages(candidates: Message[][]): Message[] {
  let best: Message[] = []
  let bestScore = -Infinity

  for (const list of candidates) {
    if (!list.length) continue
    const s = scoreMessageList(list)
    if (s > bestScore || (s === bestScore && list.length > best.length)) {
      bestScore = s
      best = list
    }
  }

  return best
}

/** Prefer the longest API parse; DOM often only has ~3 virtualized turns visible. */
export function pickLongestMessageList(candidates: Message[][]): Message[] {
  let longest: Message[] = []
  let longestScore = -Infinity

  for (const list of candidates) {
    if (!list.length) continue
    const s = scoreMessageList(list)
    if (
      list.length > longest.length ||
      (list.length === longest.length && s > longestScore)
    ) {
      longest = list
      longestScore = s
    }
  }

  return longest
}

function messageKey(m: Message): string {
  return m.id || `${m.role}:${m.content.length}:${m.content.slice(0, 120)}`
}

function messagesMatch(a: Message, b: Message): boolean {
  if (a.role !== b.role) return false
  if (a.id && b.id && a.id === b.id) return true
  const aHead = a.content.slice(0, 100)
  const bHead = b.content.slice(0, 100)
  return aHead === bHead || a.content.includes(bHead) || b.content.includes(aHead)
}

function parseTimestamp(m: Message): number {
  if (!m.timestamp) return 0
  const t = Date.parse(m.timestamp)
  return Number.isNaN(t) ? 0 : t
}

/** Insert messages from `extra` that are not already in `base`, ordered by timestamp. */
function insertMissingByTime(base: Message[], extra: Message[]): Message[] {
  const result = [...base]
  const seen = new Set(result.map(messageKey))

  const missing = extra.filter((m) => {
    if (seen.has(messageKey(m))) return false
    return !result.some((r) => messagesMatch(r, m))
  })

  for (const m of missing) {
    const t = parseTimestamp(m)
    let idx = result.length
    for (let i = 0; i < result.length; i++) {
      const rt = parseTimestamp(result[i]!)
      if (t > 0 && rt > 0 && t < rt) {
        idx = i
        break
      }
    }
    result.splice(idx, 0, m)
    seen.add(messageKey(m))
  }

  return result
}

/** Merge DOM + API: union both sources so neither visible-only DOM nor partial API wins alone. */
export function mergeExtractionResults(
  domMessages: Message[],
  apiMessages: Message[]
): Message[] {
  if (!domMessages.length) return apiMessages
  if (!apiMessages.length) return domMessages

  const { assistants: domA } = countRoles(domMessages)
  const { assistants: apiA } = countRoles(apiMessages)

  let primary = apiMessages
  let secondary = domMessages

  if (domMessages.length > apiMessages.length + 1) {
    primary = domMessages
    secondary = apiMessages
  } else if (apiMessages.length > domMessages.length) {
    primary = apiMessages
    secondary = domMessages
  } else if (domA > apiA && domMessages.length >= apiMessages.length) {
    primary = domMessages
    secondary = apiMessages
  } else if (apiA > domA) {
    primary = apiMessages
    secondary = domMessages
  }

  let merged = insertMissingByTime(primary, secondary)
  merged = insertMissingByTime(merged, primary === apiMessages ? domMessages : apiMessages)
  return merged
}

/**
 * ChatGPT virtualizes the thread — combine DOM + API when either source is thin on assistants.
 */
export function pickExtractionResult(
  domMessages: Message[],
  apiMessages: Message[]
): { messages: Message[]; source: "dom" | "api-tree" | "merged" } {
  if (!apiMessages.length && domMessages.length) {
    return { messages: domMessages, source: "dom" }
  }
  if (!domMessages.length && apiMessages.length) {
    return { messages: apiMessages, source: "api-tree" }
  }
  if (!domMessages.length && !apiMessages.length) {
    return { messages: [], source: "dom" }
  }

  const apiMega = hasMegaMergedMessage(apiMessages)
  const domMega = hasMegaMergedMessage(domMessages)

  const apiUsable = apiMega
    ? pickBestMessages([apiMessages].filter((m) => m.length > 0))
    : apiMessages
  const domUsable = domMega
    ? pickBestMessages([domMessages].filter((m) => m.length > 0))
    : domMessages

  const apiIncomplete = looksIncomplete(apiUsable)
  const domIncomplete = looksIncomplete(domUsable)
  const { assistants: domA } = countRoles(domUsable)
  const { assistants: apiA } = countRoles(apiUsable)

  const shouldMerge =
    apiIncomplete ||
    domIncomplete ||
    domA !== apiA ||
    domUsable.length !== apiUsable.length ||
    Math.abs(domUsable.length - apiUsable.length) > 1

  if (shouldMerge) {
    let merged = mergeExtractionResults(domUsable, apiUsable)
    if (hasMegaMergedMessage(merged)) {
      merged = pickLongestMessageList(
        [domUsable, apiUsable, mergeExtractionResults(domUsable, apiUsable)].filter(
          (m) => m.length > 0 && !hasMegaMergedMessage(m)
        )
      )
    } else {
      merged = pickLongestMessageList([merged, domUsable, apiUsable].filter((m) => m.length > 0))
    }
    const source: "dom" | "api-tree" | "merged" =
      merged.length > Math.max(domUsable.length, apiUsable.length)
        ? "merged"
        : apiUsable.length >= domUsable.length
          ? "api-tree"
          : "dom"
    return { messages: merged, source }
  }

  if (apiUsable.length >= domUsable.length) {
    return {
      messages: insertMissingByTime(apiUsable, domUsable),
      source: "api-tree"
    }
  }

  return {
    messages: insertMissingByTime(domUsable, apiUsable),
    source: "dom"
  }
}

export function parseBestMessagesFromApi(data: ChatGptApiConversation): Message[] {
  const activePath = parseMessagesFromActivePath(data)
  const activeAggressive = parseActivePathAggressive(data)
  const tree = parseMessagesFromConversationTree(data)
  const fromAll = parseAllMessagesFromMapping(data)

  const treeAggressive = fillAssistantGapsFromMapping(
    parseActivePathAggressive(data),
    data
  )
  const activeWithAssistants = fillAssistantGapsFromMapping(
    activeAggressive.length >= activePath.length ? activeAggressive : activePath,
    data
  )

  const candidates: Message[][] = [
    activeAggressive,
    activeWithAssistants,
    treeAggressive,
    tree,
    activePath
  ]

  if (looksIncomplete(tree) || looksIncomplete(activePath) || looksIncomplete(activeAggressive)) {
    candidates.push(
      fillAssistantGapsFromMapping(
        insertMissingByTime(tree, fromAll.filter((m) => m.role === "assistant")),
        data
      )
    )
  }

  const sane = candidates.filter((c) => c.length > 0 && !hasMegaMergedMessage(c))
  let best = pickLongestMessageList(sane.length ? sane : candidates.filter((c) => c.length > 0))

  if (looksIncomplete(best)) {
    const boosted = fillAssistantGapsFromMapping(
      pickLongestMessageList([activeAggressive, tree, activeWithAssistants]),
      data
    )
    if (countRoles(boosted).assistants > countRoles(best).assistants || boosted.length > best.length) {
      best = boosted
    }
  }

  if (hasMegaMergedMessage(best)) {
    best = pickLongestMessageList(
      [activeAggressive, activeWithAssistants, tree].filter((c) => c.length > 0)
    )
  }

  return fillAssistantGapsFromMapping(best, data)
}

export function parseMessagesFromApiResponse(
  data: ChatGptApiConversation
): Message[] {
  return parseBestMessagesFromApi(data)
}

export function countRoles(messages: Message[]): {
  users: number
  assistants: number
} {
  return {
    users: messages.filter((m) => m.role === "user").length,
    assistants: messages.filter((m) => m.role === "assistant").length
  }
}

export function looksIncomplete(messages: Message[]): boolean {
  const { users, assistants } = countRoles(messages)
  if (users >= 2 && assistants === 0) return true
  if (users >= 3 && assistants < Math.max(1, Math.floor(users / 2))) return true
  return false
}

async function fetchJsonInPage(
  conversationId: string | null
): Promise<{ data: ChatGptApiConversation | null; error?: string; fromCache?: boolean }> {
  const id = conversationId ?? (await resolveConversationId())
  if (!id) {
    return { data: null, error: "No conversation id found for this chat." }
  }

  let fresh: ChatGptApiConversation | null = null
  const fetched = await sendToBackground<
    { conversationId: string },
    ChatGptApiConversation | null
  >({
    type: "FETCH_CHATGPT_CONVERSATION",
    payload: { conversationId: id }
  })

  if (fetched.success && fetched.data) {
    fresh = normalizeConversationPayload(fetched.data)
  }

  const cached = await sendToBackground<{ conversationId: string }, PageCachePayload | null>(
    {
      type: "GET_CHATGPT_PAGE_CACHE",
      payload: { conversationId: id }
    }
  )

  let cachedNorm: ChatGptApiConversation | null = null
  if (cached.success && cached.data?.conversation) {
    const idMatch =
      cached.data.conversationId === id || !cached.data.conversationId
    if (idMatch) {
      cachedNorm = normalizeConversationPayload(cached.data.conversation)
    }
  }

  if (fresh && cachedNorm) {
    const useFresh = mappingNodeCount(fresh) >= mappingNodeCount(cachedNorm)
    const picked = useFresh ? fresh : cachedNorm
    if (parseBestMessagesFromApi(picked).length > 0) {
      return { data: picked, fromCache: !useFresh }
    }
  }

  if (fresh && parseBestMessagesFromApi(fresh).length > 0) {
    return { data: fresh, fromCache: false }
  }

  if (cachedNorm && parseBestMessagesFromApi(cachedNorm).length > 0) {
    return { data: cachedNorm, fromCache: true }
  }

  if (fresh) return { data: fresh, fromCache: false }
  if (cachedNorm) return { data: cachedNorm, fromCache: true }

  return { data: null }
}

export async function fetchMessagesFromChatGptApi(
  conversationId: string | null
): Promise<{
  messages: Message[]
  title?: string
  source: "cache" | "api"
  error?: string
} | null> {
  const { data, error, fromCache } = await fetchJsonInPage(conversationId)
  if (!data) return error ? { messages: [], error } : null

  const messages = parseBestMessagesFromApi(data)
  const rawNodes = countRawRoleNodes(data)
  const mappingNodes = mappingNodeCount(data)

  console.info(
    `[AI Switcher] API payload: mappingNodes=${mappingNodes} rawRoles=${rawNodes} parsed=${messages.length} cache=${fromCache ?? false}`
  )

  if (messages.length === 0) {
    if (rawNodes > 0) {
      console.debug(
        `[AI Switcher] ChatGPT API: ${rawNodes} nodes in mapping but none had extractable text (DOM will be used).`
      )
    }
    return { messages: [] }
  }

  if (rawNodes > messages.length + 2) {
    console.debug(
      `[AI Switcher] API mapping has ${rawNodes} role nodes but only ${messages.length} parsed — some replies may use unsupported formats.`
    )
  }

  return {
    messages,
    title: data.title,
    source: "api"
  }
}
