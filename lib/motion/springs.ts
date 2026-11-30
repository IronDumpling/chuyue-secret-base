// The only three springs the site animates with, so every component moves with the same feel.
// Damping is written as a literal, rounded from 2·ζ·√k, with ζ 0.85, 0.9 and 0.84 for
// snappy (k 520), smooth (k 300) and gentle (k 170).
export const SPRINGS = {
  snappy: { type: 'spring', stiffness: 520, damping: 38.8, mass: 1 },
  smooth: { type: 'spring', stiffness: 300, damping: 31.2, mass: 1 },
  gentle: { type: 'spring', stiffness: 170, damping: 21.9, mass: 1 },
} as const

// A drag shorter than this springs back; a longer one flips the state.
export const COMMIT_PX = 28

// A flick faster than this decides the release by its direction alone, whatever the distance.
export const FLICK_PX_PER_S = 300

// Decides which state a drag settles into when the finger lifts. `offset` (px) and `velocity`
// (px/s) are signed and positive toward state 1, so dragging further into the state the
// element is already in can never flip it.
export function settleTarget({
  from,
  offset,
  velocity,
}: {
  from: 0 | 1
  offset: number
  velocity: number
}): 0 | 1 {
  if (Math.abs(velocity) > FLICK_PX_PER_S) return velocity > 0 ? 1 : 0
  const towardOther = from === 0 ? offset : -offset
  return towardOther > COMMIT_PX ? (from === 0 ? 1 : 0) : from
}

// Lists and grids fade their items in one after another. Capped so a long list does not keep
// its last items waiting.
export const STAGGER_S = 0.04
export const STAGGER_MAX = 8

export const staggerDelayS = (index: number): number => Math.min(index, STAGGER_MAX) * STAGGER_S
