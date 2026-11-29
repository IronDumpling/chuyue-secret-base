import { render, type RenderOptions } from '@testing-library/react'
import { MotionProvider } from '@/components/motion/MotionProvider'

// Components built from `m.*` throw outside LazyMotion's strict mode, so tests render them
// inside the same provider the site uses.
export function renderWithMotion(ui: React.ReactElement, options?: Omit<RenderOptions, 'wrapper'>) {
  return render(ui, { wrapper: MotionProvider, ...options })
}
