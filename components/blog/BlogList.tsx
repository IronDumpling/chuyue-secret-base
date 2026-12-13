'use client'

import { useMemo } from 'react'
import type { BlogPost } from '@/lib/entry-types'
import type { RatingScales, ReviewCategory } from '@/lib/ratings'
import BlogListItem from './BlogListItem'
import CategoryFilter from '@/components/shared/filter/CategoryFilter'
import { useUrlSelection } from '@/components/shared/filter/useUrlSelection'
import { getCategoryDisplayName, getGroupDisplayName } from '@/lib/blog-utils'
import { formatMonth, monthKey } from '@/lib/date'
import {
  buildFilterModel,
  matchesSelection,
  normalizeSelection,
  selectionKey,
} from '@/lib/filter-model'
import SwapFade from '@/components/shared/SwapFade'
import SortButton from '@/components/shared/filter/SortButton'
import { TotalsContext, useTotals } from '@/components/shared/stats/useTotals'
import { sortEntries } from '@/lib/stats/sort'
import { statsEntryId } from '@/lib/stats/entry-id'
import { staggerDelayS } from '@/lib/motion/springs'
import { useLocale, useT } from '@/components/shared/LocaleProvider'
import { format } from '@/lib/i18n/format'
import type { BlogCategory, BlogGroup } from '@/lib/taxonomy'

interface BlogListProps {
  posts: BlogPost[]
  ratingScales: RatingScales // the page language's scale for each review category
  showFilters?: boolean
}

export default function BlogList({ posts, ratingScales, showFilters = true }: BlogListProps) {
  const locale = useLocale()
  const t = useT()
  const { selection: chosen, choose: setChosen, sort, chooseSort, watcher } = useUrlSelection(showFilters)
  const totals = useTotals()
  // Until the numbers arrive (or if they never do), the list is newest first, whatever the address says.
  const effectiveSort = totals ? sort : 'newest'

  const model = useMemo(
    () =>
      buildFilterModel(
        'blog',
        posts.map(post => ({ category: post.frontMatter.category })),
        {
          group: id => getGroupDisplayName(id as BlogGroup, locale),
          category: id => getCategoryDisplayName(id as BlogCategory, locale),
        }
      ),
    [posts, locale]
  )
  const selection = normalizeSelection(chosen, model)

  const matching = posts.filter(post =>
    matchesSelection({ category: post.frontMatter.category, group: post.frontMatter.group }, selection)
  )
  const visible = sortEntries(matching, effectiveSort, totals, p => statsEntryId(p.target), p => p.frontMatter.date)
  const byMonth = effectiveSort === 'newest'
  const feedKey = `${selectionKey(selection)}:${effectiveSort}`

  // Posts arrive newest first, so a month is a run of consecutive posts. Sorted by a count,
  // months mean nothing, so the list is one untitled run.
  const months: { key: string; label: string; posts: BlogPost[] }[] = []
  if (!byMonth) months.push({ key: 'sorted', label: '', posts: visible })
  else for (const post of visible) {
    const key = monthKey(post.frontMatter.date)
    const last = months[months.length - 1]
    if (last && last.key === key) last.posts.push(post)
    else months.push({ key, label: formatMonth(post.frontMatter.date, locale), posts: [post] })
  }

  let row = 0
  const feed =
    visible.length > 0 ? (
      // Keyed by the selection and order, so after a new choice the posts rise in again, one after another.
      <div key={feedKey}>
        {months.map(month => (
          <section key={month.key} aria-label={month.label || undefined} className="mt-8 first:mt-0">
            {byMonth && <h2 className="mb-1 flex items-center gap-3 text-sm font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
              <span>{month.label}</span>
              <span aria-hidden className="h-px flex-1 bg-gray-200 dark:bg-gray-800" />
            </h2>}
            <div>
              {month.posts.map(post => (
                <BlogListItem
                  key={`${post.frontMatter.category}-${post.slug}`}
                  post={post}
                  scale={ratingScales[post.frontMatter.category as ReviewCategory]}
                  delay={staggerDelayS(row++)}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    ) : (
      <div className="py-12 text-center">
        <p className="text-gray-600 dark:text-gray-400">{t.blog.noPosts}</p>
      </div>
    )

  const swap = (
    <TotalsContext.Provider value={totals}>
      <SwapFade swapKey={feedKey}>{feed}</SwapFade>
    </TotalsContext.Provider>
  )

  if (!showFilters) {
    return (
      <div className="mx-auto mt-10 max-w-3xl">
        {totals && (
          <div className="mb-6 flex justify-end">
            <SortButton value={sort} onChange={chooseSort} />
          </div>
        )}
        {swap}
      </div>
    )
  }

  return (
    <div className="mt-10 lg:grid lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-12">
      {watcher}
      <aside className="mb-6 lg:mb-0">
        {/* Below the header (fixed, up to 5rem tall) while the list scrolls. */}
        {/* Narrow screens: the sort button sits to the right of the filter's dropdown; wide
            screens: under the filter in the sidebar. */}
        <div className="flex items-start gap-4 lg:sticky lg:top-24 lg:block">
          <div className="min-w-0 flex-1">
            <CategoryFilter
              variant="sidebar"
              model={model}
              selection={selection}
              onChange={setChosen}
              labels={{
                ariaLabel: t.blog.filterLabel,
                all: t.common.all,
                allIn: name => format(t.common.allIn, { name }),
              }}
            />
          </div>
          {totals && (
            <SortButton
              value={sort}
              onChange={chooseSort}
              className="h-[45px] lg:mt-6 lg:h-auto lg:px-3 lg:py-2 lg:hover:bg-gray-50 lg:dark:hover:bg-gray-800/50"
            />
          )}
        </div>
      </aside>
      <div className="min-h-[24rem] min-w-0">{swap}</div>
    </div>
  )
}
