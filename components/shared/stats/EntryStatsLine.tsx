'use client'

import { useLocale, useT } from '@/components/shared/LocaleProvider'
import { format } from '@/lib/i18n/format'
import { scrollToSection } from '@/lib/smooth-scroll'
import { formatCount } from '@/lib/stats/format'
import { topEmojis } from '@/lib/stats/reactions'
import { useEntryStats } from './EntryStatsProvider'

// Under the title, after the date: the view count, and a read-only reaction summary that glides
// to the reaction bar at the end of the page.
export default function EntryStatsLine() {
  const stats = useEntryStats()
  const t = useT()
  const locale = useLocale()
  if (!stats) return null
  const total = stats.counts.reduce((sum, r) => sum + r.n, 0)
  return (
    <>
      <span className="text-sm tabular-nums">{format(t.stats.views, { n: formatCount(stats.views, locale) })}</span>
      {total > 0 && (
        <a
          href="#reactions"
          onClick={e => {
            e.preventDefault()
            scrollToSection('#reactions')
          }}
          aria-label={format(t.stats.summaryLabel, { n: total })}
          className="-mx-1.5 inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-sm tabular-nums transition-colors hover:bg-primary-500/[.08] hover:text-primary-600 dark:hover:text-primary-400"
        >
          <span aria-hidden className="tracking-tighter">{topEmojis(stats.counts).join('')}</span>
          <span aria-hidden>{formatCount(total, locale)}</span>
        </a>
      )}
    </>
  )
}
