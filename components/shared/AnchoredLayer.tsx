'use client'

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { placePopover } from '@/lib/rating-meter'
import { usePresence, readDuration } from '@/lib/motion/usePresence'
import { lockScroll } from '@/lib/scroll-lock'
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

const SWIPE_CLOSE_PX = 60
const FOCUSABLE = 'a[href], input, select, textarea, button:not([disabled]):not(.invisible), [tabindex]:not([tabindex="-1"])'

// What opens from a button and sits over the page: an anchored popover from `md`, a bottom sheet
// below it. It owns placement, the enter/leave transition, Escape, the scroll lock under the
// sheet, keeping Tab inside the sheet, swiping the sheet away, and handing focus back to the
// button once it is gone. The caller renders the button and decides which control inside the
// content takes focus first (autoFocus).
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
  const [drag, setDrag] = useState<{ dy: number } | null>(null)
  const desktop = useBreakpoint('md')
  // The sheet and popover leave over --dur-slow / --dur-fast (the classes below); wait the same.
  const { mounted, state } = usePresence(open, readDuration(desktop ? 'fast' : 'slow', desktop ? 150 : 350))
  const visible = state === 'entered'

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
  }, [open, desktop, mounted, width, anchorRef])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') close.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  // The sheet covers the page, so the page must not scroll behind it. The popover does not.
  useEffect(() => {
    if (open && !desktop) return lockScroll()
  }, [open, desktop])

  // Keep Tab inside the sheet: wrap between its first and last focusable element.
  const trapTab = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return
    const items = panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE)
    if (!items || items.length === 0) return
    const first = items[0]
    const last = items[items.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  // Swipe down on the grab handle to close the sheet. Only the handle: the content may have its
  // own drags (the rating slider). The start is kept in a ref, not state: a quick flick can
  // deliver move and up before React re-renders with the new state.
  const dragStart = useRef<number | null>(null)
  const onHandleDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture?.(event.pointerId)
    dragStart.current = event.clientY
    setDrag({ dy: 0 })
  }
  const onHandleMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = dragStart.current
    if (start !== null) setDrag({ dy: Math.max(0, event.clientY - start) })
  }
  const onHandleUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = dragStart.current
    dragStart.current = null
    setDrag(null)
    if (start !== null && event.clientY - start > SWIPE_CLOSE_PX) close.current()
  }
  const onHandleCancel = () => {
    dragStart.current = null
    setDrag(null)
  }

  if (!mounted || typeof document === 'undefined') return null

  const naming = { 'aria-labelledby': labelledBy, 'aria-label': labelledBy ? undefined : label }

  return createPortal(
    desktop ? (
      <>
        {/* Transparent click-catcher: an outside click closes the popover. Both stay under the
            fixed header (z-50), since the popover scrolls with the page. */}
        <div className="fixed inset-0 z-30" onClick={() => close.current()} />
        <div
          ref={panel}
          role="dialog"
          aria-modal="false"
          {...naming}
          className={`absolute z-40 rounded-2xl border border-gray-200 bg-white p-4 shadow-xl transition-[opacity,transform] duration-fast ease-ios dark:border-gray-800 dark:bg-gray-900 ${
            visible ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0'
          }`}
          style={{ top: position.top, left: position.left, width }}
        >
          {children}
        </div>
      </>
    ) : (
      <div
        data-testid="anchored-layer-backdrop"
        className={`fixed inset-0 z-50 bg-gray-900/35 transition-opacity duration-slow ease-ios ${
          visible ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={() => close.current()}
      >
        <div
          ref={panel}
          role="dialog"
          aria-modal="true"
          {...naming}
          onClick={event => event.stopPropagation()}
          onKeyDown={trapTab}
          className={`absolute inset-x-0 bottom-0 rounded-t-2xl bg-white px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-2.5 dark:bg-gray-900 ${
            drag ? '' : 'transition-transform duration-slow ease-ios'
          } ${visible ? '' : 'translate-y-full'}`}
          style={drag ? { transform: `translateY(${drag.dy}px)` } : undefined}
        >
          <div
            className="-mx-5 -mt-2.5 mb-2 flex touch-none justify-center pb-2 pt-2.5"
            onPointerDown={onHandleDown}
            onPointerMove={onHandleMove}
            onPointerUp={onHandleUp}
            onPointerCancel={onHandleCancel}
          >
            <span className="h-1 w-10 rounded-full bg-gray-300 dark:bg-gray-700" />
          </div>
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
        </div>
      </div>
    ),
    document.body
  )
}
