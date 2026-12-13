import type { ReactionCount } from './client'

export const DEFAULT_REACTIONS = ['👍', '👀', '❤️'] as const
export type DefaultReaction = (typeof DEFAULT_REACTIONS)[number]

export interface ShownReaction {
  emoji: string
  n: number
  mine: boolean
}

/**
 * The bar's order: the three defaults always first, then every other emoji by count (highest
 * first, ties in code point order). Anything past `max` goes behind "+N".
 */
export function layoutReactions(
  counts: ReactionCount[],
  mine: readonly string[],
  max = 8,
): { shown: ShownReaction[]; hidden: ShownReaction[] } {
  const byEmoji = new Map(counts.map((c) => [c.emoji, c.n]))
  for (const e of mine) if (!byEmoji.has(e)) byEmoji.set(e, 0)
  const defaults: readonly string[] = DEFAULT_REACTIONS
  const others = [...byEmoji.keys()]
    .filter((e) => !defaults.includes(e))
    .sort((a, b) => byEmoji.get(b)! - byEmoji.get(a)! || (a < b ? -1 : a > b ? 1 : 0))
  const all = [...defaults, ...others].map((emoji) => ({
    emoji,
    n: byEmoji.get(emoji) ?? 0,
    mine: mine.includes(emoji),
  }))
  return { shown: all.slice(0, max), hidden: all.slice(max) }
}

/** The `k` most used emoji with at least one reaction, for the summary under the title. */
export function topEmojis(counts: ReactionCount[], k = 3): string[] {
  return counts
    .filter((c) => c.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, k)
    .map((c) => c.emoji)
}
