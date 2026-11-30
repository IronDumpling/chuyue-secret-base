// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'
import { renderWithMotion } from '@/test/motion'
import { LocaleProvider } from '@/components/shared/LocaleProvider'
import { en } from '@/lib/i18n/dictionaries/en'
import ImageLightbox from './ImageLightbox'

beforeEach(() => {
  // jsdom has no media queries; the preview asks whether the screen is touch and Motion
  // watches for reduced motion.
  window.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  // The poster-share hook runs when a download target is given; keep the network and the share
  // sheet out of it.
  Object.defineProperty(navigator, 'share', { value: vi.fn(), configurable: true })
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, blob: async () => new Blob(['jpeg']) })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.body.style.overflow = ''
})

function lightbox(isOpen: boolean) {
  return (
    <LocaleProvider locale="en" dictionary={en}>
      <ImageLightbox images={['/a.jpg']} isOpen={isOpen} onClose={() => {}} />
    </LocaleProvider>
  )
}

// The preview has no dialog role, so its close button stands for the whole layer.
const layer = () => screen.queryByRole('button', { name: en.share.close })

describe('ImageLightbox', () => {
  it('the preview unmounts after closing', async () => {
    const { rerender } = renderWithMotion(lightbox(true))
    expect(layer()).not.toBeNull()

    rerender(lightbox(false))
    // Animations are skipped here, so the exit ends as soon as Motion notices; a fixed timer
    // longer than the timeout would still be pending.
    await waitFor(() => expect(layer()).toBeNull(), { timeout: 100 })
  })
})
