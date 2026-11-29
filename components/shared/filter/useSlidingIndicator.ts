'use client'

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

// `opacity: 1` rides with every position: the indicator's resting state is `{ opacity: 0 }` while
// nothing is measured, and a target without the key would leave it invisible.
export type IndicatorTarget =
  | { opacity: 1; x: number; width: number }
  | { opacity: 1; y: number; height: number }
  | null

// A single element that slides to whichever menu item is active, instead of every item
// switching its own background. The container must be `position: relative` and each item
// carries `data-key`; the indicator is an absolutely positioned `m.div` that takes `target`
// as its `animate` (or `{ opacity: 0 }` while there is none) with `initial={false}`, and glides
// on a spring only while `animate` is true.
export function useSlidingIndicator<T extends HTMLElement>(
  activeKey: string | null,
  axis: 'x' | 'y'
): { containerRef: RefObject<T>; target: IndicatorTarget; animate: boolean } {
  const containerRef = useRef<T>(null)
  const [state, setState] = useState<{ target: IndicatorTarget; animate: boolean }>({
    target: null,
    animate: false,
  })
  // The first position is set without gliding, otherwise the indicator would fly in
  // from the corner on page load.
  const armed = useRef(false)

  useLayoutEffect(() => {
    const container = containerRef.current
    const set = (target: IndicatorTarget) => {
      // A window drag moves every item at once; gliding would trail behind it. The attribute is
      // read here, as the measurement happens, because a hook watching it learns of it one render late.
      const animate = armed.current && !document.documentElement.hasAttribute('data-resizing')
      setState(prev => (sameTarget(prev.target, target) && prev.animate === animate ? prev : { target, animate }))
    }
    if (!container || activeKey === null) {
      set(null)
      return
    }
    const measure = () => {
      const item = Array.from(container.querySelectorAll<HTMLElement>('[data-key]')).find(
        el => el.dataset.key === activeKey
      )
      if (!item) return set(null)
      set(
        axis === 'x'
          ? { opacity: 1, x: item.offsetLeft, width: item.offsetWidth }
          : { opacity: 1, y: item.offsetTop, height: item.offsetHeight }
      )
    }
    measure()
    // Labels and the container change width with the window and with fonts loading.
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    return () => observer.disconnect()
  }, [activeKey, axis])

  useEffect(() => {
    const frame = requestAnimationFrame(() => (armed.current = true))
    return () => cancelAnimationFrame(frame)
  }, [])

  return { containerRef, target: state.target, animate: state.animate }
}

function sameTarget(a: IndicatorTarget, b: IndicatorTarget): boolean {
  if (a === null || b === null) return a === b
  return JSON.stringify(a) === JSON.stringify(b)
}
