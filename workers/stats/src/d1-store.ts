import { LIMITS, previousDay, utcDay, VIEW_WINDOW_MS } from './rules'
import type { D1Like, EntryStats, ReactionCount, StatsStore, Totals } from './store'

/** Every SQL statement the worker runs lives here. */
export function d1Store(db: D1Like): StatsStore {
  // The two reads every answer ends with, as statements so a write can run them in its own batch.
  const countsQuery = (entry: string) =>
    db
      .prepare('SELECT emoji, COUNT(*) AS n FROM reactions WHERE entry = ?1 GROUP BY emoji ORDER BY n DESC, emoji')
      .bind(entry)
  const viewsQuery = (entry: string) => db.prepare('SELECT n FROM view_totals WHERE entry = ?1').bind(entry)
  const counts = (rows: unknown[] = []): ReactionCount[] =>
    (rows as ReactionCount[]).map((r) => ({ emoji: r.emoji, n: Number(r.n) }))
  const views = (rows: unknown[] = []): number => Number((rows as { n: number }[])[0]?.n ?? 0)

  return {
    async totals(): Promise<Totals> {
      const rows = await db
        .prepare(
          `SELECT entry, SUM(views) AS views, SUM(reactions) AS reactions FROM (
             SELECT entry, n AS views, 0 AS reactions FROM view_totals
             UNION ALL
             SELECT entry, 0, COUNT(*) FROM reactions GROUP BY entry
           ) GROUP BY entry`,
        )
        .all<{ entry: string; views: number; reactions: number }>()
      const out: Totals = {}
      for (const r of rows.results) out[r.entry] = { views: Number(r.views), reactions: Number(r.reactions) }
      return out
    },

    async stats(entry: string): Promise<EntryStats> {
      const [v, c] = await db.batch([viewsQuery(entry), countsQuery(entry)])
      return { views: views(v.results), reactions: counts(c.results) }
    },

    async view(entry, visitor, now) {
      // One transaction: the total moves only when the visitor's row was inserted, or updated
      // because their last counted view is at least VIEW_WINDOW_MS old.
      const [, , v] = await db.batch([
        db
          .prepare(
            `INSERT INTO last_views (entry, visitor, at) VALUES (?1, ?2, ?3)
             ON CONFLICT(entry, visitor) DO UPDATE SET at = excluded.at WHERE last_views.at <= excluded.at - ?4`,
          )
          .bind(entry, visitor, now, VIEW_WINDOW_MS),
        db
          .prepare(
            'INSERT INTO view_totals (entry, n) SELECT ?1, 1 WHERE changes() = 1 ON CONFLICT(entry) DO UPDATE SET n = n + 1',
          )
          .bind(entry),
        viewsQuery(entry),
      ])
      return views(v.results)
    },

    async react(entry, emoji, visitor, on, now) {
      const stmt = on
        ? db
            .prepare('INSERT OR IGNORE INTO reactions (entry, emoji, visitor, at) VALUES (?1, ?2, ?3, ?4)')
            .bind(entry, emoji, visitor, now)
        : db.prepare('DELETE FROM reactions WHERE entry = ?1 AND emoji = ?2 AND visitor = ?3').bind(entry, emoji, visitor)
      const [, c] = await db.batch([stmt, countsQuery(entry)])
      return counts(c.results)
    },

    async spend(ip, kind, entry, day) {
      // One statement, so the check and the write cannot be split by a parallel request.
      // RETURNING gives a row only when something was written.
      const row = await db
        .prepare(
          `INSERT INTO ip_writes (day, ip, kind, entry, n)
             SELECT ?1, ?2, ?3, ?4, 1
              WHERE (SELECT COALESCE(SUM(n), 0) FROM ip_writes WHERE day = ?1 AND ip = ?2 AND kind = ?3) < ?5
                AND (SELECT COALESCE(SUM(n), 0) FROM ip_writes WHERE day = ?1 AND ip = ?2 AND kind = ?3 AND entry = ?4) < ?6
           ON CONFLICT(day, ip, kind, entry) DO UPDATE SET n = n + 1
           RETURNING n`,
        )
        .bind(day, ip, kind, entry, LIMITS[kind].perDay, LIMITS[kind].perEntry)
        .first<{ n: number }>()
      return row !== null
    },

    async prune(now) {
      const keep = previousDay(utcDay(now))
      await db.batch([
        db.prepare('DELETE FROM last_views WHERE at <= ?1').bind(now - VIEW_WINDOW_MS),
        db.prepare('DELETE FROM ip_writes WHERE day < ?1').bind(keep),
      ])
    },
  }
}
