// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LocaleProvider } from '@/components/shared/LocaleProvider'
import { en } from '@/lib/i18n/dictionaries/en'
import EmojiPicker from './EmojiPicker'

// A stand-in for emoji-picker-element: a custom element with its search box in a shadow root.
vi.mock('emoji-picker-element/picker.js', () => {
  class FakePicker extends HTMLElement {
    constructor() {
      super()
      this.attachShadow({ mode: 'open' }).innerHTML = '<input id="search" aria-label="Search">'
    }
  }
  if (!customElements.get('fake-emoji-picker')) customElements.define('fake-emoji-picker', FakePicker)
  return { default: FakePicker }
})

afterEach(cleanup)

describe('EmojiPicker', () => {
  it('puts focus in the search box once it has loaded, so the keyboard starts inside it', async () => {
    const { container } = render(
      <LocaleProvider locale="en" dictionary={en}>
        <EmojiPicker onPick={() => {}} />
      </LocaleProvider>,
    )
    await act(async () => {})
    const picker = container.querySelector('fake-emoji-picker') as HTMLElement
    expect(picker).toBeTruthy()
    await waitFor(() => expect(picker.shadowRoot!.activeElement?.id).toBe('search'))
  })
})
