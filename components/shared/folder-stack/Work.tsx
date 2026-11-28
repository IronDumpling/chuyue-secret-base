'use client'

import { useCallback, type ReactNode } from 'react'
import FolderStack, { type FolderItem } from './FolderStack'
import { useHashChoice } from './hash'
import { PROLOGUE_HASH } from '@/lib/folder-stack'
import type { Dictionary } from '@/lib/i18n/dictionaries/en'

interface WorkStackProps {
  items: FolderItem[] // the prologue (if any, key 'prologue') first, then the chapters
  // On a chapter's page, its index; on the Work's page, undefined (all closed, or the prologue).
  chapterIndex?: number
  closeHref: string // the Work's page, where closing a chapter leads
  labels: Dictionary['folderStack']
  children: ReactNode // the open chapter's text, or on the Work's page the prologue's
}

const hashOfPrologue = (open: boolean) => (open ? PROLOGUE_HASH : '')
const prologueFromHash = (hash: string) => hash === PROLOGUE_HASH

// A Work's chapters. Each chapter is a page of its own, so its tab is a link; the prologue is
// the Work page's own text and opens and closes in place (#prologue).
export default function WorkStack({ items, chapterIndex, closeHref, labels, children }: WorkStackProps) {
  const onWorkPage = chapterIndex === undefined
  const hasPrologue = items[0]?.key === 'prologue'
  const [hashOpen, setPrologueOpen] = useHashChoice(prologueFromHash, hashOfPrologue)
  const prologueOpen = onWorkPage && hasPrologue && hashOpen

  // On the Work's page the prologue opens and closes here; everything else is a page change.
  const isLocal = useCallback(
    (index: number | null) => onWorkPage && hasPrologue && (index === 0 || (index === null && prologueOpen)),
    [onWorkPage, hasPrologue, prologueOpen]
  )
  const select = useCallback((index: number | null) => setPrologueOpen(index === 0), [setPrologueOpen])

  return (
    <FolderStack
      items={items}
      current={onWorkPage ? (prologueOpen ? 0 : null) : chapterIndex}
      unit="chapter"
      labels={labels}
      onSelect={select}
      isLocal={isLocal}
      closeHref={closeHref}
    >
      {children}
    </FolderStack>
  )
}
