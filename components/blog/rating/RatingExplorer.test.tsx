// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LocaleProvider } from '@/components/shared/LocaleProvider'
import { en } from '@/lib/i18n/dictionaries/en'
import { SCORES, type RatingScale } from '@/lib/ratings'
import RatingExplorer from './RatingExplorer'

afterEach(cleanup)

const scale = {
  tiers: Object.fromEntries(SCORES.map(n => [n, { name: `Tier ${n}`, definition: `Meaning ${n}` }])),
} as RatingScale

function mount() {
  window.matchMedia = (() => ({ matches: false })) as unknown as typeof window.matchMedia
  render(
    <LocaleProvider locale="en" dictionary={en}>
      <RatingExplorer scale={scale} categoryName="Books" postScore={8} />
    </LocaleProvider>
  )
  return screen.getByRole('slider') as HTMLInputElement
}

describe('RatingExplorer', () => {
  it('ends on the rounded score after a drag is released between two', async () => {
    const slider = mount()

    fireEvent.pointerDown(slider)
    fireEvent.change(slider, { target: { value: '5.4' } })
    expect(Number(slider.value)).toBeCloseTo(5.4)
    fireEvent.pointerUp(window)

    await waitFor(() => expect(Number(slider.value)).toBe(5))
  })

  it('moves to a score a key step away', async () => {
    const slider = mount()

    fireEvent.keyDown(slider, { key: 'ArrowRight' })

    await waitFor(() => expect(Number(slider.value)).toBe(9))
  })
})
