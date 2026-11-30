// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, screen, waitFor } from '@testing-library/react'
import { MotionGlobalConfig } from 'motion'
import { renderWithMotion } from '@/test/motion'
import SwapFade from './SwapFade'

// jsdom has no matchMedia; this visitor does not ask for reduced motion.
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
})
afterEach(() => {
  vi.unstubAllGlobals()
  cleanup()
  MotionGlobalConfig.skipAnimations = true
})

const wait = (ms: number) => act(() => new Promise<void>(resolve => setTimeout(resolve, ms)))

describe('SwapFade', () => {
  it('shows the new content after a swap', async () => {
    const { rerender } = renderWithMotion(<SwapFade swapKey="a">old</SwapFade>)
    await wait(50)
    rerender(<SwapFade swapKey="b">new</SwapFade>)
    await waitFor(() => expect(screen.getByText('new')).toBeTruthy())
    await waitFor(() => expect(screen.queryByText('old')).toBeNull())
  })

  it('does not animate the first swap after load', () => {
    const { rerender, container } = renderWithMotion(<SwapFade swapKey="a">old</SwapFade>)
    // Straight away, before the first frame: the client swapping the server list for the filtered one.
    rerender(<SwapFade swapKey="b">new</SwapFade>)
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull()
    expect(screen.queryByText('old')).toBeNull()
    expect(screen.getByText('new')).toBeTruthy()
  })

  it('fades the old content out, inert and hidden from readers, before the new content comes in', async () => {
    MotionGlobalConfig.skipAnimations = false
    const { rerender, container } = renderWithMotion(<SwapFade swapKey="a">old</SwapFade>)
    await wait(50)
    rerender(<SwapFade swapKey="b">new</SwapFade>)
    const leaving = container.querySelector('[aria-hidden="true"]') as HTMLElement
    expect(leaving.textContent).toBe('old')
    await waitFor(() => expect(leaving.style.pointerEvents).toBe('none'))
    expect(screen.queryByText('new')).toBeNull()
    await waitFor(() => expect(screen.getByText('new')).toBeTruthy())
    expect(screen.queryByText('old')).toBeNull()
  })
})
