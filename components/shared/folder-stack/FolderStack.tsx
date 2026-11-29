'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { LayoutGroup, animate, m, type AnimationPlaybackControls } from 'motion/react'
import { FOLDER_STACK_ID, hasStack, stackLayout } from '@/lib/folder-stack'
import { expectFolderArrival, folderArrivalPending, takeFolderArrival } from '@/lib/motion/arrival'
import { prefersReducedMotion } from '@/lib/motion/reduced-motion'
import { SPRINGS } from '@/lib/motion/springs'
import { useResizing } from '@/lib/motion/useResizing'
import { format } from '@/lib/i18n/format'
import type { Dictionary } from '@/lib/i18n/dictionaries/en'

type FolderUnit = 'version' | 'chapter'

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

// Opening and closing folders is a Motion layout animation: every tab and the open folder carry
// a layoutId from their item key, so the tab that is clicked grows into the open folder, the
// folder that was open shrinks back into a tab, and the other tabs glide to their new places.
// The raised tab sits outside its folder's box, so it moves as a piece of its own, from the tab
// of the closed folder to the tab of the open one.
const folderLayoutId = (key: string) => `fs-${key.replace(/[^A-Za-z0-9_-]/g, '_')}`
const tabLayoutId = (key: string) => `${folderLayoutId(key)}-tab`

const MotionLink = m.create(Link)

// A layout animation scales a box, which would squash its rounded corners; Motion keeps corners
// round only for radii it is given in `style`. These repeat the class names' radii (xl, t-xl, t-lg).
const ROUND: CSSProperties = { borderRadius: 12 }
const ROUND_TOP: CSSProperties = { borderTopLeftRadius: 12, borderTopRightRadius: 12, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }
const ROUND_TAB: CSSProperties = { borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }

// Grey lines in the open folder while its chapter's page is on the way; some end early, as a
// paragraph's last line does.
const SKELETON_LINES = ['w-full', 'w-11/12', 'w-full', 'w-2/3', 'w-full', 'w-5/6']

// The pile, as real folders lie: each one is a little in front of the one before it, and its
// tab (the raised label at its top left) stands over the bottom of that one. Every folder but
// the last leaves --fs-tab of room at its bottom for the next tab, so no text is covered.
//
// The folders are card stock, one step off the page: in light mode a cool grey card on the white
// page, the open folder white and lifted by its shadow; in dark mode, where shadows do not
// show, nearer means lighter: page, then closed folders, then the open one. The accent colour
// marks only the open folder's tab. (Whole class names: Tailwind only generates what it finds
// written out.) The hover lift uses the `translate` property, not `transform`: Motion writes the
// layout animation into `transform` every frame, which a CSS transition on it would trail.
const CLOSED =
  'group/folder relative block border border-slate-300/80 bg-slate-100 px-4 pt-2.5 text-sm text-slate-700 transition-[color,background-color,border-color,box-shadow,translate] duration-200 ease-out hover:[translate:0_-0.25rem] hover:bg-slate-50 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 dark:border-white/10 dark:bg-folder dark:text-slate-300 dark:hover:bg-folder-hover dark:hover:text-white motion-reduce:hover:[translate:none]'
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
  'border-slate-300/80 bg-slate-100 text-slate-500 transition-colors duration-200 group-hover/folder:bg-slate-50 group-hover/folder:text-primary-600 dark:border-white/10 dark:bg-folder dark:text-slate-400 dark:group-hover/folder:bg-folder-hover dark:group-hover/folder:text-primary-400'
const CLOSED_JOIN = 'bg-slate-100 group-hover/folder:bg-slate-50 dark:bg-folder dark:group-hover/folder:bg-folder-hover'
// The open folder's tab is its close button: clicking it puts the folder back in the pile. A
// line of the accent colour along its top says which folder is open.
const OPEN_TAB =
  'border-slate-200 bg-white text-primary-600 shadow-[inset_0_2px_0_theme(colors.primary.500)] transition-colors hover:bg-primary-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 dark:border-white/10 dark:bg-gray-800 dark:text-primary-300 dark:shadow-[inset_0_2px_0_theme(colors.primary.400)] dark:hover:bg-gray-700'
