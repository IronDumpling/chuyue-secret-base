'use client'

import { useEffect, useRef, useState } from 'react'
import { m } from 'motion/react'
import { folderArrivalPending } from '@/lib/motion/arrival'

// Unlike a layout, a template is remounted on every navigation, so each page rises into place as
// it arrives. Once it has settled the wrapper must not be left as a containing block or a
// stacking context (transform, opacity below 1, filter, will-change), or the fixed layers inside
// the page (contents drawer and button, read-aloud dock) would be trapped by it; so the inline
// styles Motion wrote are cleared when the entrance ends.
//
// The first page of a hard load does not rise at all. Motion writes an element's starting style
// into the server HTML, so a fade there would leave the page blank until the scripts arrive and
// run (on a slow phone network, for good if one fails, and always for readers and crawlers
// without JavaScript). Only the pages a client-side navigation brings in rise into place.
let navigated = false

export function PageEnter({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  // Read once, at the first render: a chapter arrival is taken by the folder stack during this
  // same render pass, and asking again later would see a different answer.
  const [enters] = useState(() => navigated && !folderArrivalPending())
  // Set after the first page has mounted, so the hydrating render still matches the server's.
  useEffect(() => {
    navigated = true
  }, [])

  return (
    <m.div
      ref={ref}
      initial={enters ? { opacity: 0, y: 8 } : false}
      animate={enters ? { opacity: 1, y: 0 } : undefined}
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
