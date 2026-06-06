/** Shared ChatGPT DOM scraping (content script + MAIN world hook). */

export interface DomChatMessage {
  id: string
  role: "user" | "assistant"
  content: string
}

const IGNORED_ANCESTOR =
  "form, textarea, input, nav, aside, header, footer, [role='dialog'], #prompt-textarea, [data-testid='prompt-textarea']"

const ROLE_NODE_SELECTORS = [
  '[data-message-author-role="user"]',
  '[data-message-author-role="assistant"]',
  '[data-role="user"]',
  '[data-role="assistant"]',
  '[data-message-author="user"]',
  '[data-message-author="assistant"]',
  ".user-turn",
  ".agent-turn"
]

const TURN_SELECTORS = [
  'section[data-testid^="conversation-turn"]',
  'article[data-testid^="conversation-turn"]',
  '[data-testid^="conversation-turn-"]',
  '[data-testid="conversation-turn"]'
]

function isIgnored(el: Element): boolean {
  return !!el.closest(IGNORED_ANCESTOR)
}

function deepQueryAll(root: ParentNode, selector: string): Element[] {
  const results: Element[] = []

  const walk = (node: ParentNode) => {
    try {
      node.querySelectorAll(selector).forEach((el) => results.push(el))
    } catch {
      /* invalid selector */
    }
    node.querySelectorAll("*").forEach((el) => {
      if (el.shadowRoot) walk(el.shadowRoot)
    })
  }

  walk(root)
  return results
}

function isConversationTurn(el: Element): boolean {
  if (TURN_SELECTORS.some((sel) => el.matches(sel))) return true
  const testId = el.getAttribute("data-testid") ?? ""
  return testId.startsWith("conversation-turn")
}

function compareDocumentOrder(a: Element, b: Element): number {
  const pos = a.compareDocumentPosition(b)
  if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1
  if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1
  return 0
}

function collectConversationTurns(root: ParentNode): Element[] {
  const turns: Element[] = []
  const seen = new Set<Element>()

  for (const selector of TURN_SELECTORS) {
    for (const el of deepQueryAll(root, selector)) {
      if (isIgnored(el)) continue
      if (seen.has(el)) continue
      seen.add(el)
      turns.push(el)
    }
  }

  return turns.sort(compareDocumentOrder)
}

function roleFromElement(el: Element): "user" | "assistant" | null {
  const direct =
    el.getAttribute("data-message-author-role") ??
    el.getAttribute("data-role") ??
    el.getAttribute("data-message-author")

  if (direct === "user" || direct === "assistant") return direct

  if (el.classList.contains("user-turn")) return "user"
  if (el.classList.contains("agent-turn")) return "assistant"

  const nested = el.querySelector(
    "[data-message-author-role], [data-role], [data-message-author]"
  )
  const nestedRole =
    nested?.getAttribute("data-message-author-role") ??
    nested?.getAttribute("data-role") ??
    nested?.getAttribute("data-message-author")

  if (nestedRole === "user" || nestedRole === "assistant") return nestedRole
  return null
}

/** Role for this turn only — ignore markers inside nested child turns. */
function roleInTurn(turn: Element): "user" | "assistant" | null {
  const onTurn = roleFromElement(turn)
  if (onTurn) return onTurn

  for (const selector of ROLE_NODE_SELECTORS) {
    for (const node of deepQueryAll(turn, selector)) {
      if (node === turn) continue

      let parent: Element | null = node.parentElement
      let insideNestedTurn = false
      while (parent && parent !== turn) {
        if (isConversationTurn(parent)) {
          insideNestedTurn = true
          break
        }
        parent = parent.parentElement
      }
      if (insideNestedTurn) continue

      const role = roleFromElement(node)
      if (role) return role
    }
  }

  return null
}

function elementText(el: Element): string {
  const html = el as HTMLElement
  return (html.innerText ?? html.textContent ?? "").trim()
}

