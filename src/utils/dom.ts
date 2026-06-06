/** Wait for an element matching selector to appear in the DOM */
export function waitForElement(
  selector: string,
  timeoutMs = 15000,
  root: ParentNode = document
): Promise<Element> {
  return new Promise((resolve, reject) => {
    const existing = root.querySelector(selector)
    if (existing) {
      resolve(existing)
      return
    }

    const observer = new MutationObserver(() => {
      const el = root.querySelector(selector)
      if (el) {
        observer.disconnect()
        clearTimeout(timer)
        resolve(el)
      }
    })

    observer.observe(root === document ? document.body : (root as Element), {
      childList: true,
      subtree: true
    })

    const timer = setTimeout(() => {
      observer.disconnect()
      reject(new Error(`Element not found: ${selector}`))
    }, timeoutMs)
  })
}

/** Delay helper for injection retries */
export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Set text in a contenteditable or textarea and dispatch input events */
export function setInputValue(element: HTMLElement, value: string): void {
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) {
    const nativeSetter = Object.getOwnPropertyDescriptor(
      element instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype,
      "value"
    )?.set
    nativeSetter?.call(element, value)
    element.dispatchEvent(new Event("input", { bubbles: true }))
    element.dispatchEvent(new Event("change", { bubbles: true }))
    return
  }

  if (element.isContentEditable) {
    element.focus()
    element.innerHTML = ""
    element.textContent = value
    element.dispatchEvent(new InputEvent("beforeinput", { bubbles: true, data: value }))
    element.dispatchEvent(new InputEvent("input", { bubbles: true, data: value }))
    element.dispatchEvent(new Event("change", { bubbles: true }))
    return
  }

  // Rich text inside shadow DOM hosts (e.g. Gemini rich-textarea)
  const editable = element.querySelector?.('[contenteditable="true"]') as HTMLElement | null
  if (editable) {
    setInputValue(editable, value)
  }
}

/** Click element safely with optional scroll into view */
export function safeClick(element: Element | null): boolean {
  if (!element || !(element instanceof HTMLElement)) return false
  element.scrollIntoView({ block: "center", behavior: "smooth" })
  element.click()
  return true
}
