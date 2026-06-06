import { describe, expect, it } from "vitest"

import { textIndicatesLimit } from "~/utils/limit-patterns"

describe("limit-patterns", () => {
  it("detects message limit phrases", () => {
    expect(textIndicatesLimit("You have reached your message limit reached today.")).toBe(
      true
    )
  })

  it("detects rate limit", () => {
    expect(textIndicatesLimit("Rate limit reached. Try again later.")).toBe(true)
  })

  it("ignores normal conversation text", () => {
    expect(textIndicatesLimit("Here is your summary of the project.")).toBe(false)
  })
})
