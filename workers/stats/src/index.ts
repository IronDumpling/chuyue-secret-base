import { d1Store } from './d1-store'
import { handle, ipHash } from './handler'
import { utcDay } from './rules'
import type { D1Like } from './store'

interface Env {
  DB: D1Like
  /** Comma-separated origins allowed to call the API. */
  ALLOWED_ORIGINS: string
  /** Secret salt for hashing IPs and visitors (wrangler secret put VOTER_SALT). */
  VOTER_SALT: string
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const now = Date.now()
    const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown'
    return handle(request, d1Store(env.DB), {
      allowedOrigins: env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
      now,
      ipHash: await ipHash(ip, env.VOTER_SALT, utcDay(now)),
      salt: env.VOTER_SALT,
    })
  },
}
