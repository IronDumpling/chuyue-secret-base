import { readdirSync, readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import type { D1Like, D1Statement } from '../src/store'

const DIR = new URL('../migrations/', import.meta.url)
const MIGRATIONS = readdirSync(DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(new URL(f, DIR), 'utf8'))

/** An in-memory D1 stand-in for tests, running the real migrations in order on node:sqlite. */
export function sqliteD1(): D1Like {
  const db = new DatabaseSync(':memory:')
  for (const m of MIGRATIONS) db.exec(m)

  const statement = (sql: string, values: unknown[] = []): D1Statement & { rows(): unknown[] } => {
    // D1 binds ?1-style placeholders by number; node:sqlite does not, so they become named ones.
    const prepared = () => db.prepare(sql.replace(/\?(\d+)/g, '$$p$1'))
    const named = Object.fromEntries(values.map((v, i) => [`p${i + 1}`, v])) as Record<string, string | number | null>
    return {
      bind: (...v) => statement(sql, v),
      first: async <T>() => (prepared().get(named) as T | undefined) ?? null,
      all: async <T>() => ({ results: prepared().all(named) as T[] }),
      rows: () => prepared().all(named),
    }
  }

  return {
    prepare: (sql) => statement(sql),
    batch: async (statements) => {
      db.exec('BEGIN')
      try {
        const out = statements.map((s) => ({ results: (s as ReturnType<typeof statement>).rows() }))
        db.exec('COMMIT')
        return out
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
  }
}
