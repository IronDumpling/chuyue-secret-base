// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithMotion } from '@/test/motion'
import { expectFolderArrival, folderArrivalPending, takeFolderArrival } from '@/lib/motion/arrival'
import { en } from '@/lib/i18n/dictionaries/en'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { MotionGlobalConfig } from 'motion'
import { MotionProvider } from '@/components/motion/MotionProvider'
import FolderStack, { resetFolderStackHolds, type FolderItem } from './FolderStack'
import WorkStack from './Work'

const push = vi.fn()
const replace = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace }) }))

const chapters: FolderItem[] = [
  { key: '01', label: '01', title: 'The ring', href: '/zh/portfolio/novel/work/01' },
  { key: '02', label: '02', title: 'The sphere', href: '/zh/portfolio/novel/work/02' },
  { key: '03', label: '03', title: 'The secret', href: '/zh/portfolio/novel/work/03' },
]

const versions: FolderItem[] = [
  { key: 'v1', label: 'V1', title: 'First', href: '#v1' },
  { key: 'v2', label: 'V2', title: 'Second', href: '#v2' },
]

const labels = en.folderStack

// A chapter page: its own chapter open, every other choice a page of its own.
function chapterPage(current: number | null) {
  return (
    <FolderStack items={chapters} current={current} unit="chapter" labels={labels} closeHref="/zh/portfolio/novel/work">
      <p>Chapter text</p>
    </FolderStack>
  )
}

// What the click left behind once the page's handler (React's, on the root) had its turn.
let followed: boolean | null = null
// jsdom does not scroll; the tests read what the stack asked of the window.
const { scrollBy: realScrollBy, scrollTo: realScrollTo } = window
const scrollBy = vi.fn()
const scrollTo = vi.fn()
const recordClick = (event: MouseEvent) => {
  followed = !event.defaultPrevented
  // jsdom cannot navigate; the test only needs to know whether the browser would have.
  event.preventDefault()
}

beforeEach(() => {
  followed = null
  window.scrollBy = scrollBy
  window.scrollTo = scrollTo
  // jsdom has no matchMedia; the stack asks it whether the reader wants less motion.
  const noop = () => {}
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: noop, removeEventListener: noop, addListener: noop, removeListener: noop }))
  window.addEventListener('click', recordClick)
})

afterEach(() => {
  cleanup()
  // The page holds outlive a stack by up to a second; none may fire after the test ends.
  resetFolderStackHolds()
  vi.useRealTimers()
  window.removeEventListener('click', recordClick)
  push.mockReset()
  replace.mockReset()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  window.scrollBy = realScrollBy
  window.scrollTo = realScrollTo
  scrollBy.mockReset()
  scrollTo.mockReset()
  takeFolderArrival(null)
  for (const { key } of chapters) takeFolderArrival(key)
})

