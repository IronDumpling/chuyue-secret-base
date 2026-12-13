'use client'

import { AnimatePresence, m } from 'motion/react'
import { useT } from '@/components/shared/LocaleProvider'
import { SPRINGS } from '@/lib/motion/springs'
import { format } from '@/lib/i18n/format'
import { nextSort, type SortKey } from '@/lib/stats/sort'

interface SortButtonProps {
  value: SortKey
  onChange: (k: SortKey) => void
  className?: string
}

// One button: each tap moves to the next order (newest -> most read -> most reactions -> newest).
// Separate from the category filter: it reorders what the filter lets through.
export default function SortButton({ value, onChange, className = '' }: SortButtonProps) {
  const t = useT().stats.sort
  const next = nextSort(value)
  return (
    <button
      type="button"
      onClick={() => onChange(next)}
      aria-label={format(t.aria, { current: t[value], next: t[next] })}
      className={`group inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg text-sm transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 ${className}`}
    >
      <svg
        aria-hidden
        className="h-4 w-4 text-gray-400 transition-colors group-hover:text-primary-600 dark:group-hover:text-primary-400"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M7 4v16m0 0l-3-3m3 3l3-3M17 20V4m0 0l-3 3m3-3l3 3" />
      </svg>
      <span className="text-gray-500 dark:text-gray-400">{t.label}</span>
      <span className="relative inline-grid overflow-hidden">
        <AnimatePresence initial={false} mode="popLayout">
          <m.span
            key={value}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={SPRINGS.snappy}
            className="font-medium text-primary-600 dark:text-primary-400"
          >
            {t[value]}
          </m.span>
        </AnimatePresence>
      </span>
    </button>
  )
}
