// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { useRef, useState } from 'react'
import { MotionGlobalConfig } from 'motion'
import { renderWithMotion } from '@/test/motion'
import AnchoredLayer from './AnchoredLayer'

// jsdom has no layout and no media queries: `wide` decides which side of `md` the test is on.
// Motion skips its animations in tests (vitest.setup.ts), so the layer leaves without waiting.
// `resize` moves the viewport across `md` and tells the layer, as the media query would.
let wide = false
const changes = new Set<() => void>()
beforeEach(() => {
  window.matchMedia = ((query: string) => ({
    get matches() {
      return query.includes('prefers-reduced-motion') ? false : wide
    },
    media: query,
    addEventListener: (_: string, listener: () => void) => changes.add(listener),
    removeEventListener: (_: string, listener: () => void) => changes.delete(listener),
  })) as unknown as typeof window.matchMedia
})
afterEach(() => {
  cleanup()
  changes.clear()
  MotionGlobalConfig.skipAnimations = true
  document.body.style.overflow = ''
})

function Harness() {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button ref={button} onClick={() => setOpen(true)}>
        open
      </button>
      <AnchoredLayer open={open} onClose={() => setOpen(false)} anchorRef={button} width={300} closeLabel="close" label="layer">
        <button autoFocus>first</button>
        <button>last</button>
      </AnchoredLayer>
    </>
  )
}

async function openLayer() {
  renderWithMotion(<Harness />)
  await act(async () => {
    fireEvent.click(screen.getByText('open'))
  })
}

async function resize(toWide: boolean) {
  wide = toWide
  await act(async () => changes.forEach(listener => listener()))
}

async function settle() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 20))
  })
}

describe('AnchoredLayer as a bottom sheet (narrow screens)', () => {
  beforeEach(() => {
    wide = false
  })

  it('locks the page while open and releases it when Escape closes it, handing focus back', async () => {
    await openLayer()
    expect(screen.getByRole('dialog', { name: 'layer' })).toBeTruthy()
    expect(document.body.style.overflow).toBe('hidden')

    await act(async () => {
      fireEvent.keyDown(window, { key: 'Escape' })
    })
    await settle()

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.body.style.overflow).toBe('')
    expect(document.activeElement).toBe(screen.getByText('open'))
  })

  it('closes from its close button and from the backdrop, not from a tap inside', async () => {
    await openLayer()
    fireEvent.click(screen.getByText('first'))
    expect(screen.getByRole('dialog')).toBeTruthy()

    await act(async () => {
      fireEvent.click(screen.getByLabelText('close'))
    })
    await settle()
    expect(screen.queryByRole('dialog')).toBeNull()

    await act(async () => {
      fireEvent.click(screen.getByText('open'))
    })
    await act(async () => {
      fireEvent.click(screen.getByTestId('sheet-backdrop'))
    })
    await settle()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('keeps Tab inside the sheet', async () => {
    await openLayer()
    const last = screen.getByText('last')
    last.focus()
    fireEvent.keyDown(last, { key: 'Tab' })
    // The close button comes first in the sheet, before the content.
    expect(document.activeElement).toBe(screen.getByLabelText('close'))
  })

  it('lets Tab into content inside a shadow root, and wraps from its last control', async () => {
    function ShadowHarness() {
      const button = useRef<HTMLButtonElement>(null)
      const host = (el: HTMLDivElement | null) => {
        if (!el || el.shadowRoot) return
        const root = el.attachShadow({ mode: 'open' })
        root.innerHTML = '<input aria-label="search"><button tabindex="-1">skipped</button><button>inner last</button>'
      }
      return (
        <>
          <button ref={button}>open</button>
          <AnchoredLayer open onClose={() => {}} anchorRef={button} width={300} closeLabel="close" label="layer">
            <div ref={host} />
          </AnchoredLayer>
        </>
      )
    }
    renderWithMotion(<ShadowHarness />)
    await settle()
    const close = screen.getByLabelText('close')
    close.focus()
    // Not the last control any more: the browser moves on into the shadow content.
    expect(fireEvent.keyDown(close, { key: 'Tab' })).toBe(true)
    const host = screen.getByRole('dialog').querySelector('div:not([data-testid])')!.shadowRoot!
    const innerLast = [...host.querySelectorAll('button')].pop()!
    innerLast.focus()
    fireEvent.keyDown(innerLast, { key: 'Tab' })
    expect(document.activeElement).toBe(close)
  })

  it('closes when the handle is swiped down far enough, not on a short drag', async () => {
    await openLayer()
    const handle = screen.getByTestId('sheet-handle')
    // Slow drags, so only the distance decides: the finger rests before it lifts.
    let now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const swipe = (to: number) => {
      fireEvent.touchStart(handle, { touches: [{ clientY: 100 }] })
      now += 500
      fireEvent.touchMove(handle, { touches: [{ clientY: to }] })
      now += 500
      fireEvent.touchEnd(handle, { touches: [] })
    }

    swipe(120)
    await settle()
    expect(screen.getByRole('dialog')).toBeTruthy()

    await act(async () => swipe(200))
    await settle()
    expect(screen.queryByRole('dialog')).toBeNull()
    vi.restoreAllMocks()
  })
})

describe('AnchoredLayer across `md`', () => {
  beforeEach(() => {
    wide = false
  })

  // Animations play for real here: an entrance replayed by the resize would still be at its
  // first frame when checked.
  it('crossing `md` while open shows the other layout at rest, with no entrance', async () => {
    MotionGlobalConfig.skipAnimations = false
    await openLayer()
    await resize(true)
    const popover = screen.getByRole('dialog', { name: 'layer' })
    expect(popover.style.opacity).toBe('1')
    expect(popover.style.transform).toBe('none')

    await resize(false)
    // The sheet's sliding wrapper sits outside its drag layer.
    const slider = screen.getByRole('dialog', { name: 'layer' }).parentElement!.parentElement!
    expect(slider.style.transform).toBe('none')
    expect(document.body.style.overflow).toBe('hidden')
  })
})

describe('AnchoredLayer as a popover (wide screens)', () => {
  beforeEach(() => {
    wide = true
  })

  it('does not lock the page, and Escape still closes it', async () => {
    await openLayer()
    expect(screen.getByRole('dialog', { name: 'layer' })).toBeTruthy()
    expect(document.body.style.overflow).toBe('')

    await act(async () => {
      fireEvent.keyDown(window, { key: 'Escape' })
    })
    await settle()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(screen.getByText('open'))
  })
})
