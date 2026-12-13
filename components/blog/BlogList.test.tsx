// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithMotion } from '@/test/motion'
import { LocaleProvider } from '@/components/shared/LocaleProvider'
import { zh } from '@/lib/i18n/dictionaries/zh'
import type { BlogPost } from '@/lib/entry-types'
import { rememberedListHref } from '@/components/shared/filter/useUrlSelection'
import BlogList from './BlogList'
import * as client from '@/lib/stats/client'

vi.mock('@/lib/stats/client', () => ({ fetchTotals: vi.fn() }))
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}))

const c = vi.mocked(client)

function post(category: BlogPost['frontMatter']['category'], group: BlogPost['frontMatter']['group'], slug: string, date: string): BlogPost {
  return {
    slug,
    frontMatter: { title: slug, category, group, date, github: [], demo: [], website: [] },
    content: '',
    lang: 'zh',
    isFallback: false,
    target: { kind: 'blog', category, slug },
    nativeLanguages: ['zh'],
    chapters: [],
  }
}

// Newest first, as the page passes them.
const POSTS = [
  post('films', 'reviews', 'march', '2026-03-10'),
  post('books', 'reviews', 'february', '2026-02-10'),
  post('moments', 'moments', 'january', '2026-01-10'),
]
const TOTALS = {
  'blog/films/march': { views: 5, reactions: 1 },
  'blog/books/february': { views: 50, reactions: 0 },
  'blog/moments/january': { views: 9, reactions: 7 },
}

beforeEach(() => {
  const noop = () => {}
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: noop, removeEventListener: noop, addListener: noop, removeListener: noop }))
  // jsdom has neither; the filter's sliding indicator measures itself with ResizeObserver.
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  sessionStorage.clear()
  window.history.replaceState(null, '', '/zh/blog/')
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

async function mount(url: string, totals: typeof TOTALS | null) {
  window.history.replaceState(null, '', url)
  c.fetchTotals.mockResolvedValue(totals)
  renderWithMotion(
    <LocaleProvider locale="zh" dictionary={zh}>
      <BlogList posts={POSTS} ratingScales={{} as never} />
    </LocaleProvider>,
  )
  await act(async () => {})
}

const titles = () => screen.getAllByRole('link').map(a => a.textContent).filter(t => ['march', 'february', 'january'].some(s => t?.includes(s)))
const order = () => titles().map(t => ['march', 'february', 'january'].find(s => t!.includes(s)))
const tap = async (el: HTMLElement) => {
  fireEvent.click(el)
  await act(async () => {})
}
const sortButton = () => screen.queryByRole('button', { name: /^排序：/ })

describe('BlogList stats and sort', () => {
  it('without totals: no sort button, no counts, grouped by month', async () => {
    await mount('/zh/blog/', null)
    expect(sortButton()).toBeNull()
    expect(screen.queryByText(/次阅读/)).toBeNull()
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(3)
  })

  it('?sort=views without totals stays newest, by month', async () => {
    await mount('/zh/blog/?sort=views', null)
    expect(order()).toEqual(['march', 'february', 'january'])
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(3)
  })

  it('?sort=views with totals: by views, no month headings, counts on every row', async () => {
    await mount('/zh/blog/?sort=views', TOTALS)
    expect(order()).toEqual(['february', 'january', 'march'])
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0)
    expect(screen.getAllByText(/次阅读/)).toHaveLength(3)
    expect(screen.getByText('9 次阅读 · 7 个表情')).toBeTruthy()
    expect(screen.getByText('50 次阅读')).toBeTruthy()
  })

  it('the button cycles the address and keeps the filter', async () => {
    await mount('/zh/blog/?group=reviews', TOTALS)
    await tap(sortButton()!)
    expect(window.location.search).toBe('?group=reviews&sort=views')
    expect(order()).toEqual(['february', 'march'])
    await tap(sortButton()!)
    expect(window.location.search).toBe('?group=reviews&sort=reactions')
    await tap(sortButton()!)
    expect(window.location.search).toBe('?group=reviews')
  })

  it('the back link remembers both filter and sort', async () => {
    await mount('/zh/blog/?group=reviews', TOTALS)
    await tap(sortButton()!)
    const href = rememberedListHref('/zh/blog/')
    expect(href).toContain('group=reviews')
    expect(href).toContain('sort=views')
  })

  it('sorting by reactions puts the most reacted first', async () => {
    await mount('/zh/blog/?sort=reactions', TOTALS)
    expect(order()).toEqual(['january', 'march', 'february'])
  })
})
