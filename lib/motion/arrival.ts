// A chapter tab opens its folder at once and only then asks the router for the chapter's page.
// The page that arrives draws its own folder stack, which must look like the one the reader
// just tapped: this note carries over which folder was opened (null for all closed) and where
// its top stood in the window, so the new stack can scroll itself to the same place.
interface Arrival {
  key: string | null
  viewportTop: number
  at: number
}

// A page that takes longer than this has lost the connection to the tap; its stack just shows.
const MAX_AGE_MS = 3000

let pending: Arrival | null = null

function current(): Arrival | null {
  if (pending && Date.now() - pending.at > MAX_AGE_MS) pending = null
  return pending
}

export function expectFolderArrival(key: string | null, viewportTop: number): void {
  pending = { key, viewportTop, at: Date.now() }
}

// Whether a folder is on its way, without taking it: the page wrapper asks this so a chapter
// arrival does not also fade the whole page.
export function folderArrivalPending(): boolean {
  return current() !== null
}

// The stack that shows `key` takes the arrival meant for it; any other stack leaves it alone.
export function takeFolderArrival(key: string | null): { viewportTop: number } | null {
  const arrival = current()
  if (!arrival || arrival.key !== key) return null
  pending = null
  return { viewportTop: arrival.viewportTop }
}
