export interface ReactionCount {
  emoji: string
  n: number
}

/** Reactions are sorted by count, highest first; ties by emoji. */
export interface EntryStats {
  views: number
  reactions: ReactionCount[]
}

export type Totals = Record<string, { views: number; reactions: number }>

export interface StatsStore {
  totals(): Promise<Totals>
  stats(entry: string): Promise<EntryStats>
  /** Counts the view if this visitor has not been counted for this entry today; returns the total after. */
  view(entry: string, visitor: string, day: string): Promise<number>
  /** Turns one visitor's emoji on or off; returns the entry's reaction counts after. */
  react(entry: string, emoji: string, visitor: string, on: boolean, now: number): Promise<ReactionCount[]>
  /** Records one write for this IP; false means the budget is spent and nothing was recorded. */
  spend(ip: string, entry: string, day: string): Promise<boolean>
  /** Deletes recent_views and ip_writes older than yesterday. */
  prune(today: string): Promise<void>
}

/** The slice of Cloudflare's D1 API this worker uses. */
export interface D1Statement {
  bind(...values: unknown[]): D1Statement
  first<T>(): Promise<T | null>
  all<T>(): Promise<{ results: T[] }>
}

export interface D1Like {
  prepare(sql: string): D1Statement
  /** One transaction, one round trip; each statement's rows, in order. */
  batch(statements: D1Statement[]): Promise<{ results?: unknown[] }[]>
}
