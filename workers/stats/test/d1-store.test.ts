import { beforeEach, describe, expect, it } from 'vitest'
import { d1Store } from '../src/d1-store'
import type { D1Like, StatsStore } from '../src/store'
import { isEmoji, isEntryId, isVisitor, previousDay, utcDay } from '../src/rules'
import { sqliteD1 } from './sqlite-d1'

const E = 'blog/films/her'
const F = 'portfolio/novel/w'
const V1 = '11111111-1111-4111-8111-111111111111'
const V2 = '22222222-2222-4222-8222-222222222222'
const V3 = '33333333-3333-4333-8333-333333333333'
const IP = 'a'.repeat(64)
const D = '2026-12-12'
const T = Date.UTC(2026, 11, 12, 12)
const MIN = 60_000

let db: D1Like
let s: StatsStore
beforeEach(() => {
  db = sqliteD1()
  s = d1Store(db)
})

const count = async (sql: string) =>
  ((await db.prepare(sql).first<{ c: number }>())?.c ?? 0)

describe('d1Store', () => {
  it('counts a visitor again 30 minutes after their last counted view, with no daily cap', async () => {
    expect(await s.view(E, V1, T)).toBe(1)
    expect(await s.view(E, V1, T + 29 * MIN)).toBe(1)
    expect(await s.view(E, V2, T + 29 * MIN)).toBe(2)
    expect(await s.view(E, V1, T + 30 * MIN)).toBe(3)
    // The window runs from the last counted view, not the last attempt.
    expect(await s.view(E, V1, T + 59 * MIN)).toBe(3)
    expect(await s.view(E, V1, T + 60 * MIN)).toBe(4)
    for (let i = 3; i <= 10; i++) await s.view(E, V1, T + i * 30 * MIN)
    expect((await s.stats(E)).views).toBe(12)
    expect(await s.view(F, V1, T + 60 * MIN)).toBe(1)
  })

  it('keeps one reaction per visitor per emoji and removes it on off', async () => {
    await s.react(E, '👍', V1, true, 1)
    await s.react(E, '👍', V1, true, 2)
    await s.react(E, '👍', V2, true, 3)
    await s.react(E, '🎬', V1, true, 4)
    // Equal counts fall back to code point order: 🎬 (U+1F3AC) before 👍 (U+1F44D).
    expect(await s.react(E, '👍', V1, false, 5)).toEqual([
      { emoji: '🎬', n: 1 },
      { emoji: '👍', n: 1 },
    ])
  })

  it('turning off a reaction that was never on changes nothing', async () => {
    expect(await s.react(E, '❤️', V1, false, 1)).toEqual([])
  })

  it('stats returns views and reactions sorted by count', async () => {
    await s.react(E, '👍', V1, true, 1)
    await s.react(E, '❤️', V1, true, 2)
    await s.react(E, '❤️', V2, true, 3)
    for (let i = 0; i < 5; i++) await s.view(E, V1, T + i * 30 * MIN)
    expect(await s.stats(E)).toEqual({
      views: 5,
      reactions: [
        { emoji: '❤️', n: 2 },
        { emoji: '👍', n: 1 },
      ],
    })
  })

  it('stats of an unknown entry is empty', async () => {
    expect(await s.stats(E)).toEqual({ views: 0, reactions: [] })
  })

  it('totals sums all reactions per entry and includes entries with only views', async () => {
    await s.view(E, V1, T)
    await s.view(E, V2, T)
    await s.view(E, V3, T)
    await s.react(E, '👍', V1, true, 1)
    await s.react(E, '🎬', V2, true, 2)
    await s.view(F, V1, T)
    expect(await s.totals()).toEqual({
      [E]: { views: 3, reactions: 2 },
      [F]: { views: 1, reactions: 0 },
    })
  })

  it('totals includes entries with only reactions', async () => {
    await s.react(F, '👀', V1, true, 1)
    expect(await s.totals()).toEqual({ [F]: { views: 0, reactions: 1 } })
  })

  it('spend allows 20 reactions per ip per entry per day', async () => {
    for (let i = 0; i < 20; i++) expect(await s.spend(IP, 'reaction', E, D)).toBe(true)
    expect(await s.spend(IP, 'reaction', E, D)).toBe(false)
    expect(await s.spend(IP, 'reaction', F, D)).toBe(true)
    expect(await s.spend(IP, 'reaction', E, '2026-12-13')).toBe(true)
  })

  it('spend keeps views and reactions in separate budgets', async () => {
    for (let i = 0; i < 20; i++) await s.spend(IP, 'reaction', E, D)
    for (let i = 0; i < 200; i++) expect(await s.spend(IP, 'view', E, D)).toBe(true)
    expect(await s.spend(IP, 'view', E, D)).toBe(false)
    expect(await s.spend(IP, 'reaction', E, D)).toBe(false)
  })

  it('spend holds the limit when requests arrive at the same time', async () => {
    const results = await Promise.all(Array.from({ length: 25 }, () => s.spend(IP, 'reaction', E, D)))
    expect(results.filter(Boolean)).toHaveLength(20)
  })

  it('spend allows 300 reactions per ip per day across entries', async () => {
    for (let k = 0; k < 15; k++) {
      for (let i = 0; i < 20; i++) expect(await s.spend(IP, 'reaction', `blog/x/e${k}`, D)).toBe(true)
    }
    expect(await s.spend(IP, 'reaction', 'blog/x/e15', D)).toBe(false)
    expect(await s.spend(IP, 'view', 'blog/x/e15', D)).toBe(true)
    expect(await s.spend('b'.repeat(64), 'reaction', 'blog/x/e15', D)).toBe(true)
  })

  it('spend allows 2000 views per ip per day across entries', async () => {
    for (let k = 0; k < 10; k++) {
      for (let i = 0; i < 200; i++) await s.spend(IP, 'view', `blog/x/e${k}`, D)
    }
    expect(await count('SELECT SUM(n) AS c FROM ip_writes')).toBe(2000)
    expect(await s.spend(IP, 'view', 'blog/x/e10', D)).toBe(false)
  })

  it('prune drops views past the window and ip writes older than yesterday', async () => {
    await s.view(E, V1, T - 31 * MIN)
    await s.view(E, V2, T - 10 * MIN)
    for (const day of ['2026-12-10', '2026-12-11', D]) await s.spend(IP, 'view', E, day)
    await s.prune(T)
    expect(await count('SELECT COUNT(*) AS c FROM last_views')).toBe(1)
    expect(await count("SELECT COUNT(*) AS c FROM ip_writes WHERE day < '2026-12-11'")).toBe(0)
    expect(await count('SELECT COUNT(*) AS c FROM ip_writes')).toBe(2)
    expect((await s.stats(E)).views).toBe(2)
    // V2 is still inside its window after the prune.
    expect(await s.view(E, V2, T)).toBe(2)
  })
})

describe('rules', () => {
  it('accepts exactly one RGI emoji', () => {
    for (const e of ['👍', '❤️', '👨‍👩‍👧', '🇨🇦']) expect(isEmoji(e)).toBe(true)
    for (const e of ['❤', 'a', '👍👍', '', 42]) expect(isEmoji(e)).toBe(false)
  })

  it('accepts section/category/slug entry ids', () => {
    expect(isEntryId('blog/films/her-review')).toBe(true)
    for (const e of ['blog/films', 'other/x/y', 'blog/films/a b', 7]) expect(isEntryId(e)).toBe(false)
  })

  it('accepts lowercase uuid v4 visitors', () => {
    expect(isVisitor(V1)).toBe(true)
    expect(isVisitor('aaaaaaaa-1111-4111-8111-111111111111')).toBe(true)
    expect(isVisitor('AAAAAAAA-1111-4111-8111-111111111111')).toBe(false)
    expect(isVisitor('11111111-1111-1111-1111-111111111111')).toBe(false)
  })

  it('computes utc days', () => {
    expect(utcDay(Date.UTC(2026, 11, 12, 23, 59))).toBe('2026-12-12')
    expect(previousDay('2026-03-01')).toBe('2026-02-28')
  })
})
