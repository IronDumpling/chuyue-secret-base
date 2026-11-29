'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, m, useIsPresent } from 'motion/react'
import { prefersReducedMotion } from '@/lib/motion/reduced-motion'

// The copy that is leaving is hidden from screen readers and takes no clicks while it fades (its
// exit sets pointer-events itself); the new one is the page.
function Copy({ children }: { children: ReactNode }) {
  const present = useIsPresent()
  return (
    <m.div aria-hidden={!present || undefined} exit={{ opacity: 0, pointerEvents: 'none' }}>
      {children}
    </m.div>
  )
}

// Content that is replaced when `swapKey` changes (a filtered list): the old content fades out
// where it stands, then the new content takes its place, so the page height does not snap
// before the eye has left the old items. The first change after load is not animated: the
// client may swap the server-rendered list for the filtered one before anything is painted.
export default function SwapFade({ swapKey, children }: { swapKey: string; children: ReactNode }) {
  const [key, setKey] = useState(swapKey)
  // What AnimatePresence is keyed by. It only moves on a swap that should be seen, so an
  // unanimated swap just updates the content in place.
  const [shownKey, setShownKey] = useState(swapKey)
  const armed = useRef(false)

  useEffect(() => {
    const frame = requestAnimationFrame(() => (armed.current = true))
    return () => cancelAnimationFrame(frame)
  }, [])

  if (key !== swapKey) {
    setKey(swapKey)
    if (armed.current && !prefersReducedMotion()) setShownKey(swapKey)
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      <Copy key={shownKey}>{children}</Copy>
    </AnimatePresence>
  )
}
