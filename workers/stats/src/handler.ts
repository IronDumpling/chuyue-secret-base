import { isEmoji, isEntryId, isVisitor, utcDay } from './rules'
import type { StatsStore } from './store'

export interface HandleOptions {
  allowedOrigins: string[]
  now: number
  /** The caller's IP, already hashed with ipHash. */
  ipHash: string
}

/** SHA-256 of salt, day and IP: the raw IP is never stored, and a hash cannot be linked across days. */
export async function ipHash(ip: string, salt: string, day: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${day}:${ip}`))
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

  const path = new URL(request.url).pathname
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

  if (path === '/totals') return json(200, await store.totals(), { 'Cache-Control': 'public, max-age=60' })

  if (path === '/stats') {
    const entry = new URL(request.url).searchParams.get('entry')
    if (!isEntryId(entry)) return json(400, { error: 'entry' })
    return json(200, await store.stats(entry))
  }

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
  if (!(await store.spend(o.ipHash, entry, day))) return json(429, { error: 'limit' })

  const result =
    path === '/views'
      ? { views: await store.view(entry, visitor, day) }
      : { reactions: await store.react(entry, body.emoji as string, visitor, body.on as boolean, o.now) }
  await store.prune(day)
  return json(200, result)
}