const OPEN_JOIN = 'bg-white dark:bg-gray-800'
const OPEN =
  'relative rounded-xl border border-slate-200 bg-white shadow-[0_-4px_12px_-8px_rgba(15,23,42,0.25),0_20px_44px_-22px_rgba(15,23,42,0.4)] dark:border-white/10 dark:bg-gray-800 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_20px_44px_-18px_rgba(0,0,0,0.75)]'
// The tab is drawn over the folder's top border, so the two read as one piece of card.
const TAB_JOIN = 'absolute inset-x-0 -bottom-px h-px'

// While folders move, the browser's scroll anchoring would pick a line of text inside a moving
// folder and scroll the window after it frame by frame: closing a long chapter dragged the page
// up through the old text, a twitch. Anchoring is off for the length of a move (a page that
// arrives mid-move holds it again), and back on after, so text that loads above the reader still
// keeps their place.
const MOVE_MS = 1000
let anchoringTimer: ReturnType<typeof setTimeout> | undefined
function holdScrollAnchoring() {
  const root = document.documentElement
  root.style.overflowAnchor = 'none'
  clearTimeout(anchoringTimer)
  anchoringTimer = setTimeout(() => (root.style.overflowAnchor = ''), MOVE_MS)
}

// Closing a long text shortens the page at once, and a window scrolled past the new end would
// jump up by the difference in one frame. So the stack's container keeps the height it had just
// before the choice and gives it up on the folders' own spring: the window eases up with them.
// A page that arrives too short to scroll its folder back into place (closing a chapter onto a
// short Work page) is held the same way, with the room it lacks, from `height`.
let held: { holder: HTMLElement; height: number; stackHeight: number } | null = null
let releases = 0
let releaseTimer: ReturnType<typeof setTimeout> | undefined
let easing: AnimationPlaybackControls | undefined
function holdPageHeight(height?: number) {
  const stack = document.getElementById(FOLDER_STACK_ID)
  const holder = stack?.parentElement
  if (!stack || !holder) return
  held = { holder, height: height ?? holder.offsetHeight, stackHeight: stack.offsetHeight }
  holder.style.minHeight = `${held.height}px`
  // A choice that changed nothing shown never reaches the release below; let go anyway. The
  // fallback belongs to this hold alone: one left from an earlier choice would let go of this
  // one early, with the next chapter's skeleton still showing.
  clearTimeout(releaseTimer)
  releaseTimer = setTimeout(releasePageHeight, MOVE_MS)
}
// Eases the held height down to `to`, by default the height the container has with the new stack.
function releasePageHeight(to?: number) {
  clearTimeout(releaseTimer)
  if (!held) return
  const { holder, height, stackHeight } = held
  held = null
  to ??= height - stackHeight + (document.getElementById(FOLDER_STACK_ID)?.offsetHeight ?? stackHeight)
  const release = ++releases
  const done = () => {
    if (release === releases) holder.style.minHeight = ''
  }
  if (to >= height || prefersReducedMotion()) return done()
  easing = animate(holder, { minHeight: [`${height}px`, `${to}px`] }, SPRINGS.snappy)
  easing.then(done)
}

// Drops every hold and its timers, as if no stack had ever been shown: when the last stack
// leaves the page (nothing is left to release them for), and between tests.
export function resetFolderStackHolds() {
  clearTimeout(releaseTimer)
  clearTimeout(anchoringTimer)
  easing?.stop()
  easing = undefined
  if (held) held.holder.style.minHeight = ''
  held = null
  releases++
  document.documentElement.style.overflowAnchor = ''
}

// A navigation from one stack's page to another's unmounts the old stack and mounts the new one
// in the same commit, and the holds must carry over between them; so the reset waits for the
// commit to finish and runs only if no stack has come back.
let mountedStacks = 0
function useStackMounted() {
  useEffect(() => {
    mountedStacks++
    return () => {
      if (--mountedStacks === 0) queueMicrotask(() => mountedStacks === 0 && resetFolderStackHolds())
    }
  }, [])
}

