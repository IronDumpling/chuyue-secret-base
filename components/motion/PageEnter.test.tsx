// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup } from '@testing-library/react'
import { MotionGlobalConfig } from 'motion'
import { renderWithMotion } from '@/test/motion'
import { expectFolderArrival } from '@/lib/motion/arrival'
import { PageEnter } from './PageEnter'

afterEach(() => {
  cleanup()
  MotionGlobalConfig.skipAnimations = true
})

// Lets the wrapper's entrance run for real and finish.
async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 1500))
  })
}

describe('PageEnter', () => {
  it('PageEnter leaves no transform or opacity on the wrapper once settled', async () => {
    MotionGlobalConfig.skipAnimations = false
    const { getByTestId } = renderWithMotion(
      <PageEnter>
        <p data-testid="child">page</p>
      </PageEnter>,
    )
    await settle()
    const wrapper = getByTestId('child').parentElement!
    expect(['', 'none']).toContain(wrapper.style.transform)
    expect(['', '1']).toContain(wrapper.style.opacity)
    expect(wrapper.style.willChange).toBe('')
  })

  it('PageEnter starts hidden, then shows the page', () => {
    MotionGlobalConfig.skipAnimations = false
    const { getByTestId } = renderWithMotion(
      <PageEnter>
        <p data-testid="child">page</p>
      </PageEnter>,
    )
    expect(getByTestId('child').parentElement!.style.opacity).toBe('0')
  })

  it('PageEnter does not fade the page while a folder arrival is pending', () => {
    MotionGlobalConfig.skipAnimations = false
    expectFolderArrival(null, 0)
    const { getByTestId } = renderWithMotion(
      <PageEnter>
        <p data-testid="child">page</p>
      </PageEnter>,
    )
    expect(getByTestId('child').parentElement!.style.opacity).not.toBe('0')
  })
})
