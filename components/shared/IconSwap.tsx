'use client'

import type { ReactNode } from 'react'
import { m } from 'motion/react'

// Two icons stacked in one box; `showB` cross-fades between them with a small turn and scale, the
// way the contents button already swaps its dots for a cross. Size the box with `className`.
// A block, not inline-block: an inline box sits on the text baseline, so a button holding only this
// icon grows by the space under the baseline and the icon rides high.
export default function IconSwap({
  a,
  b,
  showB,
  className = 'h-5 w-5',
}: {
  a: ReactNode
  b: ReactNode
  showB: boolean
  className?: string
}) {
  const layer = 'absolute inset-0 flex items-center justify-center'
  const rest = { rotate: 0, scale: 1, opacity: 1 }
  // `initial={false}` keeps the first paint still: ThemeToggle renders before it knows the theme.
  return (
    <span className={`relative block ${className}`}>
      <m.span
        aria-hidden={showB}
        initial={false}
        animate={showB ? { rotate: 90, scale: 0.5, opacity: 0 } : rest}
        className={layer}
      >
        {a}
      </m.span>
      <m.span
        aria-hidden={!showB}
        initial={false}
        animate={showB ? rest : { rotate: -90, scale: 0.5, opacity: 0 }}
        className={layer}
      >
        {b}
      </m.span>
    </span>
  )
}
