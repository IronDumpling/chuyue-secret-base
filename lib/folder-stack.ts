// What the folder stack shows (CONTEXT.md, "Folder stack"). With every folder closed (how a
// stack starts) it is a table of contents: one tab per folder. With one open: one tab per
// earlier folder above it, one tab per later folder below it. Below never folds, since it comes
// after the text; above folds once it would push the text down, keeping only the tab right
// before the open folder and drawing the rest as a few paper edges.

// Up to this many earlier folders are shown as tabs; more than this and they fold.
export const FOLD_ABOVE_AFTER = 5
// At most this many paper edges are drawn for a folded stack, however many it holds.
export const MAX_EDGES = 6

export interface StackLayout {
  closed: number[] // every folder, when none is open; [] otherwise
  folded: number[] // earlier folders drawn as edges, oldest first
  edges: number // how many edges to draw for them
  above: number[] // earlier folders shown as tabs, in order
  below: number[] // later folders shown as tabs, in order
}

// `total` folders, `current` (0-based) open, or null for all closed. A single folder has no
// stack at all: callers check `hasStack` first.
export function stackLayout(total: number, current: number | null): StackLayout {
  if (total < 1 || (current !== null && (current < 0 || current >= total))) throw new RangeError(`folder ${current} of ${total}`)
  if (current === null) {
    return { closed: Array.from({ length: total }, (_, i) => i), folded: [], edges: 0, above: [], below: [] }
  }
  const earlier = Array.from({ length: current }, (_, i) => i)
  const below = Array.from({ length: total - current - 1 }, (_, i) => current + 1 + i)
  if (earlier.length <= FOLD_ABOVE_AFTER) return { closed: [], folded: [], edges: 0, above: earlier, below }
  const folded = earlier.slice(0, -1)
  return { closed: [], folded, edges: Math.min(folded.length, MAX_EDGES), above: earlier.slice(-1), below }
}

// Where a stack starts, for links that should land on the text rather than the page top.
export const FOLDER_STACK_ID = 'folder-stack'

// The hash that opens a Work's prologue on the Work's own page.
export const PROLOGUE_HASH = '#prologue'

export function hasStack(total: number): boolean {
  return total > 1
}

// Versions are addressed on the page as #v1, #v2… (1-based). Anything else means "no choice".
export function versionFromHash(hash: string, count: number): number | null {
  const match = /^#v(\d+)$/.exec(hash)
  if (!match) return null
  const n = Number(match[1])
  return n >= 1 && n <= count ? n - 1 : null
}

export function versionHash(index: number): string {
  return `#v${index + 1}`
}
