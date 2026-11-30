'use client'

import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, animate, m, useMotionValue, useTransform } from 'motion/react'
import { SPRINGS } from '@/lib/motion/springs'
import { lockScroll } from '@/lib/scroll-lock'
import { useSheetDrag } from './useSheetDrag'

interface SheetProps {
  open: boolean
  onClose: () => void
  // Where a drag can start: anywhere on the sheet, or only the handle when the content has
  // drags of its own (the rating slider).
  dragFrom: 'handle' | 'sheet'
  // The sheet's scrolling list, which scrolls before the sheet moves.
  scrollRef?: RefObject<HTMLElement>
  // Role, aria-* and key handlers for the panel.
  panelProps?: HTMLAttributes<HTMLDivElement>
  panelRef?: RefObject<HTMLDivElement>
  // The panel's look; the sheet places it at the bottom of the screen itself.
  className?: string
  children: ReactNode
}

// A bottom sheet over a dimmed page: the share menu, the rating scale and the contents drawer on
// phones. It slides up on open and down on close, follows the finger when dragged (useSheetDrag)
// with the dimming fading as it goes, closes from a tap on the dimmed page, and locks the page
// while open. Escape, focus and naming are the caller's, since they differ between callers.
export function Sheet({ open, onClose, dragFrom, scrollRef, panelProps, panelRef, className = '', children }: SheetProps) {
  const ownPanel = useRef<HTMLDivElement>(null)
  const panel = panelRef ?? ownPanel
  const handle = useRef<HTMLDivElement>(null)
  // The drag offset, separate from the slide in and out, so a release can hand over to the exit
  // from wherever the finger left the sheet.
  const y = useMotionValue(0)
  // The page shows through as the sheet is pulled down, fully once it is a sheet's height away.
  const dimming = useTransform(y, offset => {
    const height = panel.current?.offsetHeight ?? 0
    return offset > 0 && height > 0 ? Math.max(0, 1 - offset / height) : 1
  })

  // The portal waits for the first effect: there is no body on the server, and hydration must
  // see the same nothing the server rendered.
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])

  // The sheet covers the page, so the page must not scroll behind it.
  useEffect(() => {
    if (open) return lockScroll()
  }, [open])

  // A sheet dragged away and opened again (even mid-exit) comes back to rest, not to where the
  // finger left it.
  useEffect(() => {
    if (!open || y.get() === 0) return
    const settling = animate(y, 0, SPRINGS.snappy)
    return () => settling.stop()
  }, [open, y])

  useSheetDrag({
    enabled: open && ready,
    regionRef: dragFrom === 'handle' ? handle : panel,
    sheetRef: panel,
    scrollRef,
    y,
    onDismiss: onClose,
  })

  if (!ready) return null

  return createPortal(
    // A sheet that mounts already open (its caller's layout just crossed a breakpoint) appears
    // at rest; opening one that is already there still slides it up. While it leaves, neither
    // the dimmed page nor the panel takes clicks, so the next tap reaches the page underneath.
    <AnimatePresence initial={false}>
      {open && (
        <m.div
          key="backdrop"
          aria-hidden
          data-testid="sheet-backdrop"
          className="fixed inset-0 z-50"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, pointerEvents: 'none' }}
          onClick={onClose}
        >
          <m.div className="h-full w-full bg-gray-900/35" style={{ opacity: dimming }} />
        </m.div>
      )}
      {open && (
        <m.div
          key="panel"
          className="fixed inset-x-0 bottom-0 z-50"
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%', pointerEvents: 'none' }}
        >
          {/* The finger's offset sits on its own layer: the panel is a plain element, so the
              caller's props reach it as they are, typed as for any div. */}
          <m.div style={{ y }}>
            <div ref={panel} {...panelProps} className={`relative ${className}`}>
              <div ref={handle} data-testid="sheet-handle" aria-hidden className="flex touch-none justify-center pb-2 pt-2.5">
                <span className="h-1 w-10 rounded-full bg-gray-300 dark:bg-gray-700" />
              </div>
              {children}
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  )
}

export default Sheet
