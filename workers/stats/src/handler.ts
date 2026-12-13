import { isEmoji, isEntryId, isVisitor, utcDay } from './rules'
import type { StatsStore } from './store'

export interface HandleOptions {
  allowedOrigins: string[]
  now: number
  /** The caller's IP. Hashed (ipHash) only when a write needs it, never stored as is. */
  ip: string
  /** VOTER_SALT: visitors are stored only as a hash of salt, entry and visitor. */
  salt: string
  /** Runs housekeeping after the response (ctx.waitUntil). Without it, the work is awaited. */
  defer?: (work: Promise<unknown>) => void
}

/** SHA-256 of salt, day and IP: the raw IP is never stored, and a hash cannot be linked across days. */
export function ipHash(ip: string, salt: string, day: string): Promise<string> {
  return sha256(`${salt}:${day}:${ip}`)
}

/**
 * A visitor as stored: stable for one Entry, so toggling and dedupe work, but different on every
 * Entry, so the database cannot tell that one browser read or reacted to two things.
 */
function visitorHash(visitor: string, salt: string, entry: string): Promise<string> {
  return sha256(`${salt}:${entry}:${visitor}`)
}

async function sha256(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const ROUTES: Record<string, 'GET' | 'POST'> = {
  '/totals': 'GET',
  '/stats': 'GET',
  '/views': 'POST',
  '/reactions': 'POST',
}

export async function handle(request: Request, store: StatsStore, o: HandleOptions): Promise<Response> {
  const origin = request.headers.get('Origin')
  const allowed = origin !== null && o.allowedOrigins.includes(origin)
  const cors: Record<string, string> = { Vary: 'Origin' }
  if (allowed) cors['Access-Control-Allow-Origin'] = origin

  const json = (status: number, body: unknown, extra: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors, ...extra },
    })

  const url = new URL(request.url)
  const path = url.pathname
  const method = ROUTES[path]

  if (request.method === 'OPTIONS') {
    if (!allowed) return new Response(null, { status: 204, headers: cors })
    return new Response(null, {
      status: 204,
      headers: {
        ...cors,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
      },
    })
  }
  if (!allowed) return json(403, { error: 'origin' })
  if (!method) return json(404, { error: 'not found' })
  if (request.method !== method) return json(405, { error: 'method' }, { Allow: method })

  try {
    if (path === '/totals') return json(200, await store.totals(), { 'Cache-Control': 'public, max-age=60' })

    if (path === '/stats') {
      const entry = url.searchParams.get('entry')
      if (!isEntryId(entry)) return json(400, { error: 'entry' })
      return json(200, await store.stats(entry))
    }

    return await write(request, path, store, o, json)
  } catch {
    // A store failure (such as a spent D1 quota) still answers with CORS headers, so the page
    // sees an error response instead of a CORS failure.
    return json(503, { error: 'unavailable' })
  }
}

type Json = (status: number, body: unknown, extra?: Record<string, string>) => Response

/** POST /views and /reactions: validate, spend from the IP's budget, write. */
async function write(request: Request, path: string, store: StatsStore, o: HandleOptions, json: Json): Promise<Response> {

  let body: Record<string, unknown>
  try {
    const parsed: unknown = await request.json()
    if (typeof parsed !== 'object' || parsed === null) return json(400, { error: 'body' })
    body = parsed as Record<string, unknown>
  } catch {
    return json(400, { error: 'body' })
  }
  const { entry, visitor } = body
  if (!isEntryId(entry) || !isVisitor(visitor)) return json(400, { error: 'input' })
  if (path === '/reactions' && (!isEmoji(body.emoji) || typeof body.on !== 'boolean')) {
    return json(400, { error: 'input' })
  }

  const day = utcDay(o.now)
  const [ip, who] = await Promise.all([ipHash(o.ip, o.salt, day), visitorHash(visitor, o.salt, entry)])
  const kind = path === '/views' ? 'view' : 'reaction'
  if (!(await store.spend(ip, kind, entry, day))) return json(429, { error: 'limit' })

  // Reactions keep only the day they were given, not the moment.
  const result =
    path === '/views'
      ? { views: await store.view(entry, who, o.now) }
      : { reactions: await store.react(entry, body.emoji as string, who, body.on as boolean, Date.parse(day)) }
  // Housekeeping only: a failure must not fail the write above, and the next write prunes again.
  const pruning = store.prune(o.now).catch(() => {})
  if (o.defer) o.defer(pruning)
  else await pruning
  return json(200, result)
}
