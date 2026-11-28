'use client'

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import TableOfContents from '@/components/shared/toc/TableOfContents'
import { CONTENT_ID } from '@/components/shared/read-aloud/extract'
import { glideTo } from '@/lib/smooth-scroll'
import { FOLDER_STACK_ID, versionFromHash, versionHash } from '@/lib/folder-stack'
import type { TocHeading } from '@/lib/rehype-collect-headings'
import type { Dictionary } from '@/lib/i18n/dictionaries/en'
import FolderStack, { type FolderItem } from './FolderStack'
import { canAnimateFolders } from './transition'

// Which version of a Project is open, or null when all are closed. Shared by the stack in the
// body column and the table of contents in the gutter, which sit in different parts of the page.
const ActiveVersion = createContext<{ active: number | null; select: (index: number | null) => void } | null>(null)

// Puts the top of the stack in view, when the reader has scrolled past it. Inside an animated
// step the jump is part of the transition; without one, glide there.
export function bringStackIntoView() {
  const stack = document.getElementById(FOLDER_STACK_ID)
  if (!stack) return
  const margin = parseFloat(getComputedStyle(stack).scrollMarginTop) || 0
  const top = stack.getBoundingClientRect().top + window.scrollY - margin
  if (window.scrollY <= top) return
  if (canAnimateFolders()) window.scrollTo({ top, behavior: 'instant' })
  else glideTo(top)
}

// Replaces the address's hash without adding a history step: opening and closing folders is
// not navigation, Back should leave the page.
export function setHash(hash: string) {
  const { pathname, search } = window.location
  window.history.replaceState(window.history.state, '', `${pathname}${search}${hash}`)
}

interface VersionsProviderProps {
  count: number
  children: ReactNode
}

// The stack starts closed, as a list to choose from; #v2 in the address opens version 2.
export function VersionsProvider({ count, children }: VersionsProviderProps) {
  const [active, setActive] = useState<number | null>(null)

  useEffect(() => {
    const fromHash = () => setActive(versionFromHash(window.location.hash, count))
    fromHash()
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
  }, [count])

  const select = useCallback((index: number | null) => {
    setActive(index)
    setHash(index === null ? '' : versionHash(index))
    bringStackIntoView()
  }, [])

  return <ActiveVersion.Provider value={{ active, select }}>{children}</ActiveVersion.Provider>
}

function useActiveVersion() {
  const value = useContext(ActiveVersion)
  if (!value) throw new Error('Version components must sit inside VersionsProvider')
  return value
}

interface VersionStackProps {
  items: FolderItem[]
  panels: ReactNode[] // one rendered body per version, in order
  labels: Dictionary['folderStack']
}

// Every version is rendered on the server (the site is a static export), and only the open one
// is shown. The hidden ones are skipped by read-aloud, which reads only CONTENT_ID's visible text.
export function VersionStack({ items, panels, labels }: VersionStackProps) {
  const { active, select } = useActiveVersion()
  return (
    <FolderStack items={items} current={active} unit="version" labels={labels} onSelect={select}>
      <div id={active === null ? undefined : CONTENT_ID}>
        {panels.map((panel, i) => (
          <div key={items[i].key} hidden={i !== active} data-read-aloud-skip={i !== active ? '' : undefined}>
            {panel}
          </div>
        ))}
      </div>
    </FolderStack>
  )
}

interface VersionTocProps {
  headings: TocHeading[][] // per version, ids already prefixed v{n}-
  labels: Dictionary['toc']
  variant: 'sidebar' | 'floating'
}

// The table of contents lists only the open version's headings, and nothing while all are closed.
export function VersionToc({ headings, labels, variant }: VersionTocProps) {
  const { active } = useActiveVersion()
  return <TableOfContents headings={active === null ? [] : (headings[active] ?? [])} labels={labels} variant={variant} />
}
