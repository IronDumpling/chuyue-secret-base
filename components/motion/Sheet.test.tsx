// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { useRef } from 'react'
import { MotionGlobalConfig } from 'motion'
import { MotionConfig } from 'motion/react'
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
  MotionGlobalConfig.skipAnimations = true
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

// The element that slides in and out: the panel's wrapper, outside the drag layer.
const slider = () => screen.getByRole('dialog').parentElement!.parentElement!

// The tests that watch an animation while it runs have Motion play it for real, on the real
// clock (the drag tests freeze performance.now, which Motion's frames also read).
function playAnimations() {
  vi.restoreAllMocks()
  MotionGlobalConfig.skipAnimations = false
}

// Every animation inside takes `seconds`.
function Animated({ seconds, children }: { seconds: number; children: React.ReactNode }) {
  return <MotionConfig transition={{ duration: seconds }}>{children}</MotionConfig>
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
    playAnimations()
    const ui = (open: boolean) => (
      <Animated seconds={0.3}>
        <Harness open={open} onClose={() => {}} />
      </Animated>
    )
    const { rerender } = renderWithMotion(ui(true))
    // Let the entrance finish, so the exit starts from rest.
    await waitFor(() => expect(slider().style.transform).toBe('none'), { timeout: 1000 })
    const panel = screen.getByRole('dialog')

    await act(async () => rerender(ui(false)))
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 60))
    })
    // Partway out: still in the page, on its way down.
    expect(screen.getByRole('dialog')).toBe(panel)
    expect(slider().style.transform).toMatch(/translateY\(\d/)

    await act(async () => rerender(ui(true)))
    expect(screen.getByRole('dialog')).toBe(panel)
    expect(screen.getAllByTestId('sheet-backdrop')).toHaveLength(1)
    await waitFor(() => expect(slider().style.transform).toBe('none'), { timeout: 1000 })
    expect(screen.getByRole('dialog')).toBe(panel)
  })

  it('opening slides it up from below', async () => {
    playAnimations()
    const ui = (open: boolean) => (
      <Animated seconds={10}>
        <Harness open={open} onClose={() => {}} />
      </Animated>
    )
    const { rerender } = renderWithMotion(ui(false))
    await act(async () => rerender(ui(true)))
    // A busy machine can let a frame of the ten-second slide run before this looks, so the
    // sheet is anywhere in its first percent from the bottom.
    const offset = parseFloat(/translateY\(([\d.]+)%\)/.exec(slider().style.transform)?.[1] ?? 'NaN')
    expect(offset).toBeGreaterThan(99)
  })

  it('mounting already open (a resize across a breakpoint) shows it at rest, with no entrance', async () => {
    playAnimations()
    await act(async () => {
      renderWithMotion(
        <Animated seconds={10}>
          <Harness open onClose={() => {}} />
        </Animated>
      )
    })
    expect(slider().style.transform).toBe('none')
    expect(screen.getByTestId('sheet-backdrop').style.opacity).toBe('1')
  })

  it('a closing sheet lets taps through to the page while it leaves', async () => {
    playAnimations()
    const ui = (open: boolean) => (
      <Animated seconds={0.3}>
        <Harness open={open} onClose={() => {}} />
      </Animated>
    )
    const { rerender } = renderWithMotion(ui(true))
    await waitFor(() => expect(slider().style.transform).toBe('none'), { timeout: 1000 })

    await act(async () => rerender(ui(false)))
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 60))
    })
    // Partway out, neither the dimmed page nor the panel takes the next tap.
    expect(screen.getByTestId('sheet-backdrop').style.pointerEvents).toBe('none')
    expect(slider().style.pointerEvents).toBe('none')
  })
})
