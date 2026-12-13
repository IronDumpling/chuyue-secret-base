'use client'

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, m } from 'motion/react'
import { placePopover } from '@/lib/rating-meter'
import { Sheet } from '@/components/motion/Sheet'
import { useBreakpoint } from '@/lib/useBreakpoint'
import { useIsomorphicLayoutEffect } from '@/lib/useIsomorphicLayoutEffect'

interface AnchoredLayerProps {
  open: boolean
  onClose: () => void
  anchorRef: RefObject<HTMLElement>
  width: number // the popover's width on wide screens; the sheet is always full width
  closeLabel: string // the sheet's close button, for those who cannot swipe or tap the backdrop
  labelledBy?: string // id of the content's heading, if it has one
  label?: string // otherwise, the dialog's name
  children: ReactNode
}

const FOCUSABLE = 'a[href], input, select, textarea, button:not([disabled]):not(.invisible), [tabindex]:not([tabindex="-1"])'

// What opens from a button and sits over the page: an anchored popover from `md`, a bottom sheet
// below it (the shared Sheet, which also brings the scroll lock and swiping it away). It owns
// placement, the popover's enter/leave transition, Escape, keeping Tab inside the sheet, and
// handing focus back to the button once it is gone. The caller renders the button and decides
// which control inside the content takes focus first (autoFocus).
export default function AnchoredLayer({
  open,
  onClose,
  anchorRef,
  width,
  closeLabel,
  labelledBy,
  label,
  children,
}: AnchoredLayerProps) {
  const panel = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<{ top: number; left: number }>({ top: 0, left: 0 })
  const desktop = useBreakpoint('md')

  // The latest onClose, so the listeners below need not re-subscribe when the caller re-renders.
  const close = useRef(onClose)
  close.current = onClose

  // Focus returns to the button once the layer closes.
  const wasOpen = useRef(false)
  useEffect(() => {
    // preventScroll: if the reader has scrolled away, closing must not pull the page back.
    if (wasOpen.current && !open) anchorRef.current?.focus({ preventScroll: true })
    wasOpen.current = open
  }, [open, anchorRef])

  // Wide screens: place under the button (or above, if it does not fit) on open and on resize.
  // The popover sits in page coordinates, so it scrolls with the page like the button does: no
  // per-frame repositioning (which lags a frame behind and shakes), and scrolling never closes it.
  useIsomorphicLayoutEffect(() => {
    if (!open || !desktop) return
    const place = () => {
      const rect = anchorRef.current?.getBoundingClientRect()
      if (!rect) return
      const height = panel.current?.offsetHeight ?? 0
      // clientWidth leaves out the scrollbar, so the popover never slides under it.
      const { top, left } = placePopover(
        rect,
        { width, height },
        { width: document.documentElement.clientWidth, height: window.innerHeight }
      )
      setPosition({ top: top + window.scrollY, left: left + window.scrollX })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [open, desktop, width, anchorRef])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') close.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  // Keep Tab inside the sheet: wrap between its first and last focusable element, counting those
  // inside a web component's shadow root (the emoji picker) too.
  const trapTab = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return
    const items = panel.current ? tabStops(panel.current) : []
    if (items.length === 0) return
    const first = items[0]
    const last = items[items.length - 1]
    const active = deepActiveElement()
    if (event.shiftKey && active === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const naming = { 'aria-labelledby': labelledBy, 'aria-label': labelledBy ? undefined : label }

  if (!desktop) {
    // Only the handle drags the sheet: the content may have its own drags (the rating slider).
    return (
      <Sheet
        open={open}
        onClose={() => close.current()}
        dragFrom="handle"
        panelRef={panel}
        panelProps={{ role: 'dialog', 'aria-modal': true, ...naming, onKeyDown: trapTab }}
        className="rounded-t-2xl bg-white px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] dark:bg-gray-900"
      >
        {/* Swipe and backdrop tap don't reach screen-reader users; this does. */}
        <button
          type="button"
          onClick={() => close.current()}
          aria-label={closeLabel}
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 hover:text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        {children}
      </Sheet>
    )
  }

  if (typeof document === 'undefined') return null

  return createPortal(
    <>
      {/* Transparent click-catcher: an outside click closes the popover. Both stay under the
          fixed header (z-50), since the popover scrolls with the page. It goes as soon as the
          layer closes, so a click during the fade reaches the page. */}
      {open && <div className="fixed inset-0 z-30" onClick={() => close.current()} />}
      {/* Mounting already open means a resize just crossed `md` with the layer up; it appears at
          rest instead of playing its entrance again. Fading out, it takes no clicks either. */}
      <AnimatePresence initial={false}>
        {open && (
          <m.div
            key="popover"
            ref={panel}
            role="dialog"
            aria-modal="false"
            {...naming}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4, pointerEvents: 'none' }}
            className="absolute z-40 rounded-2xl border border-gray-200 bg-white p-4 shadow-xl dark:border-gray-800 dark:bg-gray-900"
            style={{ top: position.top, left: position.left, width }}
          >
            {children}
          </m.div>
        )}
      </AnimatePresence>
    </>,
    document.body
  )
}

// Focusable elements in tab order, looking into open shadow roots.
function tabStops(root: ParentNode): HTMLElement[] {
  const out: HTMLElement[] = []
  root.querySelectorAll<HTMLElement>('*').forEach(el => {
    if (el.shadowRoot) out.push(...tabStops(el.shadowRoot))
    else if (el.matches(FOCUSABLE) && el.tabIndex >= 0) out.push(el)
  })
  return out
}

// The focused element, following focus into shadow roots.
function deepActiveElement(): Element | null {
  let active = document.activeElement
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement
  return active
}
