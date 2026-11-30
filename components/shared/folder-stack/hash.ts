'use client'

import { useCallback, useLayoutEffect, useState } from 'react'

// Which folder is open on this page, kept in the address's hash (#v2, #prologue). Opening and
// closing replace the hash without a history step: it is not navigation, Back leaves the page.
// The hash is read after hydration (the static page is built with every folder closed) and
// again whenever it changes, so a link to #v2 opens version 2. It is read in a layout effect, so
// a page reached by a tap (a chapter's tab to #prologue) opens that folder before it is painted:
// the stack below has already run its own layout effects and takes its arrival on the re-render.
export function useHashChoice<T>(parse: (hash: string) => T, hashOf: (value: T) => string): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => parse(''))

  useLayoutEffect(() => {
    const fromHash = () => setValue(parse(window.location.hash))
    fromHash()
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
  }, [parse])

  const choose = useCallback(
    (next: T) => {
      setValue(next)
      const { pathname, search } = window.location
      window.history.replaceState(window.history.state, '', `${pathname}${search}${hashOf(next)}`)
    },
    [hashOf]
  )

  return [value, choose]
}
