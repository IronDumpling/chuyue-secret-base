// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { m } from 'motion/react'
import { renderWithMotion } from '@/test/motion'
import { useSlidingIndicator } from './useSlidingIndicator'

let resizeCallback: () => void = () => {}
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(cb: () => void) {
        resizeCallback = cb
      }
      observe() {}
      disconnect() {}
    }
  )
})
afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('data-resizing')
  vi.unstubAllGlobals()
})

let latest: ReturnType<typeof useSlidingIndicator<HTMLDivElement>>
function Menu({ active }: { active: string }) {
  latest = useSlidingIndicator<HTMLDivElement>(active, 'x')
  return (
    <div ref={latest.containerRef}>
      <button data-key="a" />
      <button data-key="b" />
    </div>
  )
}

// jsdom does no layout, so each item is given a place to be measured at.
function place(container: HTMLElement) {
  const at = { a: [0, 40], b: [50, 80] } as Record<string, number[]>
  container.querySelectorAll<HTMLElement>('[data-key]').forEach(el => {
    Object.defineProperty(el, 'offsetLeft', { configurable: true, get: () => at[el.dataset.key!][0] })
    Object.defineProperty(el, 'offsetWidth', { configurable: true, get: () => at[el.dataset.key!][1] })
  })
}

function Rendered({ active }: { active: string }) {
  const { containerRef, target } = useSlidingIndicator<HTMLDivElement>(active, 'x')
  return (
    <div ref={containerRef}>
      <m.span data-testid="indicator" initial={false} animate={target ?? { opacity: 0 }} />
      <button data-key="a" />
      <button data-key="b" />
    </div>
  )
}

const frame = () => act(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())))

describe('useSlidingIndicator', () => {
  it('shows the indicator once it is measured', async () => {
    const { container, rerender, getByTestId } = renderWithMotion(<Rendered active="a" />)
    expect(getByTestId('indicator').style.opacity).toBe('0')
    place(container)
    rerender(<Rendered active="b" />)
    await frame()
    expect(getByTestId('indicator').style.opacity).toBe('1')
    expect(getByTestId('indicator').style.width).toBe('80px')
  })

  it('targets the active item and glides to the next one', async () => {
    const { container, rerender } = render(<Menu active="a" />)
    place(container)
    await frame()
    rerender(<Menu active="b" />)
    expect(latest.target).toEqual({ opacity: 1, x: 50, width: 80 })
    expect(latest.animate).toBe(true)
  })

  it('jumps, not glides, when a resize moves the items', async () => {
    const { container, rerender } = render(<Menu active="a" />)
    place(container)
    await frame()
    rerender(<Menu active="b" />)
    expect(latest.animate).toBe(true)
    document.documentElement.setAttribute('data-resizing', '')
    act(() => resizeCallback())
    expect(latest.animate).toBe(false)
  })
})
