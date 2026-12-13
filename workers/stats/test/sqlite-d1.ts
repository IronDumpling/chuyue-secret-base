import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import type { D1Like, D1Statement } from '../src/store'

const MIGRATION = readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8')

/** An in-memory D1 stand-in for tests, running the real migration on node:sqlite. */
export function sqliteD1(): D1Like {
  const db = new DatabaseSync(':memory:')
  db.exec(MIGRATION)

  const statement = (sql: string, values: unknown[] = []): D1Statement & { exec(): void } => {
    // D1 binds ?1-style placeholders by number; node:sqlite does not, so they become named ones.
    const prepared = () => db.prepare(sql.replace(/\?(\d+)/g, '$$p$1'))
    const named = Object.fromEntries(values.map((v, i) => [`p${i + 1}`, v])) as Record<string, string | number | null>
    return {
      bind: (...v) => statement(sql, v),
      first: async <T>() => (prepared().get(named) as T | undefined) ?? null,
      all: async <T>() => ({ results: prepared().all(named) as T[] }),
      run: async () => prepared().run(named),
      exec: () => void prepared().run(named),
    }
  }

  return {
    prepare: (sql) => statement(sql),
    batch: async (statements) => {
      db.exec('BEGIN')
      try {
        for (const s of statements) (s as ReturnType<typeof statement>).exec()
        db.exec('COMMIT')
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
      return []
    },
  }
}
