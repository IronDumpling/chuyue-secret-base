'use client'

import { LazyMotion, MotionConfig, domMax } from 'motion/react'
import { SPRINGS } from '@/lib/motion/springs'

// One place that decides how everything on the site moves. `strict` makes a stray full `motion.*`
// component throw, so only the `m.*` ones that LazyMotion feeds with features are used and the
// feature bundle is loaded once. The default transition is the snappy spring, so a component only
// names a spring when it wants a different one. `reducedMotion="user"` drops transforms and layout
// animation for visitors who ask for less motion, while opacity and colour still change.
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user" transition={SPRINGS.snappy}>
        {children}
      </MotionConfig>
    </LazyMotion>
  )
}

export default MotionProvider
