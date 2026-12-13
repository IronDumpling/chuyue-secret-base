/** Writes one hashed IP may make per UTC day, per Entry and in total; views and reactions apart. */
export const LIMITS = {
  view: { perEntry: 200, perDay: 2000 },
  reaction: { perEntry: 20, perDay: 300 },
} as const
export type WriteKind = keyof typeof LIMITS

/** A Visitor's View of an Entry counts again this long after their last counted View of it. */
export const VIEW_WINDOW_MS = 30 * 60_000

const ENTRY_ID = /^(blog|portfolio)\/[a-z0-9-]+\/[^/\s]{1,120}$/
const VISITOR = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const ONE_EMOJI = new RegExp('^\\p{RGI_Emoji}$', 'v')

export function isEntryId(v: unknown): v is string {
  return typeof v === 'string' && ENTRY_ID.test(v)
}

export function isEmoji(v: unknown): v is string {
  return typeof v === 'string' && ONE_EMOJI.test(v)
}

export function isVisitor(v: unknown): v is string {
  return typeof v === 'string' && VISITOR.test(v)
}

export function utcDay(now: number): string {
  return new Date(now).toISOString().slice(0, 10)
}

export function previousDay(day: string): string {
  return utcDay(Date.parse(`${day}T00:00:00Z`) - 86_400_000)
}
