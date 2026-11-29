'use client'

import { prefersReducedMotion } from '@/lib/motion/reduced-motion'

// Opening and closing folders is animated with the View Transitions API: every tab and the
// open folder carry a view-transition-name from their item key, so the tab that is clicked
// grows into the open folder, the folder that was open shrinks back into a tab, and the other
// tabs glide to their new places. Browsers without the API, and readers who asked for less
// motion, get the change at once. The styles are in app/globals.css (`.fs` class).

type StartViewTransition = (update: () => void | Promise<void>) => { finished: Promise<void> }

function starter(): StartViewTransition | null {
  if (typeof document === 'undefined') return null
  const start = (document as unknown as { startViewTransition?: StartViewTransition }).startViewTransition
  if (!start) return null
  if (prefersReducedMotion()) return null
  return start.bind(document)
}

export function canAnimateFolders(): boolean {
  return starter() !== null
}

// Which folder is pulled open and which one closes, by transition name (either may be absent:
// opening from a closed stack, or closing the open folder). The general rules in
// app/globals.css cannot tell the two apart, so these few rules are added for one transition:
// the closing folder's text stays solid while its box shrinks over it, and its tab appears only
// at the end; the opening folder's text is solid from the start and revealed as its box grows.
export interface FolderSwap {
  opening?: string
  closing?: string
}

function directionRules({ opening, closing }: FolderSwap): string {
  return [
    closing &&
      `::view-transition-old(${closing}) { animation: none; opacity: 1; }
::view-transition-new(${closing}) { animation: fs-fade-in 160ms 300ms ease-out both; }`,
    opening &&
      `::view-transition-old(${opening}) { animation: fs-fade-out 120ms ease-out both; }
::view-transition-new(${opening}) { animation: none; opacity: 1; }`,
  ]
    .filter(Boolean)
    .join('\n')
}

// Runs `update` (which must put the new state on screen before it returns or resolves) as one
// animated step. `swap` names the folders that open and close, when the step opens or closes one.
export function withFolderTransition(update: () => void | Promise<void>, swap?: FolderSwap): void {
  const start = starter()
  if (!start) {
    void update()
    return
  }
  let style: HTMLStyleElement | null = null
  if (swap && (swap.opening || swap.closing)) {
    style = document.createElement('style')
    style.textContent = directionRules(swap)
    document.head.appendChild(style)
  }
  const transition = start(update)
  transition.finished.finally(() => style?.remove())
}

// The transition name of the element that shows `key`: its tab, or the open folder.
export function folderTransitionName(key: string): string {
  return `fs-${key.replace(/[^A-Za-z0-9_-]/g, '_')}`
}

// The raised tab at a folder's top left sits outside the folder's box, which clips its picture
// while it moves; the tab therefore moves as a piece of its own, from the tab of the closed
// folder to the tab of the open one.
export function folderTabTransitionName(key: string): string {
  return `${folderTransitionName(key)}-tab`
}

// A chapter tab leads to another page. The transition waits until that page's stack shows the
// folder the tab opened (or none, when closing), or gives up after `timeoutMs`; FolderStack
// reports each folder it shows.
let pending: { key: string | null; done: () => void } | null = null

export function waitForFolder(key: string | null, timeoutMs = 3000): Promise<void> {
  return new Promise(resolve => {
    const timer = setTimeout(() => done(), timeoutMs)
    const done = () => {
      clearTimeout(timer)
      if (pending?.done === done) pending = null
      resolve()
    }
    pending = { key, done }
  })
}

export function folderShown(key: string | null): void {
  if (pending && pending.key === key) pending.done()
}
