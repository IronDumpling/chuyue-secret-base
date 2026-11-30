import { MotionGlobalConfig } from 'motion'

// Component tests check where an animation ends up, not how it gets there, so Motion jumps to
// the end state at once instead of waiting on real frames.
MotionGlobalConfig.skipAnimations = true
