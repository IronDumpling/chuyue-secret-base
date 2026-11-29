// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { MotionGlobalConfig } from 'motion'
import { renderWithMotion } from '@/test/motion'
import { LocaleProvider } from '@/components/shared/LocaleProvider'
import { en } from '@/lib/i18n/dictionaries/en'
import type { TocNode } from '@/lib/toc'
import TocFloating from './TocFloating'

// jsdom has no media queries: `wide` decides which side of `md` the viewport is on, and `resize`
// moves it across, telling the component as the media query would.
let wide = false
const changes = new Set<() => void>()
beforeEach(() => {
  wide = false
  window.matchMedia = ((query: string) => ({
    get matches() {
      return query.includes('prefers-reduced-motion') ? false : wide
    },
    media: query,
    addEventListener: (_: string, listener: () => void) => changes.add(listener),
    removeEventListener: (_: string, listener: () => void) => changes.delete(listener),
  })) as unknown as typeof window.matchMedia
})
afterEach(() => {
  cleanup()
  changes.clear()
  MotionGlobalConfig.skipAnimations = true
  document.body.style.overflow = ''
})

async function resize(toWide: boolean) {
  wide = toWide
  await act(async () => changes.forEach(listener => listener()))
}

const tree: TocNode[] = [{ id: 'one', text: 'One', level: 2, children: [] }]

describe('TocFloating drawer', () => {
  // Animations play for real here: an entrance or exit replayed by the resize would still be
  // under way when checked.
  it('crossing `md` while open drops or shows the drawer as it stands, and the lock follows', async () => {
    renderWithMotion(
      <LocaleProvider locale="en" dictionary={en}>
        <TocFloating tree={tree} activeId={null} onNavigate={() => {}} labels={en.toc} />
      </LocaleProvider>
    )
    await act(async () => {
      fireEvent.click(screen.getByLabelText(en.readAloud.menu))
    })
    await act(async () => {
      fireEvent.click(screen.getByLabelText(en.toc.open))
    })
    expect(screen.getByRole('dialog', { name: en.toc.title })).toBeTruthy()
    expect(document.body.style.overflow).toBe('hidden')

    MotionGlobalConfig.skipAnimations = false
    // Phone to tablet: the drawer goes at once, with no exit sliding over the sidebar.
    await resize(true)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.body.style.overflow).toBe('')

    // Tablet to phone: the drawer is back at rest, not sliding up again.
    await resize(false)
    const drawer = screen.getByRole('dialog', { name: en.toc.title })
    // The sheet's sliding wrapper sits outside its drag layer.
    expect(drawer.parentElement!.parentElement!.style.transform).toBe('none')
    expect(document.body.style.overflow).toBe('hidden')
  })
})

function renderFloating() {
  return renderWithMotion(
    <LocaleProvider locale="en" dictionary={en}>
      <TocFloating tree={tree} activeId={null} onNavigate={() => {}} labels={en.toc} />
    </LocaleProvider>
  )
}
const click = (label: string) => act(async () => void fireEvent.click(screen.getByLabelText(label)))

describe('TocFloating dial', () => {
  it('the dial unmounts after closing and remounts when reopened during its exit', async () => {
    renderFloating()
    await click(en.readAloud.menu)
    expect(screen.getByLabelText(en.toc.open)).toBeTruthy()

    await click(en.readAloud.closeMenu)
    expect(screen.queryByLabelText(en.toc.open)).toBeNull()

    // Real springs, so the exit is still under way when the menu is opened again.
    MotionGlobalConfig.skipAnimations = false
    await click(en.readAloud.menu)
    await click(en.readAloud.closeMenu)
    await click(en.readAloud.menu)
    expect(screen.getByLabelText(en.toc.open)).toBeTruthy()
    expect(screen.getAllByLabelText(en.toc.open)).toHaveLength(1)
  })
})

describe('TocFloating tablet panel', () => {
  async function openPanel() {
    await click(en.readAloud.menu)
    await click(en.toc.open)
  }

  it('the panel is not rendered after Escape', async () => {
    wide = true
    renderFloating()
    await openPanel()
    expect(screen.getByRole('navigation', { name: en.toc.title })).toBeTruthy()

    await act(async () => void fireEvent.keyDown(document, { key: 'Escape' }))
    expect(screen.queryByRole('navigation', { name: en.toc.title })).toBeNull()
  })

  it('crossing `md` while open mounts the panel at rest', async () => {
    renderFloating()
    await openPanel()
    MotionGlobalConfig.skipAnimations = false
    await resize(true)
    const panel = screen.getByRole('navigation', { name: en.toc.title })
    expect(panel.style.transform).toBe('none')
  })
})
