'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import { fetchTotals, type Totals } from '@/lib/stats/client'
import { statsEntryId } from '@/lib/stats/entry-id'
import { sortEntries, type SortKey } from '@/lib/stats/sort'
import type { PageTarget } from '@/lib/share-paths'

/**
 * Every entry's views and reaction count, fetched once by the list. null until it arrives, and
 * for good if it fails: the list then shows no numbers and no sort button.
 */
export function useTotals(): Totals | null {
  const [totals, setTotals] = useState<Totals | null>(null)
  useEffect(() => {
    let live = true
    fetchTotals().then(t => {
      if (live) setTotals(t)
    })
    return () => {
      live = false
    }
  }, [])
  return totals
}

/**
 * A list's totals and its entries (newest first) in the chosen order. Until the numbers arrive, or
 * if they never do, the order stays newest first whatever the address says.
 */
export function useSortedEntries<E extends { target: PageTarget }>(entries: E[], sort: SortKey) {
  const totals = useTotals()
  const effectiveSort: SortKey = totals ? sort : 'newest'
  const visible = sortEntries(entries, effectiveSort, totals, e => statsEntryId(e.target))
  return { totals, effectiveSort, visible }
}

/** The list's totals, for its rows (ListStats). */
export const TotalsContext = createContext<Totals | null>(null)

export function useListTotals(): Totals | null {
  return useContext(TotalsContext)
}
