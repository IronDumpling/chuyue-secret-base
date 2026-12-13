import { d1Store } from './d1-store'
import { handle } from './handler'
import type { D1Like } from './store'

interface Env {
  DB: D1Like
  /** Comma-separated origins allowed to call the API. */
  ALLOWED_ORIGINS: string
  /** Secret salt for hashing IPs and visitors (wrangler secret put VOTER_SALT). */
  VOTER_SALT: string
}

export default {
  fetch(request: Request, env: Env, ctx: { waitUntil(work: Promise<unknown>): void }): Promise<Response> {
    return handle(request, d1Store(env.DB), {
      allowedOrigins: env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
      now: Date.now(),
      ip: request.headers.get('CF-Connecting-IP') ?? 'unknown',
      salt: env.VOTER_SALT,
      defer: (work) => ctx.waitUntil(work),
    })
  },
}
