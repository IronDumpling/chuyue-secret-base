'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useLayoutEffect, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import {
  canAnimateFolders,
  folderArrived,
  folderTabTransitionName,
  folderTransitionName,
  waitForFolder,
  withFolderTransition,
  type FolderSwap,
} from './transition'
import { FOLDER_STACK_ID, hasStack, stackLayout } from '@/lib/folder-stack'
import type { Dictionary } from '@/lib/i18n/dictionaries/en'

export type FolderUnit = 'version' | 'chapter'

export interface FolderItem {
  key: string // stable within the stack: 'v2', '01', 'prologue'
  label: string // tab text: V2, 01, 第一幕, 序
  title: string
  href: string // site path as localePath gives it (Link adds the base path), or #v2 for a version
}

interface FolderStackProps {
  items: FolderItem[]
  current: number | null // the open folder, or null when all are closed (the stack is a contents list)
  unit: FolderUnit
  labels: Dictionary['folderStack']
  // Opens a folder (or closes the open one, with null) on this page. `isLocal` says which
  // choices it handles; the others follow their tab's link to another page (a chapter).
  onSelect?: (index: number | null) => void
  isLocal?: (index: number | null) => boolean
  // Where closing leads when it is not handled here: a chapter closes back to its Work's page.
  closeHref?: string
  children: ReactNode // the open folder's text
}

// Every animated part of the stack shares the `fs` class, which app/globals.css styles.
const morph = (name: string, kind = 'fs') => ({ viewTransitionName: name, viewTransitionClass: kind }) as CSSProperties

const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, k) => String(values[k] ?? ''))

// The pile, as real folders lie: each one is a little in front of the one before it, and its
// tab (the raised label at its top left) stands over the bottom of that one. Every folder but
// the last leaves --fs-tab of room at its bottom for the next tab, so no text is covered.
//
// The folders are card stock, one step off the page: in light mode a cool grey card on the white
// page, the open folder white and lifted by its shadow; in dark mode, where shadows do not
// show, nearer means lighter: page, then closed folders, then the open one. The accent colour
// marks only the open folder's tab. (Whole class names: Tailwind only generates what it finds
// written out.)
const CLOSED =
  'group/folder relative block border border-slate-300/80 bg-slate-100 px-4 pt-2.5 text-sm text-slate-700 transition duration-200 ease-out hover:-translate-y-1 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 dark:border-white/10 dark:bg-[#18202d] dark:text-slate-300 dark:hover:bg-[#1d2636] dark:hover:text-white motion-reduce:transform-none'
// A folder with others in front of it shows only its top; the front folder of the pile shows
// whole: taller than the folders above it, whose lower parts are hidden behind the next one,
// with the shadow an open folder has below it.
const BEHIND =
  'rounded-t-xl border-b-0 pb-[calc(var(--fs-tab)+0.5rem)] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_-3px_8px_-6px_rgba(15,23,42,0.25)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_-3px_8px_-5px_rgba(0,0,0,0.6)]'
const FRONT =
  'rounded-xl pb-[calc(var(--fs-tab)+1.75rem)] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_-3px_8px_-6px_rgba(15,23,42,0.25),0_14px_28px_-18px_rgba(15,23,42,0.35)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_-3px_8px_-5px_rgba(0,0,0,0.6),0_16px_30px_-16px_rgba(0,0,0,0.7)]'
const TAB =
  'absolute -top-[var(--fs-tab)] left-3 flex h-[var(--fs-tab)] max-w-[60%] items-center gap-2 rounded-t-lg border border-b-0 px-3 text-xs font-semibold tabular-nums'
// A closed folder's tab is the same card as its folder, and follows it on hover.
const CLOSED_TAB =
  'border-slate-300/80 bg-slate-100 text-slate-500 transition-colors duration-200 group-hover/folder:bg-slate-50 group-hover/folder:text-primary-600 dark:border-white/10 dark:bg-[#18202d] dark:text-slate-400 dark:group-hover/folder:bg-[#1d2636] dark:group-hover/folder:text-primary-400'
