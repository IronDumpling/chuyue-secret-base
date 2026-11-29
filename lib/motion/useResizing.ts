'use client'

import { useEffect, useState } from 'react'

const isResizing = () => typeof document !== 'undefined' && document.documentElement.hasAttribute('data-resizing')

// ResizeGuard marks `html[data-resizing]` while the window is being dragged. Motion's `layout`
// animations would trail the drag, so components pass `layout={!resizing}` to sit it out.
export function useResizing(): boolean {
  // Read the attribute up front so the first client render is already right; on the server it is false.
  const [resizing, setResizing] = useState(isResizing)

  useEffect(() => {
    const root = document.documentElement
    const observer = new MutationObserver(() => setResizing(isResizing()))
    observer.observe(root, { attributes: true, attributeFilter: ['data-resizing'] })
    // The flag may have changed between the first render and this effect.
    setResizing(isResizing())
    return () => observer.disconnect()
  }, [])

  return resizing
}
