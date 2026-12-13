'use client'

import { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import {
  fetchStats,
  getVisitor,
  markViewed,
  postReaction,
  postView,
  readMine,
  statsEnabled,
  viewedToday,
  writeMine,
} from '@/lib/stats/client'

/** Visible time before a visit counts as a view. */
const VIEW_AFTER_MS = 3000

type Counts = { emoji: string; n: number }[]

export interface EntryStatsValue {
  ready: boolean
  views: number
  counts: Counts
  mine: string[]
  /** False without a visitor id (storage blocked): numbers only. */
  canReact: boolean
  toggle(emoji: string): void
  /** From the picker: turns an emoji on if it is not on already; never turns one off. */
  pick(emoji: string): void
  /** 'limit' once the daily write limit is reached; the bar words it. */
  notice: 'limit' | null
}

const Ctx = createContext<EntryStatsValue | null>(null)

/** null means show nothing: stats are off, still loading, or unreachable. */
export function useEntryStats(): EntryStatsValue | null {
  return useContext(Ctx)
}

// What the server last confirmed and what the reader wants now. The screen shows the wish; one
// request is in flight at a time, and when it returns the next unconfirmed wish is sent, so quick
// taps end in the last state without racing each other.
interface Sync {
  server: Counts
  confirmed: Set<string>
  desired: Set<string>
  busy: boolean
}

export function EntryStatsProvider({ entry, children }: { entry: string; children: ReactNode }) {
  const [loaded, setLoaded] = useState<{ views: number } | null>(null)
  const [canReact, setCanReact] = useState(false)
  const [notice, setNotice] = useState<'limit' | null>(null)
  const [, rerender] = useReducer((x: number) => x + 1, 0)
  const sync = useRef<Sync>({ server: [], confirmed: new Set(), desired: new Set(), busy: false })

  useEffect(() => {
    if (!statsEnabled) return
    let live = true
    const mine = readMine(entry)
    setCanReact(getVisitor() !== null)
    fetchStats(entry).then((stats) => {
      if (!live || !stats) return
      sync.current = { server: stats.reactions, confirmed: new Set(mine), desired: new Set(mine), busy: false }
      setLoaded({ views: stats.views })
    })
    return () => {
      live = false
    }
  }, [entry])

  // Count the view once the page has been visible for VIEW_AFTER_MS in total.
  const ready = loaded !== null
  useEffect(() => {
    if (!ready || !canReact || viewedToday(entry)) return
    let left = VIEW_AFTER_MS
    let startedAt = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let done = false
    const start = () => {
      if (done || timer !== undefined || document.visibilityState !== 'visible') return
      startedAt = Date.now()
      timer = setTimeout(() => {
        done = true
        timer = undefined
        postView(entry).then((r) => {
          if (!r.ok) return
          markViewed(entry)
          setLoaded({ views: r.data })
        })
      }, left)
    }
    const pause = () => {
      if (timer === undefined) return
      clearTimeout(timer)
      timer = undefined
      left -= Date.now() - startedAt
    }
    const onVisibility = () => (document.visibilityState === 'visible' ? start() : pause())
    document.addEventListener('visibilitychange', onVisibility)
    start()
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      if (timer !== undefined) clearTimeout(timer)
    }
  }, [ready, canReact, entry])

  // Sends the next wish the server has not confirmed, one request at a time for the whole Entry,
  // so each response is a snapshot taken after every earlier change and the arithmetic stays exact.
  const pump = useCallback(() => {
    const s = sync.current
    if (s.busy) return
    const emoji = [...new Set([...s.desired, ...s.confirmed])].find(e => s.desired.has(e) !== s.confirmed.has(e))
    if (!emoji) return
    const on = s.desired.has(emoji)
    s.busy = true
    postReaction(entry, emoji, on).then(r => {
      s.busy = false
      if (r.ok) {
        s.server = r.data
        if (on) s.confirmed.add(emoji)
        else s.confirmed.delete(emoji)
      } else {
        // Roll this emoji back to what the server has.
        if (s.confirmed.has(emoji)) s.desired.add(emoji)
        else s.desired.delete(emoji)
        writeMine(entry, [...s.desired])
        if (r.reason === 'limit') setNotice('limit')
      }
      rerender()
      pump()
    })
  }, [entry])

  const toggle = useCallback(
    (emoji: string) => {
      const s = sync.current
      if (s.desired.has(emoji)) s.desired.delete(emoji)
      else s.desired.add(emoji)
      writeMine(entry, [...s.desired])
      setNotice(null)
      rerender()
      pump()
    },
    [entry, pump],
  )

  const pick = useCallback(
    (emoji: string) => {
      if (!sync.current.desired.has(emoji)) toggle(emoji)
    },
    [toggle],
  )

  const s = sync.current
  const counts = shownCounts(s)
  const value: EntryStatsValue | null = loaded
    ? { ready: true, views: loaded.views, counts, mine: [...s.desired], canReact, toggle, pick, notice }
    : null

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// The server's counts, moved by the reader's wishes it has not confirmed yet.
function shownCounts(s: Sync): Counts {
  const byEmoji = new Map(s.server.map((r) => [r.emoji, r.n]))
  for (const e of new Set([...s.desired, ...s.confirmed])) {
    const n = (byEmoji.get(e) ?? 0) + (s.desired.has(e) ? 1 : 0) - (s.confirmed.has(e) ? 1 : 0)
    byEmoji.set(e, Math.max(0, n))
  }
  return [...byEmoji].map(([emoji, n]) => ({ emoji, n })).filter((r) => r.n > 0)
}
