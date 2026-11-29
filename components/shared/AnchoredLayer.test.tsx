// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useRef, useState } from 'react'
import AnchoredLayer from './AnchoredLayer'

// jsdom has no layout and no media queries: `wide` decides which side of `md` the test is on,
// and reduced motion is on so the layer unmounts without waiting for its exit transition.
let wide = false
beforeEach(() => {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('prefers-reduced-motion') ? true : wide,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
})
afterEach(() => {
  cleanup()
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
  render(<Harness />)
  await act(async () => {
    fireEvent.click(screen.getByText('open'))
  })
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
      fireEvent.click(screen.getByTestId('anchored-layer-backdrop'))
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

  it('closes when the handle is swiped down far enough, not on a short drag', async () => {
    await openLayer()
    const handle = screen.getByRole('dialog').firstElementChild as HTMLElement

    fireEvent.pointerDown(handle, { clientY: 100, pointerId: 1 })
    fireEvent.pointerUp(handle, { clientY: 130, pointerId: 1 })
    await settle()
    expect(screen.getByRole('dialog')).toBeTruthy()

    await act(async () => {
      fireEvent.pointerDown(handle, { clientY: 100, pointerId: 1 })
      fireEvent.pointerUp(handle, { clientY: 200, pointerId: 1 })
    })
    await settle()
    expect(screen.queryByRole('dialog')).toBeNull()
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