const CLOSED_JOIN = 'bg-slate-100 group-hover/folder:bg-slate-50 dark:bg-[#18202d] dark:group-hover/folder:bg-[#1d2636]'
// The open folder's tab is its close button: clicking it puts the folder back in the pile. A
// line of the accent colour along its top says which folder is open.
const OPEN_TAB =
  'border-slate-200 bg-white text-primary-600 shadow-[inset_0_2px_0_theme(colors.primary.500)] transition-colors hover:bg-primary-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 dark:border-white/10 dark:bg-gray-800 dark:text-primary-300 dark:shadow-[inset_0_2px_0_theme(colors.primary.400)] dark:hover:bg-gray-700'
const OPEN_JOIN = 'bg-white dark:bg-gray-800'
const OPEN =
  'relative rounded-xl border border-slate-200 bg-white shadow-[0_-4px_12px_-8px_rgba(15,23,42,0.25),0_20px_44px_-22px_rgba(15,23,42,0.4)] dark:border-white/10 dark:bg-gray-800 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_20px_44px_-18px_rgba(0,0,0,0.75)]'
// The tab is drawn over the folder's top border, so the two read as one piece of card.
const TAB_JOIN = 'absolute inset-x-0 -bottom-px h-px'

// A Project's versions or a Work's chapters as a pile of file folders. All closed it is a
// contents list; one open, it is pulled out of the pile at its place with its full text.
// See lib/folder-stack.ts for which earlier folders fold into edges.
export default function FolderStack({ items, current, unit, labels, onSelect, isLocal, closeHref, children }: FolderStackProps) {
  const [fanned, setFanned] = useState(false)
  const router = useRouter()
  const openKey = current === null ? null : items[current].key

  // A chapter tab's transition waits for the next page's stack to show what it opened.
  useLayoutEffect(() => {
    folderArrived()
    setFanned(false)
  }, [openKey])

  if (!hasStack(items.length)) return <>{children}</>
  const layout = stackLayout(items.length, current)
  const local = isLocal ?? (() => Boolean(onSelect))

  const choose = (index: number | null, href: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
    const swap: FolderSwap = {
      opening: index === null ? undefined : folderTransitionName(items[index].key),
      closing: openKey === null ? undefined : folderTransitionName(openKey),
    }
    if (onSelect && local(index)) {
      event.preventDefault()
      withFolderTransition(() => flushSync(() => onSelect(index)), swap)
    } else if (canAnimateFolders()) {
      // Another page: navigate inside the transition and let it end once that page shows.
      event.preventDefault()
      withFolderTransition(() => {
        router.push(href)
        return waitForFolder()
      }, swap)
    }
  }

  const fan = (next: boolean) => withFolderTransition(() => flushSync(() => setFanned(next)))

  // In the pile, the folder at `index` lies in front of everything before it.
  const pileOrder = (index: number): CSSProperties => ({ zIndex: index + 1 })

  const closedFolder = (index: number, last: boolean) => {
    const item = items[index]
    const rel = current === null ? undefined : index === current - 1 ? 'prev' : index === current + 1 ? 'next' : undefined
    return (
      <li key={item.key} className="relative" style={pileOrder(index)}>
        <Link
          href={item.href}
          onClick={choose(index, item.href)}
          style={morph(folderTransitionName(item.key))}
          rel={rel}
          className={`${CLOSED} ${last ? FRONT : BEHIND}`}
        >
          <span
            style={morph(folderTabTransitionName(item.key), 'fs fs-tab')}
            className={`${TAB} ${CLOSED_TAB}`}
          >
            <span className="truncate">{item.label}</span>
            <span aria-hidden className={`${TAB_JOIN} ${CLOSED_JOIN}`} />
          </span>
          <span className="block truncate">{item.title}</span>
        </Link>
      </li>
    )
  }

  // Fanned out, the folded folders are a plain list: they are a way to jump, not part of the pile.
  const fannedFolder = (index: number) => {
    const item = items[index]
    return (
      <li key={item.key}>
        <Link
          href={item.href}
          onClick={choose(index, item.href)}
          style={morph(folderTransitionName(item.key))}
          className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-gray-700 hover:bg-white hover:text-primary-700 dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-primary-300"
        >
          <span className="min-w-[3.5em] shrink-0 text-xs font-semibold tabular-nums text-gray-500 dark:text-gray-400">{item.label}</span>
          <span className="min-w-0 flex-1 truncate">{item.title}</span>
        </Link>
      </li>
    )
  }

  // Room above the first folder for its tab, and below the last for its shadow.
  const shell = 'scroll-mt-24 pb-4 pt-[var(--fs-tab)] [--fs-tab:1.5rem]'

  if (current === null) {
    return (
      <nav id={FOLDER_STACK_ID} aria-label={labels.list[unit]} className={shell}>
        <ul>{layout.closed.map(i => closedFolder(i, i === items.length - 1))}</ul>
        {/* Kept in the page (for search engines and a quick first open), not shown. */}
        <div hidden data-read-aloud-skip="">
          {children}
        </div>
      </nav>
    )
  }

  const open = items[current]
  const closeTo = closeHref ?? `#${FOLDER_STACK_ID}`

  return (
    <div id={FOLDER_STACK_ID} className={shell}>
      {layout.folded.length > 0 &&
        (fanned ? (
          <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-1.5 dark:border-white/10 dark:bg-[#18202d]" style={morph('fs-fan')}>
            <div className="flex items-center justify-between px-2 pb-1 text-xs text-gray-500 dark:text-gray-400">
              <span>{fill(labels.earlier[unit], { n: layout.folded.length })}</span>
              <button
                type="button"
                onClick={() => fan(false)}
                className="rounded px-1 text-primary-600 hover:underline dark:text-primary-400"
              >
                {labels.collapse} ▴
              </button>
            </div>
            <ul className="max-h-80 overflow-y-auto overscroll-contain">{layout.folded.map(fannedFolder)}</ul>
          </div>
        ) : (
          // The folded folders, as the edges of their cards behind the first tab shown.
          <button
            type="button"
            onClick={() => fan(true)}
            style={morph('fs-edges')}
            aria-label={labels.showEarlier[unit]}
            aria-expanded={false}
            className="group relative flex w-full flex-col"
          >
            {Array.from({ length: layout.edges }, (_, j) => {
              const inset = (layout.edges - j) * 6
              return (
                <span
                  key={j}
                  aria-hidden
                  style={{ marginLeft: inset, marginRight: inset }}
                  className="-mb-1 h-3 rounded-t-lg border border-b-0 border-slate-300/80 bg-slate-100 shadow-[0_-2px_4px_-3px_rgba(15,23,42,0.25)] group-hover:bg-slate-50 dark:border-white/10 dark:bg-[#18202d] dark:shadow-[0_-2px_4px_-2px_rgba(0,0,0,0.6)] dark:group-hover:bg-[#1d2636]"
                />
              )
            })}
            <span className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white px-2 text-xs text-gray-500 shadow-sm group-hover:text-primary-600 dark:bg-gray-900 dark:text-gray-400 dark:group-hover:text-primary-400">
              {fill(labels.earlier[unit], { n: layout.folded.length })} ▾
            </span>
          </button>
        ))}

      {layout.above.length > 0 && <ul>{layout.above.map(i => closedFolder(i, false))}</ul>}

      <section
        aria-label={`${open.label} · ${open.title}`}
        style={{ ...morph(folderTransitionName(open.key)), ...pileOrder(current) }}
        className={OPEN}
      >
        <Link
          href={closeTo}
          onClick={choose(null, closeTo)}
          title={labels.close}
          aria-label={`${labels.close} · ${open.label}`}
          style={morph(folderTabTransitionName(open.key), 'fs fs-tab')}
          className={`${TAB} ${OPEN_TAB}`}
        >
          <span className="truncate">{open.label}</span>
          <span aria-hidden className={`${TAB_JOIN} ${OPEN_JOIN}`} />
        </Link>
        {/* With folders below, the next one's tab stands over this bottom: leave it room. */}
        <div className={`px-4 pt-6 sm:px-8 sm:pt-8 ${layout.below.length > 0 ? 'pb-[calc(var(--fs-tab)+1.5rem)]' : 'pb-6 sm:pb-8'}`}>
          {children}
        </div>
      </section>

      {layout.below.length > 0 && <ul>{layout.below.map(i => closedFolder(i, i === items.length - 1))}</ul>}
    </div>
  )
}
