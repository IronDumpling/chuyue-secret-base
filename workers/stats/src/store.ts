import type { WriteKind } from './rules'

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
  /** Counts the view unless this visitor's last counted view of the entry is under VIEW_WINDOW_MS old; returns the total after. */
  view(entry: string, visitor: string, now: number): Promise<number>
  /** Turns one visitor's emoji on or off; returns the entry's reaction counts after. */
  react(entry: string, emoji: string, visitor: string, on: boolean, now: number): Promise<ReactionCount[]>
  /** Records one write of this kind for this IP; false means that budget is spent and nothing was recorded. */
  spend(ip: string, kind: WriteKind, entry: string, day: string): Promise<boolean>
  /** Deletes last_views past the window and ip_writes older than yesterday. */
  prune(now: number): Promise<void>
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
