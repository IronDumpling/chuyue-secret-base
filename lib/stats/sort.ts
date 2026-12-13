import { dateValue } from '@/lib/date'
import type { Totals } from './client'

export type SortKey = 'newest' | 'views' | 'reactions'

const CYCLE: SortKey[] = ['newest', 'views', 'reactions']

export function nextSort(k: SortKey): SortKey {
  return CYCLE[(CYCLE.indexOf(k) + 1) % CYCLE.length]
}

/** `?sort=views` / `?sort=reactions`; anything else is newest, the default. */
export function sortFromParams(p: URLSearchParams): SortKey {
  const v = p.get('sort')
  return v === 'views' || v === 'reactions' ? v : 'newest'
}

/** Newest is the default and never written to the address. */
export function applySortToParams(p: URLSearchParams, k: SortKey): void {
  if (k === 'newest') p.delete('sort')
  else p.set('sort', k)
}

/**
 * Items arrive newest first. Views and reactions sort by that count, highest first, ties newest
 * first; an entry with no record counts as 0. Without totals the order is left alone.
 */
export function sortEntries<T>(
  items: readonly T[],
  key: SortKey,
  totals: Totals | null,
  idOf: (t: T) => string,
  dateOf: (t: T) => string,
): T[] {
  if (key === 'newest' || !totals) return [...items]
  const n = (t: T) => totals[idOf(t)]?.[key] ?? 0
  return [...items].sort((a, b) => n(b) - n(a) || dateValue(dateOf(b)) - dateValue(dateOf(a)))
}
