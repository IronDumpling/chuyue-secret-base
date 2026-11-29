'use client'

import { useRef, useState } from 'react'
import { m } from 'motion/react'
import { folderArrivalPending } from '@/lib/motion/arrival'

// Unlike a layout, a template is remounted on every navigation, so each page rises into place as
// it arrives. Once it has settled the wrapper must not be left as a containing block or a
// stacking context (transform, opacity below 1, filter, will-change), or the fixed layers inside
// the page (contents drawer and button, read-aloud dock) would be trapped by it; so the inline
// styles Motion wrote are cleared when the entrance ends.
export function PageEnter({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  // Read once, at the first render: a chapter arrival is taken by the folder stack during this
  // same render pass, and asking again later would see a different answer.
  const [folderArrives] = useState(folderArrivalPending)

  return (
    <m.div
      ref={ref}
      initial={folderArrives ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      onAnimationComplete={() => {
        const style = ref.current?.style
        style?.removeProperty('transform')
        style?.removeProperty('opacity')
        style?.removeProperty('will-change')
      }}
    >
      {children}
    </m.div>
  )
}
