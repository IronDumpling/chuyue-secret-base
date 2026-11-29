// Read a --dur-* token from CSS so scripts and stylesheets cannot drift apart.
export function readDuration(token: 'fast' | 'base' | 'slow', fallback: number): number {
  if (typeof window === 'undefined') return fallback
  const raw = getComputedStyle(document.documentElement).getPropertyValue(`--dur-${token}`).trim()
  const ms = parseFloat(raw)
  return Number.isFinite(ms) ? ms : fallback
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
