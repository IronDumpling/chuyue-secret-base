# All motion goes through Motion and three springs

Status: accepted (2026-11-29)

## Context

Opening and closing a chapter stutters. A chapter tab calls `router.push` inside `document.startViewTransition` and waits up to 3s for the next page, so the screen is frozen until the page arrives. View Transitions also turn each folder into a bitmap, which is large for long chapter text, and `app/[lang]/template.tsx` fades the new page in while the folder grows.

The site also animates in five separate ways (CSS transitions, keyframes, view transitions, `usePresence` timers and script-driven styles), each with its own curves and durations. None of them can be reversed halfway, and none carries a finger's speed into the release.

## Decision

- Every component animation uses Motion (`motion/react`), mounted once through `MotionProvider` (`LazyMotion` with `domMax`, `strict`, so only `m.*` components are used). Reduced-motion visitors get `reducedMotion="user"`.
- Animations use only three springs, all mass 1 (`lib/motion/springs.ts`): **snappy** (stiffness 520, damping ratio 0.85, the main feel with a slight overshoot), **smooth** (300, 0.9) and **gentle** (170, 0.84). Damping is stored as 2·ζ·√k.
- A drag is decided on release: moving more than 28px toward the other state flips it, a flick faster than 300px/s flips it in the flick's direction, and anything shorter springs back with the finger's speed.
- A tap moves the interface at once; content that must be fetched joins when it arrives.
- Component tests set `MotionGlobalConfig.skipAnimations`, so they see end states immediately.

## What stays CSS

Hover and focus feedback (colour, small lift, image zoom), the header's background change on scroll, `SafeImage`'s fade once an image has loaded, and `RotatingImage`'s slow cross-fade. None of them is interactive, and none needs to be interrupted.

## Consequences

- Next is pinned to an exact version (14.2.35). The planned page transitions keep the old page mounted while it slides away, which holds the router context in place through a Next internal; check this on every Next upgrade.
- `lib/motion/stagger.ts` is replaced by `staggerDelayS` in the springs module.
- Components that use `m.*` must render inside `MotionProvider`; tests use `renderWithMotion`.