function extractContent(container: Element): string {
  const clone = container.cloneNode(true) as Element

  clone
    .querySelectorAll("button, svg, nav, [aria-hidden='true']")
    .forEach((n) => n.remove())

  // Do not pull text from nested conversation turns (prevents mega-merged messages)
  clone.querySelectorAll(TURN_SELECTORS.join(",")).forEach((nested) => {
    if (nested !== clone) nested.remove()
  })

  const markdown =
    clone.querySelector(".markdown.prose") ?? clone.querySelector(".markdown")
  if (markdown) {
    const text = elementText(markdown)
    if (text.length > 1) return text
  }

  const pre =
    clone.querySelector(".whitespace-pre-wrap") ??
    clone.querySelector('[class*="whitespace-pre-wrap"]')
  if (pre) {
    const text = elementText(pre)
    if (text.length > 1) return text
  }

  const text = elementText(clone)
  return text.replace(/\s*(Copy|Regenerate|Edit message)\s*$/gim, "").trim()
}

/** Strict container: conversation turn or immediate message group only (never whole thread). */
function messageContainerFor(node: Element): Element {
  for (const sel of TURN_SELECTORS) {
    const turn = node.closest(sel)
    if (turn && !isIgnored(turn)) return turn
  }

  const group = node.closest("div.group")
  if (group && !isIgnored(group)) {
    const parentTurn = group.parentElement?.closest(TURN_SELECTORS.join(","))
    if (!parentTurn || parentTurn.contains(node)) return group
  }

  return node
}

function parseFromConversationTurns(doc: Document): DomChatMessage[] {
  const root = doc.body ?? doc.documentElement
  const turns = collectConversationTurns(root)
  const messages: DomChatMessage[] = []
  const seenIds = new Set<string>()

  turns.forEach((turn, index) => {
    const role = roleInTurn(turn)
    if (!role) return

    const content = extractContent(turn)
    if (!content || content.length < 2) return

    const msgId =
      turn.getAttribute("data-message-id") ??
      turn.querySelector("[data-message-id]")?.getAttribute("data-message-id") ??
      `turn-${index}-${role}`

    if (seenIds.has(msgId)) return
    seenIds.add(msgId)

    messages.push({ id: msgId, role, content })
  })

  return messages
}

function parseFromRoleNodes(doc: Document): DomChatMessage[] {
  const root = doc.body ?? doc.documentElement
  const containers = new Map<Element, "user" | "assistant">()

  for (const selector of ROLE_NODE_SELECTORS) {
    for (const node of deepQueryAll(root, selector)) {
      if (isIgnored(node)) continue

      const role = roleFromElement(node)
      if (!role) continue

      const container = messageContainerFor(node)
      if (isIgnored(container)) continue

      if (!containers.has(container)) {
        containers.set(container, role)
      }
    }
  }

  const sorted = Array.from(containers.entries()).sort(([a], [b]) =>
    compareDocumentOrder(a, b)
  )

  const messages: DomChatMessage[] = []
  const seenIds = new Set<string>()

  sorted.forEach(([container, role], index) => {
    const content = extractContent(container)
    if (!content || content.length < 2) return

    const msgId =
      container.getAttribute("data-message-id") ??
      container.querySelector("[data-message-id]")?.getAttribute("data-message-id") ??
      `dom-${index}-${role}`

    if (seenIds.has(msgId)) return
    seenIds.add(msgId)

    messages.push({ id: msgId, role, content })
  })

  return messages
}

export function parseChatGptMessagesFromDocument(
  doc: Document = document
): DomChatMessage[] {
  const fromTurns = parseFromConversationTurns(doc)
  if (fromTurns.length > 0) return fromTurns
  return parseFromRoleNodes(doc)
}

/** Merge multiple DOM passes (e.g. after incremental scroll) preserving first-seen order. */
export function mergeDomMessageLists(
  ...lists: DomChatMessage[][]
): DomChatMessage[] {
  const byId = new Map<string, DomChatMessage>()
  const order: string[] = []

  for (const list of lists) {
    for (const msg of list) {
      const prev = byId.get(msg.id)
      if (!prev) {
        order.push(msg.id)
        byId.set(msg.id, msg)
        continue
      }
      if (msg.content.length > prev.content.length) {
        byId.set(msg.id, msg)
      }
    }
  }

  return order.map((id) => byId.get(id)!)
}

