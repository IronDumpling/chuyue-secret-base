'use client'

import { createContext, useCallback, useContext, type ReactNode } from 'react'
import TableOfContents from '@/components/shared/toc/TableOfContents'
import { CONTENT_ID } from '@/components/shared/read-aloud/extract'
import { versionFromHash, versionHash } from '@/lib/folder-stack'
import type { TocHeading } from '@/lib/rehype-collect-headings'
import type { Dictionary } from '@/lib/i18n/dictionaries/en'
import FolderStack, { type FolderItem } from './FolderStack'
import { useHashChoice } from './hash'

// Which version of a Project is open, or null when all are closed. Shared by the stack in the
// body column and the table of contents in the gutter, which sit in different parts of the page.
const ActiveVersion = createContext<{ active: number | null; select: (index: number | null) => void } | null>(null)

// The stack starts closed, as a list to choose from; #v2 in the address opens version 2.
export function VersionsProvider({ count, children }: { count: number; children: ReactNode }) {
  const parse = useCallback((hash: string) => versionFromHash(hash, count), [count])
  const [active, select] = useHashChoice(parse, hashOfVersion)
  return <ActiveVersion.Provider value={{ active, select }}>{children}</ActiveVersion.Provider>
}

const hashOfVersion = (index: number | null) => (index === null ? '' : versionHash(index))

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
        {panels.map((panel, i) => {
          const hidden = i !== active
          return (
            <div key={items[i].key} hidden={hidden} data-read-aloud-skip={hidden ? '' : undefined}>
              {panel}
            </div>
          )
        })}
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
