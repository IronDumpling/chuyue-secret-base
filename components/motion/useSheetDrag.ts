'use client'

import { useEffect, useRef, type RefObject } from 'react'
import { animate, type AnimationPlaybackControls, type MotionValue } from 'motion/react'
import { SPRINGS, settleTarget } from '@/lib/motion/springs'

// Movement before the gesture counts as a drag (or as a scroll, upwards).
const SLOP_PX = 4
// Pulled up past where it rests, the sheet gives a quarter of the finger's travel, so it reads as
// a stretch rather than a move.
const RUBBER_BAND = 0.25
// The release speed comes from the last stretch of the gesture only, so a finger that slowed down
// or stopped before lifting does not count as a flick.
const VELOCITY_WINDOW_MS = 80

// Drags a bottom sheet down and away, like the ones it imitates. The finger moves `y` (px) on the
// sheet directly; on release the sheet either goes (`onDismiss`, whose exit animation takes it
// from where it is) or springs back to rest with the finger's speed. Only `regionRef` starts a
// drag: the whole sheet, or just its handle when the content has drags of its own. Inside
// `scrollRef` a downward drag only takes the sheet once the list is at its top; until then it
// scrolls the list, and upward drags always scroll it. Touch events, not pointer events: the
// browser cancels a pointer as soon as it starts panning, and only a non-passive touchmove can
// keep the list from scrolling while the sheet is being dragged.
export function useSheetDrag({
  enabled,
  regionRef,
  sheetRef,
  scrollRef,
  y,
  onDismiss,
}: {
  enabled: boolean
  regionRef: RefObject<HTMLElement | null>
  sheetRef: RefObject<HTMLElement | null>
  scrollRef?: RefObject<HTMLElement | null>
  y: MotionValue<number>
  onDismiss: () => void
}) {
  // The latest onDismiss, so the listeners need not re-subscribe when the caller re-renders.
  const dismiss = useRef(onDismiss)
  dismiss.current = onDismiss

  useEffect(() => {
    const region = regionRef.current
    if (!enabled || !region || !sheetRef.current) return
    let state: 'idle' | 'pending' | 'drag' = 'idle'
    let startY = 0
    let samples: { y: number; t: number }[] = []
    let settling: AnimationPlaybackControls | null = null

    // px/s over the samples that fall inside the window before the finger lifted.
    const releaseVelocity = () => {
      const now = performance.now()
      const recent = samples.filter(sample => now - sample.t <= VELOCITY_WINDOW_MS)
      if (recent.length < 2) return 0
      const first = recent[0]
      const last = recent[recent.length - 1]
      const elapsed = last.t - first.t
      return elapsed > 0 ? ((last.y - first.y) / elapsed) * 1000 : 0
    }

    const onStart = (event: TouchEvent) => {
      const list = scrollRef?.current
      const inScrolledList = !!list && list.contains(event.target as Node) && list.scrollTop > 0
      state = event.touches.length === 1 && !inScrolledList ? 'pending' : 'idle'
      startY = event.touches[0].clientY
      samples = [{ y: startY, t: performance.now() }]
      // A finger that catches the sheet while it springs back takes it from where it is.
      settling?.stop()
    }

    const onMove = (event: TouchEvent) => {
      if (state === 'idle') return
      const clientY = event.touches[0].clientY
      const dy = clientY - startY
      if (state === 'pending') {
        if (dy < -SLOP_PX) state = 'idle'
        // Claim a downward move from its first pixel: once iOS has started rubber-banding the
        // list, the move can no longer be cancelled.
        if (dy > 0) event.preventDefault()
        if (dy <= SLOP_PX) return
        state = 'drag'
      }
      event.preventDefault()
      samples.push({ y: clientY, t: performance.now() })
      y.set(dy > 0 ? dy : dy * RUBBER_BAND)
    }

    const onEnd = () => {
      if (state !== 'drag') {
        state = 'idle'
        return
      }
      state = 'idle'
      const last = samples[samples.length - 1]
      const dy = last.y - startY
      const velocity = releaseVelocity()
      // settleTarget counts toward "open" as positive, and down is toward closed.
      if (settleTarget({ from: 1, offset: -dy, velocity: -velocity }) === 0) {
        dismiss.current()
      } else {
        settling = animate(y, 0, { ...SPRINGS.snappy, velocity })
      }
    }

    region.addEventListener('touchstart', onStart, { passive: true })
    region.addEventListener('touchmove', onMove, { passive: false })
    region.addEventListener('touchend', onEnd)
    region.addEventListener('touchcancel', onEnd)
    return () => {
      region.removeEventListener('touchstart', onStart)
      region.removeEventListener('touchmove', onMove)
      region.removeEventListener('touchend', onEnd)
      region.removeEventListener('touchcancel', onEnd)
      settling?.stop()
    }
  }, [enabled, regionRef, sheetRef, scrollRef, y])
}
