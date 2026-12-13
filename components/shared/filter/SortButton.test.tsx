// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithMotion } from '@/test/motion'
import { LocaleProvider } from '@/components/shared/LocaleProvider'
import { zh } from '@/lib/i18n/dictionaries/zh'
import { en } from '@/lib/i18n/dictionaries/en'
import SortButton from './SortButton'

afterEach(cleanup)

describe('SortButton', () => {
  it('shows the current order and moves to the next on click', () => {
    const onChange = vi.fn()
    renderWithMotion(
      <LocaleProvider locale="zh" dictionary={zh}>
        <SortButton value="newest" onChange={onChange} />
      </LocaleProvider>,
    )
    const button = screen.getByRole('button', { name: '排序：最新。点击改为最多阅读' })
    expect(button.textContent).toBe('排序最新')
    fireEvent.click(button)
    expect(onChange).toHaveBeenCalledWith('views')
  })

  it('wraps from most reactions back to newest, in English too', () => {
    const onChange = vi.fn()
    renderWithMotion(
      <LocaleProvider locale="en" dictionary={en}>
        <SortButton value="reactions" onChange={onChange} />
      </LocaleProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Sorted by Most reactions. Tap for Newest' }))
    expect(onChange).toHaveBeenCalledWith('newest')
  })
})