// A Project's versions or a Work's chapters as a pile of file folders. All closed it is a
// contents list; one open, it is pulled out of the pile at its place with its full text.
// See lib/folder-stack.ts for which earlier folders fold into edges.
export default function FolderStack({ items, current, unit, labels, onSelect, isLocal, closeHref, children }: FolderStackProps) {
  const [fanned, setFanned] = useState(false)
  const router = useRouter()
  useStackMounted()
  // Mid-resize no layout animation should trail the window. `layout={!resizing}` says so for the
  // plain layout elements; for the ones with a layoutId it is Motion's own resize block
  // (updateBlockedByResize) that actually stops them animating.
  const resizing = useResizing()
  // A chapter chosen here whose page has not arrived yet (index null: closing back to the Work).
  // The stack shows it at once, with grey lines for its text, so the tap answers before the load.
  const [pending, setPending] = useState<{ index: number | null; href: string } | null>(null)
  // Whether this stack arrives from a tap on the page before, so its first text fades in.
  const [arriving, setArriving] = useState(folderArrivalPending)
  const openRef = useRef<HTMLElement>(null)
  const clipRef = useRef<HTMLDivElement>(null)

  const shown = pending ? pending.index : current
  const openKey = current === null ? null : items[current].key
  const shownKey = shown === null ? null : items[shown].key

  // What the window lines up with: the open folder's top, or the stack's when all are closed.
  const anchor = (open: boolean) => (open ? openRef.current : document.getElementById(FOLDER_STACK_ID))

  // Whenever another folder is shown here (a version, a chapter on its way, or closing), the
  // folders move. Only when the folder the reader tapped has left the window (a tab tapped below
  // a long text, whose folder now starts far above) is the window first brought to the stack, as
  // a link to it would. A folder still in view, even under the header, is left where it is:
  // scrolling it would shift every folder by that much before they start to move.
  const shownBefore = useRef(shownKey)
  useLayoutEffect(() => {
    const before = shownBefore.current
    if (before === shownKey) return
    shownBefore.current = shownKey
    setFanned(false)
    holdScrollAnchoring()
    const stack = document.getElementById(FOLDER_STACK_ID)
    // A chapter on its way keeps the old height until its page arrives and settles the scroll.
    if (!pending) releasePageHeight()
    if (!stack) return
    // Opened, the tapped folder's top is what the reader looks for; closed, its whole tab.
    const tapped =
      shownKey !== null
        ? openRef.current?.getBoundingClientRect()
        : [...stack.querySelectorAll<HTMLElement>('[data-folder-key]')].find(el => el.dataset.folderKey === before)?.getBoundingClientRect()
    if (!tapped) return
    const gone = (shownKey !== null ? tapped.top < 0 : tapped.bottom < 0) || tapped.top > window.innerHeight
    if (!gone) return
    const margin = parseFloat(getComputedStyle(stack).scrollMarginTop) || 0
    const top = anchor(shownKey !== null)?.getBoundingClientRect().top ?? margin
    window.scrollBy({ top: top - margin, behavior: 'instant' })
  }, [shownKey])

  // The page (or the hash) has settled what is open, so a choice still waiting is over.
  useLayoutEffect(() => setPending(null), [current])

  // Once the chosen chapter shows, note where its folder (or the closed stack) stands in the
  // window, and only then ask for the page, without the router's jump to the top.
  useLayoutEffect(() => {
    if (!pending) return
    expectFolderArrival(shownKey, anchor(pending.index !== null)?.getBoundingClientRect().top ?? 0)
    router.push(pending.href, { scroll: false })
  }, [pending, shownKey, router])

  // Arriving from that tap, the new page scrolls before it is painted, so the folder stays where
  // the reader saw it whatever the page above the stack now holds.
  useLayoutEffect(() => {
    const arrival = takeFolderArrival(openKey)
    // Only the text this page arrived with fades in; a folder opened later here does not. An
    // arrival not taken yet (a #prologue the hash opens on the next render) keeps the fade.
    if (!folderArrivalPending()) setArriving(false)
    const top = anchor(openKey !== null)?.getBoundingClientRect().top
    if (!arrival || top === undefined) return
    holdScrollAnchoring()
    const by = top - arrival.viewportTop
    const lacking = window.scrollY + by - (document.documentElement.scrollHeight - window.innerHeight)
    const holder = document.getElementById(FOLDER_STACK_ID)?.parentElement
    if (lacking > 0 && holder) {
      const natural = holder.offsetHeight
      holdPageHeight(natural + lacking)
      releasePageHeight(natural)
    }
    window.scrollBy({ top: by, behavior: 'instant' })
  }, [openKey])

  if (!hasStack(items.length)) return <>{children}</>
  const layout = stackLayout(items.length, shown)

  const choose = (index: number | null, href: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
    event.preventDefault()
    holdPageHeight()
    if (onSelect && (isLocal?.(index) ?? true)) onSelect(index)
    else if (index === current) {
      // Back to the chapter on screen while another is on its way. That navigation is already
      // under way and would still land on the other chapter, so a navigation to this same page
      // takes its place (the router drops the one it supersedes), as a replace, adding nothing
      // to the history; the other chapter's arrival note is dropped with it.
      if (pending) {
        takeFolderArrival(pending.index === null ? null : items[pending.index].key)
        router.replace(href, { scroll: false })
      }
      setPending(null)
    } else setPending({ index, href })
  }

  // The text keeps its size while the folder's box grows or shrinks around it (it is moved, not
  // scaled), so for as long as the box animates it clips what does not fit in it yet.
  const clip = (on: boolean) => {
    if (clipRef.current) clipRef.current.style.overflow = on ? 'hidden' : ''
  }

  // In the pile, the folder at `index` lies in front of everything before it.
  const pileOrder = (index: number): CSSProperties => ({ zIndex: index + 1 })

  const closedFolder = (index: number) => {
    const item = items[index]
    const last = index === items.length - 1
    const rel = current === null ? undefined : index === current - 1 ? 'prev' : index === current + 1 ? 'next' : undefined
    return (
      <li key={item.key} className="relative" style={pileOrder(index)}>
        <MotionLink
          href={item.href}
          onClick={choose(index, item.href)}
          data-folder-key={item.key}
          layoutId={folderLayoutId(item.key)}
          layout={!resizing}
          style={last ? ROUND : ROUND_TOP}
          rel={rel}
          className={`${CLOSED} ${last ? FRONT : BEHIND}`}
        >
          <m.span layoutId={tabLayoutId(item.key)} layout={!resizing} style={ROUND_TAB} className={`${TAB} ${CLOSED_TAB}`}>
            <span className="truncate">{item.label}</span>
            <span aria-hidden className={`${TAB_JOIN} ${CLOSED_JOIN}`} />
          </m.span>
          <m.span layout={resizing ? false : 'position'} className="block truncate">
            {item.title}
          </m.span>
        </MotionLink>
      </li>
    )
  }

  // Fanned out, the folded folders are a plain list: they are a way to jump, not part of the pile.
  const fannedFolder = (index: number) => {
    const item = items[index]
    return (
      <li key={item.key}>
        <MotionLink
          href={item.href}
          onClick={choose(index, item.href)}
          layoutId={folderLayoutId(item.key)}
          layout={!resizing}
          className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-gray-700 hover:bg-white hover:text-primary-700 dark:text-gray-300 dark:hover:bg-gray-800 dark:hover:text-primary-300"
        >
          <m.span
            layout={resizing ? false : 'position'}
            className="min-w-[3.5em] shrink-0 text-xs font-semibold tabular-nums text-gray-500 dark:text-gray-400"
          >
            {item.label}
          </m.span>
          <m.span layout={resizing ? false : 'position'} className="min-w-0 flex-1 truncate">
            {item.title}
          </m.span>
        </MotionLink>
      </li>
    )
  }

  // Room above the first folder for its tab, and below the last for its shadow.
  const shell = 'scroll-mt-24 pb-4 pt-[var(--fs-tab)] [--fs-tab:1.5rem]'

  // One group, so a folder that leaves and the one that takes its place are measured together.
  const group = (stack: ReactNode) => <LayoutGroup>{stack}</LayoutGroup>

  if (shown === null) {
    return group(
      <nav id={FOLDER_STACK_ID} aria-label={labels.list[unit]} className={shell}>
        <ul>{items.map((_, i) => closedFolder(i))}</ul>
        {/* Kept in the page (for search engines and a quick first open), not shown. */}
        <div hidden data-read-aloud-skip="">
          {children}
        </div>
      </nav>
    )
  }

  const open = items[shown]
  const closeTo = closeHref ?? `#${FOLDER_STACK_ID}`
  // The chosen chapter's text is still on its way: its folder holds grey lines meanwhile.
  const loading = shown !== current

  return group(
    <div id={FOLDER_STACK_ID} className={shell}>
      {layout.folded.length > 0 &&
        (fanned ? (
          // The list fades in while the folders below it glide down to make room.
          <m.div
            layout={!resizing}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            style={ROUND}
            className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-1.5 dark:border-white/10 dark:bg-folder"
          >
            <div className="flex items-center justify-between px-2 pb-1 text-xs text-gray-500 dark:text-gray-400">
              <span>{format(labels.earlier[unit], { n: layout.folded.length })}</span>
              <button
                type="button"
                onClick={() => setFanned(false)}
                className="rounded px-1 text-primary-600 hover:underline dark:text-primary-400"
              >
                {labels.collapse} ▴
              </button>
            </div>
            <ul className="max-h-80 overflow-y-auto overscroll-contain">{layout.folded.map(fannedFolder)}</ul>
          </m.div>
        ) : (
          // The folded folders, as the edges of their cards behind the first tab shown.
          <m.button
            type="button"
            onClick={() => setFanned(true)}
            layout={!resizing}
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
                  className="-mb-1 h-3 rounded-t-lg border border-b-0 border-slate-300/80 bg-slate-100 shadow-[0_-2px_4px_-3px_rgba(15,23,42,0.25)] group-hover:bg-slate-50 dark:border-white/10 dark:bg-folder dark:shadow-[0_-2px_4px_-2px_rgba(0,0,0,0.6)] dark:group-hover:bg-folder-hover"
                />
              )
            })}
            <span className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white px-2 text-xs text-gray-500 shadow-sm group-hover:text-primary-600 dark:bg-gray-900 dark:text-gray-400 dark:group-hover:text-primary-400">
              {format(labels.earlier[unit], { n: layout.folded.length })} ▾
            </span>
          </m.button>
        ))}

      {layout.above.length > 0 && <ul>{layout.above.map(closedFolder)}</ul>}

      {/* A folder of its own per key: one section that only changed its layoutId would hand the
          snapshots over crosswise, and the folder that closes would fly in from the one opening. */}
      <m.section
        key={open.key}
        ref={openRef}
        layoutId={folderLayoutId(open.key)}
        layout={!resizing}
        onLayoutAnimationStart={() => clip(true)}
        onLayoutAnimationComplete={() => clip(false)}
        aria-label={`${open.label} · ${open.title}`}
        aria-busy={loading || undefined}
        style={{ ...ROUND, ...pileOrder(shown) }}
        className={OPEN}
      >
        <MotionLink
          href={closeTo}
          onClick={choose(null, closeTo)}
          title={labels.close}
          aria-label={`${labels.close} · ${open.label}`}
          layoutId={tabLayoutId(open.key)}
          layout={!resizing}
          style={ROUND_TAB}
          className={`${TAB} ${OPEN_TAB}`}
        >
          <span className="truncate">{open.label}</span>
          <span aria-hidden className={`${TAB_JOIN} ${OPEN_JOIN}`} />
        </MotionLink>
        {/* With folders below, the next one's tab stands over this bottom: leave it room. */}
        <div ref={clipRef} className={`px-4 pt-6 sm:px-8 sm:pt-8 ${layout.below.length > 0 ? 'pb-[calc(var(--fs-tab)+1.5rem)]' : 'pb-6 sm:pb-8'}`}>
          <m.div layout={resizing ? false : 'position'} initial={arriving ? { opacity: 0 } : false} animate={{ opacity: 1 }}>
            {loading ? (
              <div aria-hidden data-folder-skeleton="" className="space-y-3">
                {SKELETON_LINES.map((width, i) => (
                  <div key={i} className={`h-2 rounded bg-slate-200 dark:bg-white/10 ${width}`} />
                ))}
              </div>
            ) : (
              children
            )}
          </m.div>
        </div>
      </m.section>

      {layout.below.length > 0 && <ul>{layout.below.map(closedFolder)}</ul>}
    </div>
  )
}
