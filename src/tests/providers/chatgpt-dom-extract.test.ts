import { describe, expect, it } from "vitest"

import { parseChatGptMessagesFromDocument } from "~/providers/chatgpt/dom-extract"

describe("chatgpt dom extract", () => {
  it("reads user and assistant turns from role attributes", () => {
    document.body.innerHTML = `
      <main>
        <article data-testid="conversation-turn-1">
          <div data-message-author-role="user">
            <div class="whitespace-pre-wrap">Hello Live+</div>
          </div>
        </article>
        <article data-testid="conversation-turn-2">
          <div data-message-author-role="assistant">
            <div class="markdown"><p>Hi, I can help with Live+.</p></div>
          </div>
        </article>
      </main>
    `

    const messages = parseChatGptMessagesFromDocument(document)
    expect(messages).toHaveLength(2)
    expect(messages[0]?.role).toBe("user")
    expect(messages[0]?.content).toContain("Hello Live+")
    expect(messages[1]?.role).toBe("assistant")
    expect(messages[1]?.content).toContain("help with Live+")
  })

  it("parses one message per conversation-turn without merging nested turns", () => {
    const longAssistant = "A".repeat(500)
    const longUser = "B".repeat(400)

    document.body.innerHTML = `
      <main>
        <article data-testid="conversation-turn-1">
          <div data-message-author-role="assistant">
            <div class="markdown"><p>${longAssistant}</p></div>
          </div>
        </article>
        <article data-testid="conversation-turn-2">
          <div data-message-author-role="user">
            <div class="whitespace-pre-wrap">${longUser}</div>
          </div>
        </article>
        <article data-testid="conversation-turn-3">
          <div data-message-author-role="assistant">
            <div class="markdown"><p>Short reply</p></div>
          </div>
        </article>
      </main>
    `

    const messages = parseChatGptMessagesFromDocument(document)
    expect(messages).toHaveLength(3)
    expect(messages[0]?.role).toBe("assistant")
    expect(messages[0]?.content.length).toBeLessThan(600)
    expect(messages[0]?.content).not.toContain(longUser)
    expect(messages[1]?.role).toBe("user")
    expect(messages[1]?.content).toContain(longUser.slice(0, 40))
    expect(messages[2]?.content).toBe("Short reply")
  })
})
