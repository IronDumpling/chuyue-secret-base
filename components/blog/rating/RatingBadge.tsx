'use client'

import { useId, useRef, useState, type MouseEvent } from 'react'
import type { RatingScale } from '@/lib/ratings'
import { clampScore } from '@/lib/rating-meter'
import { useT } from '@/components/shared/LocaleProvider'
import { format } from '@/lib/i18n/format'
import RatingMeter from './RatingMeter'
import RatingExplorer from './RatingExplorer'
import AnchoredLayer from '@/components/shared/AnchoredLayer'

interface RatingBadgeProps {
  score: number
  scale: RatingScale
  categoryName: string
  size?: 'sm' | 'md'
  className?: string
}

const POPOVER_WIDTH = 340

// A review's score as a button: the meter, which opens the rating scale for the post's
// category, in an AnchoredLayer (a popover from `md`, a bottom sheet below it). The button sits
// above any link overlay of its row (relative z-10) and swallows its own click, so
// opening the scale never follows the row's link.
export default function RatingBadge({ score, scale, categoryName, size = 'sm', className = '' }: RatingBadgeProps) {
  const t = useT().blog.rating
  const value = clampScore(score)
  const name = scale.tiers[value].name
  const trigger = useRef<HTMLButtonElement>(null)
  const headingId = useId()
  const [open, setOpen] = useState(false)

  const toggle = (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    setOpen(o => !o)
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={toggle}
        aria-label={format(t.meterLabel, { n: value, name })}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`relative z-10 -mx-1.5 -my-0.5 inline-flex rounded-md px-1.5 py-0.5 transition-colors hover:bg-primary-500/[.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 ${className}`}
      >
        <RatingMeter score={value} name={name} size={size} />
      </button>
      <AnchoredLayer
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={trigger}
        width={POPOVER_WIDTH}
        closeLabel={t.close}
        labelledBy={headingId}
      >
        <RatingExplorer scale={scale} categoryName={categoryName} postScore={value} autoFocus headingId={headingId} />
      </AnchoredLayer>
    </>
  )
}