describe('FolderStack', () => {
  it('a chapter tab opens at once with a skeleton and then navigates without scrolling', () => {
    renderWithMotion(chapterPage(0))
    fireEvent.click(screen.getByRole('link', { name: /The sphere/ }))

    const open = screen.getByRole('region', { name: '02 · The sphere' })
    expect(open.getAttribute('aria-busy')).toBe('true')
    expect(within(open).queryByText('Chapter text')).toBeNull()
    expect(open.querySelectorAll('[data-folder-skeleton] > *')).toHaveLength(6)
    expect(push).toHaveBeenCalledWith('/zh/portfolio/novel/work/02', { scroll: false })
    expect(followed).toBe(false)
    expect(folderArrivalPending()).toBe(true)
  })

  it('a tab below a long chapter brings its folder into view before navigating', () => {
    // Read 6000px down chapter 01, whose closing leaves folder 03 5000px above the window.
    let y = 6000
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => y })
    scrollBy.mockImplementation(({ top }: { top: number }) => (y += top))
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { top: this.tagName === 'SECTION' ? -5000 + (6000 - y) : 0 } as DOMRect
    })

    try {
      renderWithMotion(chapterPage(0))
      fireEvent.click(screen.getByRole('link', { name: /The secret/ }))
    } finally {
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
    }

    expect(scrollBy).toHaveBeenCalledWith({ top: -5000, behavior: 'instant' })
    expect(push).toHaveBeenCalledWith('/zh/portfolio/novel/work/03', { scroll: false })
    expect(takeFolderArrival('03')).toEqual({ viewportTop: 0 })
  })

  it('closing a chapter shows the closed stack at once and navigates to the Work', () => {
    renderWithMotion(chapterPage(1))
    fireEvent.click(screen.getByRole('link', { name: `${labels.close} · 02` }))

    expect(screen.queryByRole('region')).toBeNull()
    expect(screen.getByRole('navigation', { name: labels.list.chapter })).toBeTruthy()
    expect(push).toHaveBeenCalledWith('/zh/portfolio/novel/work', { scroll: false })
    expect(folderArrivalPending()).toBe(true)
  })

  // The twitch the site owner saw: closing a long chapter shortened the page in one frame, so
  // a window scrolled past the new end jumped up; and the browser's scroll anchoring then chased
  // a line of text inside the shrinking folder. The page keeps its height while the folders move
  // and anchoring is off meanwhile.
  it('closing keeps the page height and holds scroll anchoring while the folders move', async () => {
    const stackHeight = () => (document.querySelector('#folder-stack section') ? 9000 : 300)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      if (this.id === 'folder-stack') return stackHeight()
      return this.querySelector('#folder-stack') ? 500 + stackHeight() : 0
    })
    const { container } = renderWithMotion(chapterPage(1))
    const holder = container as HTMLElement

    fireEvent.click(screen.getByRole('link', { name: `${labels.close} · 02` }))

    expect(holder.style.minHeight).toBe('9500px')
    expect(document.documentElement.style.overflowAnchor).toBe('none')
    // No page arrives here, so the hold goes on its one-second fallback, which is also how long
    // waitFor waits by default: give it room past that.
    await waitFor(() => expect(holder.style.minHeight).toBe(''), { timeout: 2000 })
  })

  it('arriving closed, the Work page scrolls so the stack keeps its offset', () => {
    expectFolderArrival(null, 120)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { top: this.id === 'folder-stack' ? 900 : 0 } as DOMRect
    })

    renderWithMotion(chapterPage(null))

    expect(scrollBy).toHaveBeenCalledWith({ top: 780, behavior: 'instant' })
  })

  it('a meta-click follows the link without opening', () => {
    renderWithMotion(chapterPage(0))
    fireEvent.click(screen.getByRole('link', { name: /The sphere/ }), { metaKey: true })

    expect(screen.queryByRole('region', { name: '02 · The sphere' })).toBeNull()
    expect(push).not.toHaveBeenCalled()
    expect(followed).toBe(true)
    expect(folderArrivalPending()).toBe(false)
  })

  it('on arrival the page scrolls so the folder keeps its offset', () => {
    expectFolderArrival('02', 120)
    const realRect = HTMLElement.prototype.getBoundingClientRect
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.tagName === 'SECTION' ? ({ top: 300 } as DOMRect) : realRect.call(this)
    })
    renderWithMotion(chapterPage(chapters.findIndex(c => c.key === '02')))

    expect(scrollBy).toHaveBeenCalledWith({ top: 180, behavior: 'instant' })
    expect(folderArrivalPending()).toBe(false)
    expect(screen.getByText('Chapter text')).toBeTruthy()
  })

  // A chapter's tab to the prologue lands on the Work page at #prologue. The page is built all
  // closed and the hash opens the prologue; that must happen before the first paint, so no
  // closed stack flashes at an uncorrected scroll and the arrival (scroll and fade) is not lost.
  it('arriving at #prologue opens it before the first paint, scrolled and fading in', () => {
    const work: FolderItem[] = [{ key: 'prologue', label: 'Prologue', title: 'Before', href: '/w/#prologue' }, ...chapters]
    window.history.replaceState(null, '', '/w/#prologue')
    expectFolderArrival('prologue', 120)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { top: this.tagName === 'SECTION' ? 300 : 0 } as DOMRect
    })
    // Rendered outside act, as the browser would: only what runs before flushSync returns
    // (render, commit, layout effects) is on screen at the first paint.
    const actEnv = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false
    MotionGlobalConfig.skipAnimations = false
    const host = document.body.appendChild(document.createElement('div'))
    const root = createRoot(host)
    try {
      flushSync(() =>
        root.render(
          <MotionProvider>
            <WorkStack items={work} closeHref="/w/" labels={labels}>
              <p>Prologue text</p>
            </WorkStack>
          </MotionProvider>
        )
      )
      const open = host.querySelector('section')
      expect(open?.getAttribute('aria-label')).toBe('Prologue · Before')
      expect(scrollBy).toHaveBeenCalledWith({ top: 180, behavior: 'instant' })
      expect(folderArrivalPending()).toBe(false)
      const body = open!.querySelector<HTMLElement>(':scope > div > div')
      expect(body?.style.opacity).toBe('0')
    } finally {
      root.unmount()
      host.remove()
      MotionGlobalConfig.skipAnimations = true
      ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = actEnv
      window.history.replaceState(null, '', '/')
    }
  })

  // Closing onto a Work page too short to scroll the stack back into place would clamp the
  // scroll in one frame; the page lends itself the room it lacks and gives it up on the spring.
  it('a close arriving on a short page holds the room it lacks, then eases it away', async () => {
    expectFolderArrival(null, 120)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { top: this.id === 'folder-stack' ? 900 : 0 } as DOMRect
    })
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.querySelector('#folder-stack') ? 600 : 0
    })
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(1000)

    const { container } = renderWithMotion(chapterPage(null))

    // The window is 768px tall, so it can scroll 232px and lacks 548px of the 780px it needs.
    expect((container as HTMLElement).style.minHeight).toBe('1148px')
    expect(scrollBy).toHaveBeenCalledWith({ top: 780, behavior: 'instant' })
    await waitFor(() => expect((container as HTMLElement).style.minHeight).toBe(''))
  })

  // After an arrival the open folder sits at the scroll margin, so the stack's top is just above
  // the window. Closing must not scroll to it: every folder would jump by that much first.
  it('closing a folder still in view does not scroll, even with the stack top above the window', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.id === 'folder-stack') return { top: -4, bottom: 900 } as DOMRect
      return { top: 96, bottom: 159 } as DOMRect
    })

    renderWithMotion(chapterPage(1))
    fireEvent.click(screen.getByRole('link', { name: `${labels.close} · 02` }))

    expect(scrollBy).not.toHaveBeenCalled()
    expect(scrollTo).not.toHaveBeenCalled()
    expect(takeFolderArrival(null)).toEqual({ viewportTop: -4 })
  })

  it('a version tab switches locally through onSelect', () => {
    const onSelect = vi.fn()
    renderWithMotion(
      <FolderStack items={versions} current={0} unit="version" labels={labels} onSelect={onSelect}>
        <p>Version text</p>
      </FolderStack>
    )
    fireEvent.click(screen.getByRole('link', { name: /Second/ }))

    expect(onSelect).toHaveBeenCalledWith(1)
    expect(push).not.toHaveBeenCalled()
    expect(followed).toBe(false)
    expect(folderArrivalPending()).toBe(false)
  })

  // A version tap and then a chapter tap within a second: the first choice's fallback release
  // must not let go of the hold the second one made while its skeleton still shows.
  it('a second hold within a second is not released by the first hold timer', () => {
    vi.useFakeTimers()
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      if (this.id === 'folder-stack') return 900
      return this.querySelector('#folder-stack') ? 1400 : 0
    })
    const { container } = renderWithMotion(chapterPage(0))
    const holder = container as HTMLElement

    fireEvent.click(screen.getByRole('link', { name: /The sphere/ }))
    act(() => void vi.advanceTimersByTime(600))
    fireEvent.click(screen.getByRole('link', { name: /The secret/ }))
    expect(holder.style.minHeight).toBe('1400px')

    // A second after the first tap, but not after the second.
    act(() => void vi.advanceTimersByTime(500))
    expect(holder.style.minHeight).toBe('1400px')

    act(() => void vi.advanceTimersByTime(600))
    expect(holder.style.minHeight).toBe('')
  })

  // Back to the chapter already on screen while another is on its way: the stack shows it again,
  // and the navigation under way is replaced by one to this same page, so nothing is added to
  // the history and the window does not land on the other chapter after all.
  it('tapping the current chapter while another is pending goes back to it without a new entry', () => {
    renderWithMotion(chapterPage(0))
    fireEvent.click(screen.getByRole('link', { name: /The sphere/ }))
    expect(push).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('link', { name: /The ring/ }))

    const open = screen.getByRole('region', { name: '01 · The ring' })
    expect(open.getAttribute('aria-busy')).toBeNull()
    expect(within(open).getByText('Chapter text')).toBeTruthy()
    expect(push).toHaveBeenCalledTimes(1)
    expect(replace).toHaveBeenCalledWith('/zh/portfolio/novel/work/01', { scroll: false })
    expect(followed).toBe(false)
    expect(folderArrivalPending()).toBe(false)
  })
})
