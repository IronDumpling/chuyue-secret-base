'use client'

import { useMemo } from 'react'
import type { PortfolioProject } from '@/lib/entry-types'
import ProjectCard from './ProjectCard'
import CategoryFilter from '@/components/shared/filter/CategoryFilter'
import { useUrlSelection } from '@/components/shared/filter/useUrlSelection'
import { getCategoryDisplayName, getGroupDisplayName } from '@/lib/portfolio-utils'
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
import { m } from 'motion/react'
import { SPRINGS, staggerDelayS } from '@/lib/motion/springs'
import { useLocale, useT } from '@/components/shared/LocaleProvider'
import { format } from '@/lib/i18n/format'
import type { PortfolioCategory, PortfolioGroup } from '@/lib/taxonomy'

interface ProjectGridProps {
  projects: PortfolioProject[]
}

export default function ProjectGrid({ projects }: ProjectGridProps) {
  const locale = useLocale()
  const t = useT()
  const { selection: chosen, choose: setChosen, sort, chooseSort, watcher } = useUrlSelection()
  const totals = useTotals()
  // Until the numbers arrive (or if they never do), the grid is newest first, whatever the address says.
  const effectiveSort = totals ? sort : 'newest'

  const model = useMemo(
    () =>
      buildFilterModel(
        'portfolio',
        projects.map(project => ({ category: project.frontMatter.category })),
        {
          group: id => getGroupDisplayName(id as PortfolioGroup, locale),
          category: id => getCategoryDisplayName(id as PortfolioCategory, locale),
        }
      ),
    [projects, locale]
  )
  const selection = normalizeSelection(chosen, model)

  const matching = projects.filter(project =>
    matchesSelection({ category: project.frontMatter.category, group: project.frontMatter.group }, selection)
  )
  const visible = sortEntries(matching, effectiveSort, totals, p => statsEntryId(p.target), p => p.frontMatter.date)
  const gridKey = `${selectionKey(selection)}:${effectiveSort}`

  return (
    <div>
      {watcher}
      {/* The sort button: right of the filter on narrow screens, at the end of the tab row from md. */}
      <div className="relative mb-8 mt-10 flex items-start gap-4 md:block">
        <div className="min-w-0 flex-1">
        <CategoryFilter
          variant="topbar"
          model={model}
          selection={selection}
          onChange={setChosen}
          labels={{
            ariaLabel: t.portfolio.filterLabel,
            all: t.common.all,
            allIn: name => format(t.common.allIn, { name }),
          }}
        />
        </div>
        {totals && (
          <SortButton
            value={sort}
            onChange={chooseSort}
            className="h-[45px] md:absolute md:right-0 md:top-0 md:h-10"
          />
        )}
      </div>

      <TotalsContext.Provider value={totals}>
      <SwapFade swapKey={gridKey}>
      {visible.length > 0 ? (
        // Keyed by the selection, so after a new choice the projects rise in again, one after another.
        <div key={gridKey} className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {visible.map((project, index) => (
            <m.div
              key={`${project.frontMatter.category}-${project.slug}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...SPRINGS.snappy, delay: staggerDelayS(index) }}
            >
              <ProjectCard project={project} />
            </m.div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12">
          <p className="text-gray-600 dark:text-gray-400">{t.portfolio.noProjects}</p>
        </div>
      )}
      </SwapFade>
      </TotalsContext.Provider>
    </div>
  )
}
