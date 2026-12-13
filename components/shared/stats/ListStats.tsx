'use client'

import { useLocale, useT } from '@/components/shared/LocaleProvider'
import { format } from '@/lib/i18n/format'
import { formatCount } from '@/lib/stats/format'
import { useListTotals } from './useTotals'

// "1,244 次阅读 · 11 个表情" in a list row or card; just the views when there are no reactions.
export default function ListStats({ entry }: { entry: string }) {
  const totals = useListTotals()
  const t = useT()
  const locale = useLocale()
  if (!totals) return null
  const { views, reactions } = totals[entry] ?? { views: 0, reactions: 0 }
  const text = format(t.stats.views, { n: formatCount(views, locale) })
  return (
    <span className="tabular-nums">
      {reactions > 0 ? `${text} · ${format(t.stats.reactions, { n: formatCount(reactions, locale) })}` : text}
    </span>
  )
}
