'use client'

import { useCallback, useEffect, useState } from 'react'
import { glideTo } from '@/lib/smooth-scroll'
import { FOLDER_STACK_ID } from '@/lib/folder-stack'
import { canAnimateFolders } from './transition'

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
      bringStackIntoView()
    },
    [hashOf]
  )

  return [value, choose]
}

// Puts the top of the stack in view, when the reader has scrolled past it. Inside an animated
// step the jump is part of the transition; without one, glide there.
function bringStackIntoView() {
  const stack = document.getElementById(FOLDER_STACK_ID)
  if (!stack) return
  const margin = parseFloat(getComputedStyle(stack).scrollMarginTop) || 0
  const top = stack.getBoundingClientRect().top + window.scrollY - margin
  if (window.scrollY <= top) return
  if (canAnimateFolders()) window.scrollTo({ top, behavior: 'instant' })
  else glideTo(top)
}