export interface ChatScrollSnapshot {
  scrollTop: number
  wasNearBottom: boolean
}

export function captureChatScrollSnapshot(
  doc: Document = document
): ChatScrollSnapshot {
  const scrollRoot = findChatScrollRoot(doc)
  if (!scrollRoot) {
    return { scrollTop: 0, wasNearBottom: true }
  }

  const maxScroll = Math.max(0, scrollRoot.scrollHeight - scrollRoot.clientHeight)
  const wasNearBottom = maxScroll - scrollRoot.scrollTop < 150

  return {
    scrollTop: scrollRoot.scrollTop,
    wasNearBottom
  }
}

function applyScrollTop(doc: Document, scrollTop: number): void {
  const scrollRoot = findChatScrollRoot(doc)
  if (!scrollRoot) return

  const maxScroll = Math.max(0, scrollRoot.scrollHeight - scrollRoot.clientHeight)
  scrollRoot.scrollTop = Math.min(Math.max(0, scrollTop), maxScroll)
  scrollRoot.dispatchEvent(new Event("scroll", { bubbles: true }))
}

/** Put the chat back where the user was — avoids breaking ChatGPT virtual scroll. */
export function restoreChatGptScrollAfterExtract(
  doc: Document = document,
  snapshot?: ChatScrollSnapshot
): void {
  const snap = snapshot ?? captureChatScrollSnapshot(doc)

  if (snap.wasNearBottom) {
    scrollChatGptThreadToBottom(doc)
    return
  }

  applyScrollTop(doc, snap.scrollTop)
}

export function findChatScrollRoot(doc: Document = document): HTMLElement | null {
  const candidates = [
    doc.querySelector('[data-testid="conversation-turns"]')?.parentElement,
    doc.querySelector("main [class*='overflow-y-auto']"),
    doc.querySelector("main [class*='overflow-y-scroll']"),
    doc.querySelector("main div[class*='flex-col'][class*='overflow']"),
    doc.querySelector("main"),
    doc.querySelector("#thread"),
    doc.scrollingElement
  ]

  for (const el of candidates) {
    if (el instanceof HTMLElement && el.scrollHeight > el.clientHeight + 8) {
      return el
    }
  }

  for (const el of candidates) {
    if (el instanceof HTMLElement) return el
  }
  return null
}

/** Scroll one step toward older messages. Returns false when at top. */
export function scrollChatGptThreadStep(doc: Document = document): boolean {
  const scrollRoot = findChatScrollRoot(doc)
  if (scrollRoot && scrollRoot.scrollTop > 4) {
    const prev = scrollRoot.scrollTop
    const step = Math.max(scrollRoot.clientHeight * 0.85, 400)
    scrollRoot.scrollTop = Math.max(0, scrollRoot.scrollTop - step)
    if (scrollRoot.scrollTop < prev) return scrollRoot.scrollTop > 4
  }

  return false
}

export function scrollChatGptThreadToTop(doc: Document = document): void {
  const scrollRoot = findChatScrollRoot(doc)
  if (scrollRoot) scrollRoot.scrollTop = 0
}

/** Scroll to latest messages (used only during extract fallback, not for restore). */
export function scrollChatGptThreadToBottom(doc: Document = document): void {
  const scrollRoot = findChatScrollRoot(doc)
  if (!scrollRoot) return
  scrollRoot.scrollTop = scrollRoot.scrollHeight
  scrollRoot.dispatchEvent(new Event("scroll", { bubbles: true }))
}

export function countChatGptRoleNodes(doc: Document = document): number {
  let n = 0
  for (const selector of ROLE_NODE_SELECTORS) {
    n += deepQueryAll(doc.documentElement, selector).length
  }
  return n
}

export function scrollChatGptThread(doc: Document = document): void {
  scrollChatGptThreadToTop(doc)
  scrollChatGptThreadToBottom(doc)
}
