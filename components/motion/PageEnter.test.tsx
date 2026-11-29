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

// Order matters in this file: the first test is the first PageEnter mounted since the module
// loaded (a hard load of the site), and every later one stands for a client-side navigation.
describe('PageEnter', () => {
  it('PageEnter shows the first page of a hard load as it is, with no fade in the HTML', () => {
    MotionGlobalConfig.skipAnimations = false
    const { getByTestId } = renderWithMotion(
      <PageEnter>
        <p data-testid="child">page</p>
      </PageEnter>,
    )
    expect(getByTestId('child').parentElement!.getAttribute('style') ?? '').not.toMatch(/opacity|transform/)
  })

  it('PageEnter leaves no transform or opacity on the wrapper once settled', async () => {
    MotionGlobalConfig.skipAnimations = false
    const { getByTestId } = renderWithMotion(
      <PageEnter>
        <p data-testid="child">page</p>
      </PageEnter>,
    )
    await settle()
    const style = getByTestId('child').parentElement!.getAttribute('style') ?? ''
    expect(style).not.toMatch(/opacity|transform|will-change/)
  })

  it('PageEnter starts a client-side navigation hidden, then shows the page', () => {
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
