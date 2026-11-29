'use client'

import { useCallback, useEffect, useState } from 'react'

// Which folder is open on this page, kept in the address's hash (#v2, #prologue). Opening and
// closing replace the hash without a history step: it is not navigation, Back leaves the page.
// The hash is read after hydration (the static page is built with every folder closed) and
// again whenever it changes, so a link to #v2 opens version 2.
export function useHashChoice<T>(parse: (hash: string) => T, hashOf: (value: T) => string): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => parse(''))

  useEffect(() => {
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
