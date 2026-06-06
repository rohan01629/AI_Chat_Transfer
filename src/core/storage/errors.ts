export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly recoverable = true
  ) {
    super(message)
    this.name = "AppError"
  }
}

export const ErrorCodes = {
  EXTRACTION_FAILED: "EXTRACTION_FAILED",
  INJECTION_FAILED: "INJECTION_FAILED",
  PROVIDER_UNAVAILABLE: "PROVIDER_UNAVAILABLE",
  STORAGE_FAILED: "STORAGE_FAILED",
  NO_ACTIVE_PROVIDER: "NO_ACTIVE_PROVIDER",
  DOM_CHANGED: "DOM_CHANGED",
  UNKNOWN: "UNKNOWN"
} as const

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes]

export function toAppError(error: unknown, code: ErrorCode = ErrorCodes.UNKNOWN): AppError {
  if (error instanceof AppError) return error
  const message = error instanceof Error ? error.message : String(error)
  return new AppError(message, code)
}

export function getFriendlyErrorMessage(error: unknown): string {
  if (error instanceof AppError) {
    switch (error.code) {
      case ErrorCodes.EXTRACTION_FAILED:
        return error.message || "Could not read messages from this page. Try refreshing the chat page."
      case ErrorCodes.INJECTION_FAILED:
        return "Could not paste the conversation into the chat box. Please paste manually from history."
      case ErrorCodes.PROVIDER_UNAVAILABLE:
        return "This AI platform is not available on the current page."
      case ErrorCodes.NO_ACTIVE_PROVIDER:
        return "Open ChatGPT, Gemini, or Claude to use this extension."
      case ErrorCodes.DOM_CHANGED:
        return "The page structure changed. Please refresh and try again."
      default:
        return error.message
    }
  }
  return "Something went wrong. Please try again."
}
