import { describe, expect, it } from 'vitest'
import { statsEntryId } from './entry-id'
import { DEFAULT_REACTIONS, layoutReactions, topEmojis } from './reactions'
import { applySortToParams, nextSort, sortEntries, sortFromParams } from './sort'
import { formatCount } from './format'

describe('statsEntryId', () => {
  it('drops the chapter so chapters share the Work id', () => {
    expect(statsEntryId({ kind: 'portfolio', category: 'novel', slug: 'w', chapter: '02' })).toBe('portfolio/novel/w')
    expect(statsEntryId({ kind: 'blog', category: 'films', slug: 'her-review' })).toBe('blog/films/her-review')
  })
})

describe('layoutReactions', () => {
  it('puts the three defaults first even at zero, then others by count, marking mine', () => {
    expect(DEFAULT_REACTIONS).toEqual(['👍', '👀', '❤️'])
    expect(layoutReactions([{ emoji: '🎬', n: 2 }], ['❤️']).shown.map((r) => [r.emoji, r.n, r.mine])).toEqual([
      ['👍', 0, false],
      ['👀', 0, false],
      ['❤️', 0, true],
      ['🎬', 2, false],
    ])
  })

  it('orders extra emoji by count, highest first', () => {
    const { shown } = layoutReactions([{ emoji: '🎬', n: 1 }, { emoji: '🔥', n: 4 }, { emoji: '👍', n: 9 }], [])
    expect(shown.map((r) => r.emoji)).toEqual(['👍', '👀', '❤️', '🔥', '🎬'])
  })

  it('shows 8 and hides the rest', () => {
    const extra = ['🎬', '🔥', '😂', '🥲', '🙏', '💯', '🎉'].map((emoji, i) => ({ emoji, n: 10 - i }))
    const { shown, hidden } = layoutReactions(extra, [])
    expect(shown).toHaveLength(8)
    expect(hidden.map((r) => r.emoji)).toEqual(['💯', '🎉'])
  })

  it('shows a reaction of mine even when the server has not counted it', () => {
    expect(layoutReactions([], ['🎬']).shown.map((r) => [r.emoji, r.mine])).toContainEqual(['🎬', true])
  })
})

describe('topEmojis', () => {
  it('returns the most used emoji with a count above zero', () => {
    expect(topEmojis([{ emoji: '👍', n: 1 }, { emoji: '❤️', n: 5 }, { emoji: '👀', n: 0 }])).toEqual(['❤️', '👍'])
  })
})

describe('sort', () => {
  it('cycles newest → views → reactions → newest', () => {
    expect([nextSort('newest'), nextSort('views'), nextSort('reactions')]).toEqual(['views', 'reactions', 'newest'])
  })

  it('reads the url and ignores unknown values', () => {
    expect(sortFromParams(new URLSearchParams('sort=views'))).toBe('views')
    expect(sortFromParams(new URLSearchParams('sort=reactions'))).toBe('reactions')
    expect(sortFromParams(new URLSearchParams('sort=bogus'))).toBe('newest')
    expect(sortFromParams(new URLSearchParams(''))).toBe('newest')
  })

  it('writes the url, leaving newest out and keeping other params', () => {
    const p = new URLSearchParams('group=film&category=x')
    applySortToParams(p, 'views')
    expect(p.toString()).toBe('group=film&category=x&sort=views')
    applySortToParams(p, 'newest')
    expect(p.toString()).toBe('group=film&category=x')
  })

  const items = [
    { id: 'a', date: '2026-01-01' },
    { id: 'b', date: '2026-03-01' },
    { id: 'c', date: '2026-02-01' },
    { id: 'd', date: '2026-04-01' },
  ]
  const totals = { a: { views: 5, reactions: 0 }, b: { views: 5, reactions: 2 }, c: { views: 9, reactions: 1 } }
  const run = (key: 'newest' | 'views' | 'reactions', t: typeof totals | null) =>
    sortEntries(items, key, t, (x) => x.id, (x) => x.date).map((x) => x.id)

  it('sorts by views, ties newest first, missing entries as zero', () => {
    expect(run('views', totals)).toEqual(['c', 'b', 'a', 'd'])
  })

  it('sorts by reactions', () => {
    expect(run('reactions', totals)).toEqual(['b', 'c', 'd', 'a'])
  })

  it('breaks ties by real date, even when the front matter is not zero-padded', () => {
    const loose = [
      { id: 'feb', date: '2026-2-5' },
      { id: 'nov', date: '2026-11-24' },
    ]
    expect(sortEntries(loose, 'views', {}, (x) => x.id, (x) => x.date).map((x) => x.id)).toEqual(['nov', 'feb'])
  })

  it('keeps the original order for newest or without totals', () => {
    expect(run('newest', totals)).toEqual(['a', 'b', 'c', 'd'])
    expect(run('views', null)).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('formatCount', () => {
  it('uses full numbers below 10,000 and compact ones above', () => {
    expect(formatCount(1234, 'en')).toBe('1,234')
    expect(formatCount(1234, 'zh')).toBe('1,234')
    expect(formatCount(12345, 'zh')).toBe('1.2万')
    expect(formatCount(12345, 'en')).toBe('12.3K')
  })
})
