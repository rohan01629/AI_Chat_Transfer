import { describe, expect, it } from "vitest"

import {
  getConversationIdFromUrl,
  fillAssistantGapsFromMapping,
  hasMegaMergedMessage,
  maxConsecutiveUsers,
  normalizeConversationPayload,
  parseAllMessagesFromMapping,
  parseBestMessagesFromApi,
  parseMessagesFromApiResponse,
  parseMessagesFromConversationTree,
  mergeExtractionResults,
  pickExtractionResult
} from "~/providers/chatgpt/api-extract"
import type { Message } from "~/types"

describe("chatgpt api extract", () => {
  it("parses conversation id from url", () => {
    const id = getConversationIdFromUrl(
      "https://chatgpt.com/c/11111111-2222-3333-4444-555555555555"
    )
    expect(id).toBe("11111111-2222-3333-4444-555555555555")
  })

  it("builds messages along active branch", () => {
    const data = {
      current_node: "n3",
      mapping: {
        n1: { id: "n1", parent: null, children: ["n2"], message: null },
        n2: {
          id: "n2",
          parent: "n1",
          children: ["n3"],
          message: {
            author: { role: "user" },
            content: { parts: ["Hello"] },
            create_time: 1000
          }
        },
        n3: {
          id: "n3",
          parent: "n2",
          children: [],
          message: {
            author: { role: "assistant" },
            content: { parts: ["Hi there"] },
            create_time: 1001
          }
        }
      }
    }

    const messages = parseMessagesFromApiResponse(data)
    expect(messages).toHaveLength(2)
    expect(messages[0]?.role).toBe("user")
    expect(messages[1]?.role).toBe("assistant")
  })

  it("includes assistant messages on sibling branches (full mapping)", () => {
    // Active path: u1 -> u2 -> u3 -> u4 -> u5 -> u6 -> a6 (6 users, 1 assistant on chain)
    // Sibling: a1 is child of u1 but NOT on path to u6 — UI still shows a1 between u1 and u2
    const data = {
      current_node: "a6",
      mapping: {
        root: { id: "root", parent: null, children: ["u1"], message: null },
        u1: {
          id: "u1",
          parent: "root",
          children: ["a1", "u2"],
          message: {
            id: "m-u1",
            author: { role: "user" },
            content: { parts: ["Question 1"] },
            create_time: 1
          }
        },
        a1: {
          id: "a1",
          parent: "u1",
          children: [],
          message: {
            id: "m-a1",
            author: { role: "assistant" },
            content: { parts: ["Answer 1"] },
            create_time: 2
          }
        },
        u2: {
          id: "u2",
          parent: "u1",
          children: ["a2"],
          message: {
            id: "m-u2",
            author: { role: "user" },
            content: { parts: ["Question 2"] },
            create_time: 3
          }
        },
        a2: {
          id: "a2",
          parent: "u2",
          children: ["u3"],
          message: {
            id: "m-a2",
            author: { role: "assistant" },
            content: { parts: ["Answer 2"] },
            create_time: 4
          }
        },
        u3: {
          id: "u3",
          parent: "a2",
          children: ["a6"],
          message: {
            id: "m-u3",
            author: { role: "user" },
            content: { parts: ["Question 3"] },
            create_time: 5
          }
        },
        a6: {
          id: "a6",
          parent: "u3",
          children: [],
          message: {
            id: "m-a6",
            author: { role: "assistant" },
            content: { parts: ["Answer 3 combined"] },
            create_time: 6
          }
        }
      }
    }

    const messages = parseMessagesFromConversationTree(data)
    expect(messages.map((m) => m.role)).toEqual([
      "user",
      "assistant",
      "user",
      "assistant",
      "user",
      "assistant"
    ])
    expect(messages[1]?.content).toBe("Answer 1")
  })

  it("prefers tree walk when create_time order would stack users first", () => {
    const data = {
      current_node: "a2",
      mapping: {
        root: { id: "root", parent: null, children: ["u1"], message: null },
        u1: {
          id: "u1",
          parent: "root",
          children: ["a1", "u2"],
          message: {
            author: { role: "user" },
            content: { parts: ["Question 1"] },
            create_time: 100
          }
        },
        a1: {
          id: "a1",
          parent: "u1",
          children: [],
          message: {
            author: { role: "assistant" },
            content: { parts: ["Answer 1"] },
            create_time: 50
          }
        },
        u2: {
          id: "u2",
          parent: "u1",
          children: ["a2"],
          message: {
            author: { role: "user" },
            content: { parts: ["Question 2"] },
            create_time: 10
          }
        },
        a2: {
          id: "a2",
          parent: "u2",
          children: [],
          message: {
            author: { role: "assistant" },
            content: { parts: ["Answer 2"] },
            create_time: 200
          }
        }
      }
    }

    const byTime = parseAllMessagesFromMapping(data)
    expect(byTime.map((m) => m.content)).toEqual([
      "Question 2",
      "Answer 1",
      "Question 1",
      "Answer 2"
    ])
    const best = parseBestMessagesFromApi(data)
    expect(best).not.toEqual(byTime)
    expect(best.map((m) => m.content)).toEqual([
      "Question 1",
      "Answer 1",
      "Question 2",
      "Answer 2"
    ])
    expect(maxConsecutiveUsers(best)).toBe(1)
  })

  it("merges DOM assistants into incomplete API thread", () => {
    const api: Message[] = Array.from({ length: 9 }, (_, i) => ({
      id: `u${i}`,
      role: "user",
      content: `User question ${i}`
    })).concat(
      Array.from({ length: 3 }, (_, i) => ({
        id: `a${i}`,
        role: "assistant" as const,
        content: `Assistant block ${i}`
      }))
    )

    const dom: Message[] = []
    for (let i = 0; i < 9; i++) {
      dom.push({ id: `du${i}`, role: "user", content: `User question ${i}` })
      dom.push({ id: `da${i}`, role: "assistant", content: `Assistant reply ${i}` })
    }

    const merged = mergeExtractionResults(dom, api)
    expect(merged.filter((m) => m.role === "assistant").length).toBeGreaterThan(3)
    expect(merged.length).toBeGreaterThan(12)
  })

  it("parses multimodal and tool-role messages", () => {
    const data = {
      current_node: "a1",
      mapping: {
        root: { id: "root", parent: null, children: ["u1"], message: null },
        u1: {
          id: "u1",
          parent: "root",
          children: ["a1"],
          message: {
            author: { role: "user" },
            content: {
              content_type: "multimodal_text",
              parts: [
                { content_type: "text", text: "See screenshot" },
                { content_type: "image_asset_pointer", asset_pointer: "x" }
              ]
            },
            create_time: 1
          }
        },
        a1: {
          id: "a1",
          parent: "u1",
          children: [],
          message: {
            role: "tool",
            content: {
              content_type: "text",
              parts: [{ text: "Tool output here" }]
            },
            create_time: 2
          }
        }
      }
    }

    const messages = parseMessagesFromApiResponse(data)
    expect(messages).toHaveLength(2)
    expect(messages[0]?.content).toContain("See screenshot")
    expect(messages[0]?.content).toContain("[Image")
    expect(messages[1]?.role).toBe("assistant")
    expect(messages[1]?.content).toBe("Tool output here")
  })

  it("unwraps nested conversation payloads", () => {
    const inner = {
      current_node: "a1",
      mapping: {
        root: { id: "root", parent: null, children: ["u1"], message: null },
        u1: {
          id: "u1",
          parent: "root",
          children: ["a1"],
          message: {
            author: { role: "user" },
            content: { parts: ["Hi"] },
            create_time: 1
          }
        },
        a1: {
          id: "a1",
          parent: "u1",
          children: [],
          message: {
            author: { role: "assistant" },
            content: { parts: ["Hello"] },
            create_time: 2
          }
        }
      }
    }

    const normalized = normalizeConversationPayload({ conversation: inner })
    expect(normalized?.mapping).toBeTruthy()
    expect(parseBestMessagesFromApi(normalized!)).toHaveLength(2)
  })

  it("prefers API when it has more messages than virtualized DOM", () => {
    const dom: Message[] = [
      { id: "1", role: "user", content: "Q1" },
      { id: "2", role: "assistant", content: "A1" },
      { id: "3", role: "user", content: "Q2" }
    ]
    const api: Message[] = [
      ...dom,
      { id: "4", role: "assistant", content: "A2" },
      { id: "5", role: "user", content: "Q3" },
      { id: "6", role: "assistant", content: "A3" },
      { id: "7", role: "user", content: "Q4" },
      { id: "8", role: "assistant", content: "A4" }
    ]

    const result = pickExtractionResult(dom, api)
    expect(result.messages.length).toBeGreaterThanOrEqual(8)
    expect(result.source === "api-tree" || result.source === "merged").toBe(true)
  })

  it("detects mega-merged API lists and avoids using them alone", () => {
    const megaContent = "X".repeat(12000)
    const api: Message[] = [
      { id: "mega", role: "assistant", content: megaContent },
      { id: "u1", role: "user", content: "Q1" },
      { id: "u2", role: "user", content: "Q2" },
      { id: "u3", role: "user", content: "Q3" }
    ]
    expect(hasMegaMergedMessage(api)).toBe(true)

    const dom: Message[] = [
      { id: "u1", role: "user", content: "Q1" },
      { id: "a1", role: "assistant", content: "A1" },
      { id: "u2", role: "user", content: "Q2" },
      { id: "a2", role: "assistant", content: "A2" }
    ]

    const result = pickExtractionResult(dom, api)
    expect(hasMegaMergedMessage(result.messages)).toBe(false)
    expect(result.messages.filter((m) => m.role === "assistant").length).toBeGreaterThanOrEqual(2)
  })

  it("fills assistant gaps between consecutive user messages", () => {
    const data = {
      current_node: "a2",
      mapping: {
        root: { id: "root", parent: null, children: ["u1"], message: null },
        u1: {
          id: "u1",
          parent: "root",
          children: ["a1"],
          message: {
            id: "m-u1",
            author: { role: "user" },
            content: { parts: ["Q1"] },
            create_time: 1
          }
        },
        a1: {
          id: "a1",
          parent: "u1",
          children: ["u2"],
          message: {
            id: "m-a1",
            author: { role: "assistant" },
            content: { parts: ["A1"] },
            create_time: 2
          }
        },
        u2: {
          id: "u2",
          parent: "a1",
          children: ["a2"],
          message: {
            id: "m-u2",
            author: { role: "user" },
            content: { parts: ["Q2"] },
            create_time: 3
          }
        },
        a2: {
          id: "a2",
          parent: "u2",
          children: [],
          message: {
            id: "m-a2",
            author: { role: "assistant" },
            content: { parts: ["A2"] },
            create_time: 4
          }
        }
      }
    }

    const broken: Message[] = [
      { id: "m-u1", role: "user", content: "Q1" },
      { id: "m-u2", role: "user", content: "Q2" },
      { id: "m-a2", role: "assistant", content: "A2" }
    ]

    const fixed = fillAssistantGapsFromMapping(broken, data)
    expect(fixed.map((m) => m.content)).toEqual(["Q1", "A1", "Q2", "A2"])
  })

  it("does not prefer full-mapping dump over tree walk", () => {
    const data = {
      current_node: "a2",
      mapping: {
        root: { id: "root", parent: null, children: ["u1"], message: null },
        u1: {
          id: "u1",
          parent: "root",
          children: ["a1", "u2"],
          message: {
            author: { role: "user" },
            content: { parts: ["Question 1"] },
            create_time: 100
          }
        },
        a1: {
          id: "a1",
          parent: "u1",
          children: [],
          message: {
            author: { role: "assistant" },
            content: { parts: ["Answer 1"] },
            create_time: 50
          }
        },
        u2: {
          id: "u2",
          parent: "u1",
          children: ["a2"],
          message: {
            author: { role: "user" },
            content: { parts: ["Question 2"] },
            create_time: 10
          }
        },
        a2: {
          id: "a2",
          parent: "u2",
          children: [],
          message: {
            author: { role: "assistant" },
            content: { parts: ["Answer 2"] },
            create_time: 200
          }
        }
      }
    }

    const best = parseBestMessagesFromApi(data)
    expect(best.map((m) => m.content)).toEqual([
      "Question 1",
      "Answer 1",
      "Question 2",
      "Answer 2"
    ])
    expect(hasMegaMergedMessage(best)).toBe(false)
  })
})
