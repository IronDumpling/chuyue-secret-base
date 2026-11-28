'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import FolderStack, { type FolderItem } from './FolderStack'
import { bringStackIntoView, setHash } from './Versions'
import { PROLOGUE_HASH } from '@/lib/folder-stack'
import type { Dictionary } from '@/lib/i18n/dictionaries/en'


interface WorkStackProps {
  items: FolderItem[] // the prologue (if any) first, then the chapters
  hasPrologue: boolean
  // On a chapter's page, its index; on the Work's page, undefined (all closed, or the prologue).
  chapterIndex?: number
  closeHref: string // the Work's page, where closing a chapter leads
  labels: Dictionary['folderStack']
  children: ReactNode // the open chapter's text, or on the Work's page the prologue's
}

// A Work's chapters. Each chapter is a page of its own, so its tab is a link; the prologue is
// the Work page's own text and opens and closes in place (#prologue).
export default function WorkStack({ items, hasPrologue, chapterIndex, closeHref, labels, children }: WorkStackProps) {
  const onWorkPage = chapterIndex === undefined
  const [prologueOpen, setPrologueOpen] = useState(false)

  useEffect(() => {
    if (!onWorkPage || !hasPrologue) return
    const fromHash = () => setPrologueOpen(window.location.hash === PROLOGUE_HASH)
    fromHash()
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
  }, [onWorkPage, hasPrologue])

  // On the Work's page the prologue opens and closes here; everything else is a page change.
  const isLocal = useCallback(
    (index: number | null) => onWorkPage && hasPrologue && (index === 0 || (index === null && prologueOpen)),
    [onWorkPage, hasPrologue, prologueOpen]
  )
  const select = useCallback((index: number | null) => {
    const open = index === 0
    setPrologueOpen(open)
    setHash(open ? PROLOGUE_HASH : '')
    bringStackIntoView()
  }, [])

  const current = onWorkPage ? (prologueOpen ? 0 : null) : chapterIndex
  return (
    <FolderStack
      items={items}
      current={current}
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
