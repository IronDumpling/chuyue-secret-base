'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import { fetchTotals, type Totals } from '@/lib/stats/client'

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

/** The list's totals, for its rows (ListStats). */
export const TotalsContext = createContext<Totals | null>(null)

export function useListTotals(): Totals | null {
  return useContext(TotalsContext)
}
