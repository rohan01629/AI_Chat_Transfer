/** Generate a stable-enough unique id for messages and conversations */
export function generateId(prefix = "id"): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`
}
