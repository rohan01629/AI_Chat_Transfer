/** Common phrases indicating AI usage limits — monitored via MutationObserver */
export const LIMIT_PATTERNS: RegExp[] = [
  /message limit reached/i,
  /usage cap reached/i,
  /rate limit reached/i,
  /daily limit reached/i,
  /free plan limit reached/i,
  /you've reached your limit/i,
  /limit for today/i,
  /too many requests/i,
  /quota exceeded/i,
  /usage limit/i
]

export function textIndicatesLimit(text: string): boolean {
  return LIMIT_PATTERNS.some((pattern) => pattern.test(text))
}
