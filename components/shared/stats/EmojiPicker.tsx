'use client'

import { useEffect, useRef } from 'react'
import { useLocale } from '@/components/shared/LocaleProvider'
import { withBasePath } from '@/lib/utils'

// emoji-picker-element, loaded only when the picker first opens. Its data is served from
// public/emoji/ (scripts/copy-emoji-data.ts), and its colours come from globals.css.
export default function EmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  const host = useRef<HTMLDivElement>(null)
  const locale = useLocale()
  const latest = useRef(onPick)
  latest.current = onPick

  useEffect(() => {
    let gone = false
    let el: HTMLElement | undefined
    let frame = 0
    ;(async () => {
      const { default: Picker } = await import('emoji-picker-element/picker.js')
      const i18n = locale === 'zh' ? (await import('emoji-picker-element/i18n/zh_CN.js')).default : undefined
      if (gone) return
      el = new Picker({ locale, dataSource: withBasePath(`/emoji/${locale}.json`), ...(i18n ? { i18n } : {}) })
      el.className = document.documentElement.classList.contains('dark') ? 'dark' : 'light'
      el.addEventListener('emoji-click', e => {
        const unicode = (e as CustomEvent<{ unicode?: string }>).detail.unicode
        if (unicode) latest.current(unicode)
      })
      host.current?.appendChild(el)
      // Start the keyboard in the search box. The picker draws its shadow content a moment after
      // it is attached, so look for the box for a few frames.
      let tries = 0
      const focusSearch = () => {
        const search = el?.shadowRoot?.querySelector<HTMLInputElement>('#search')
        if (search) search.focus({ preventScroll: true })
        else if (!gone && tries++ < 30) frame = requestAnimationFrame(focusSearch)
      }
      focusSearch()
    })()
    return () => {
      gone = true
      cancelAnimationFrame(frame)
      el?.remove()
    }
  }, [locale])

  return <div ref={host} className="emoji-picker-host h-[360px] pt-6 md:pt-0" />
}
