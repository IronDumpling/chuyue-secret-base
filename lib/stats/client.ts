// Every request to the stats worker goes through here. Nothing in this file throws: when the API
// is not configured, unreachable, or over its limits, readers simply see no stats.

export type Totals = Record<string, { views: number; reactions: number }>
export interface ReactionCount {
  emoji: string
  n: number
}
export interface EntryStats {
  views: number
  reactions: ReactionCount[]
}
export type Result<T> = { ok: true; data: T } | { ok: false; reason: 'limit' | 'error' }

const API = (process.env.NEXT_PUBLIC_STATS_API ?? '').replace(/\/+$/, '')
export const statsEnabled: boolean = !!API

const VISITOR_KEY = 'stats:visitor'
const mineKey = (entry: string) => `stats:mine:${entry}`

/** A random id for this browser, made on first use; null when storage is unavailable. */
export function getVisitor(): string | null {
  try {
    const saved = localStorage.getItem(VISITOR_KEY)
    if (saved) return saved
    const id = crypto.randomUUID()
    localStorage.setItem(VISITOR_KEY, id)
    return id
  } catch {
    return null
  }
}

export function readMine(entry: string): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(mineKey(entry)) ?? '[]')
    return Array.isArray(v) ? v.filter((e): e is string => typeof e === 'string') : []
  } catch {
    return []
  }
}

export function writeMine(entry: string, emojis: string[]): void {
  try {
    if (emojis.length) localStorage.setItem(mineKey(entry), JSON.stringify(emojis))
    else localStorage.removeItem(mineKey(entry))
  } catch {
    // Storage full or blocked: the reaction still counts on the server.
  }
}

// A View counts again VIEW_WINDOW_MS after the Visitor's last counted View of the Entry, so a
// reload or another chapter of the same Work within that time need not ask (and spend the IP's
// daily write budget). The worker keeps the same window.
const VIEW_WINDOW_MS = 30 * 60_000
const viewedKey = (entry: string) => `stats:viewed:${entry}`

export function viewedRecently(entry: string, now = Date.now()): boolean {
  try {
    const at = Number(localStorage.getItem(viewedKey(entry)))
    return Number.isFinite(at) && at > 0 && now - at < VIEW_WINDOW_MS
  } catch {
    return false
  }
}

export function markViewed(entry: string, now = Date.now()): void {
  try {
    localStorage.setItem(viewedKey(entry), String(now))
  } catch {
    // Without storage the next visit asks again; the server still counts it once.
  }
}

async function getJson<T>(path: string): Promise<T | null> {
  if (!API) return null
  try {
    const res = await fetch(`${API}${path}`)
    return res.ok ? ((await res.json()) as T) : null
  } catch {
    return null
  }
}

async function post<T>(path: string, body: object): Promise<Result<T>> {
  const visitor = API ? getVisitor() : null
  if (!visitor) return { ok: false, reason: 'error' }
  try {
    const res = await fetch(`${API}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, visitor }),
    })
    if (res.status === 429) return { ok: false, reason: 'limit' }
    if (!res.ok) return { ok: false, reason: 'error' }
    return { ok: true, data: (await res.json()) as T }
  } catch {
    return { ok: false, reason: 'error' }
  }
}

export function fetchTotals(): Promise<Totals | null> {
  return getJson<Totals>('/totals')
}

export function fetchStats(entry: string): Promise<EntryStats | null> {
  return getJson<EntryStats>(`/stats?entry=${encodeURIComponent(entry)}`)
}

export async function postView(entry: string): Promise<Result<number>> {
  const r = await post<{ views: number }>('/views', { entry })
  return r.ok ? { ok: true, data: r.data.views } : r
}

export async function postReaction(
  entry: string,
  emoji: string,
  on: boolean,
): Promise<Result<ReactionCount[]>> {
  const r = await post<{ reactions: ReactionCount[] }>('/reactions', { entry, emoji, on })
  return r.ok ? { ok: true, data: r.data.reactions } : r
}
