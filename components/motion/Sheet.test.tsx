// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { useRef } from 'react'
import { renderWithMotion } from '@/test/motion'
import { Sheet } from './Sheet'

// The drag measures speed from performance.now, so each test says when every touch happens.
let now = 0
beforeEach(() => {
  now = 0
  vi.spyOn(performance, 'now').mockImplementation(() => now)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
  document.body.style.overflow = ''
})

// One finger down at `from`, moved to `to` after `moveMs`, lifted `upMs` after that.
function drag(target: Element, from: number, to: number, moveMs = 500, upMs = 500) {
  fireEvent.touchStart(target, { touches: [{ clientY: from }] })
  now += moveMs
  fireEvent.touchMove(target, { touches: [{ clientY: to }] })
  now += upMs
  fireEvent.touchEnd(target, { touches: [] })
}

function Harness({ open, onClose }: { open: boolean; onClose: () => void }) {
  const list = useRef<HTMLDivElement>(null)
  return (
    <Sheet open={open} onClose={onClose} dragFrom="sheet" scrollRef={list} panelProps={{ role: 'dialog' }}>
      <div ref={list} data-testid="list">
        <a href="#a">entry</a>
      </div>
    </Sheet>
  )
}

describe('Sheet', () => {
  it('closes after a 29px pull down on the handle', () => {
    const onClose = vi.fn()
    renderWithMotion(<Sheet open onClose={onClose} dragFrom="handle">content</Sheet>)
    drag(screen.getByTestId('sheet-handle'), 100, 129)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('stays open after a 28px pull', () => {
    const onClose = vi.fn()
    renderWithMotion(<Sheet open onClose={onClose} dragFrom="handle">content</Sheet>)
    drag(screen.getByTestId('sheet-handle'), 100, 128)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('closes on a quick short flick', () => {
    vi.useFakeTimers()
    // Fake timers may bring their own clock; the touches still follow this one.
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const onClose = vi.fn()
    renderWithMotion(<Sheet open onClose={onClose} dragFrom="handle">content</Sheet>)
    // 10px in 10ms, lifted 10ms later: 1000px/s, well past a flick, though far short of 28px.
    drag(screen.getByTestId('sheet-handle'), 100, 110, 10, 10)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('inside the scroll list, a downward drag scrolls while the list is not at its top', () => {
    const onClose = vi.fn()
    renderWithMotion(<Harness open onClose={onClose} />)
    const list = screen.getByTestId('list')
    Object.defineProperty(list, 'scrollTop', { value: 50, configurable: true })
    drag(screen.getByText('entry'), 100, 300)
    expect(onClose).not.toHaveBeenCalled()

    // Back at its top, the same drag takes the sheet.
    Object.defineProperty(list, 'scrollTop', { value: 0, configurable: true })
    drag(screen.getByText('entry'), 100, 300)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('locks the page while open', async () => {
    const { rerender } = renderWithMotion(<Harness open onClose={() => {}} />)
    expect(document.body.style.overflow).toBe('hidden')
    rerender(<Harness open={false} onClose={() => {}} />)
    expect(document.body.style.overflow).toBe('')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 200 })
  })

  it('reopening during the exit keeps it mounted', async () => {
    const { rerender } = renderWithMotion(<Harness open onClose={() => {}} />)
    const panel = screen.getByRole('dialog')
    await act(async () => {
      rerender(<Harness open={false} onClose={() => {}} />)
      rerender(<Harness open onClose={() => {}} />)
    })
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 50))
    })
    expect(screen.getByRole('dialog')).toBe(panel)
    expect(screen.getAllByTestId('sheet-backdrop')).toHaveLength(1)
  })
})
