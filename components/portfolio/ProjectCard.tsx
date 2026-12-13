'use client'

import Link from 'next/link'
import type { PortfolioProject } from '@/lib/entry-types'
import RotatingImage from '@/components/shared/RotatingImage'
import { useLocale, useLocalePath } from '@/components/shared/LocaleProvider'
import { getContextDisplayName } from '@/lib/portfolio-utils'
import { formatMonth } from '@/lib/date'
import ListStats from '@/components/shared/stats/ListStats'
import { statsEntryId } from '@/lib/stats/entry-id'

interface ProjectCardProps {
  project: PortfolioProject
}

export default function ProjectCard({ project }: ProjectCardProps) {
  const locale = useLocale()
  const lp = useLocalePath()
  const images = project.frontMatter.images
  const defaultImage = '/images/placeholder/portofolio-default.jpg'

  return (
    <Link
      href={lp(`/portfolio/${project.frontMatter.category}/${project.slug}`)}
      className="group flex h-full flex-col bg-white dark:bg-gray-900 rounded-lg shadow-md overflow-hidden hover:shadow-xl transition-shadow duration-300"
    >
      <div className="relative h-48 overflow-hidden">
        <RotatingImage
          images={images}
          alt={project.frontMatter.title}
          defaultSrc={defaultImage}
          className="object-cover group-hover:scale-110 transition-transform duration-300"
        />
      </div>
      <div className="flex flex-1 flex-col p-6">
        <h3 className="text-xl font-semibold mb-2 line-clamp-2 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors">
          {project.frontMatter.title}
        </h3>
        <p className="text-gray-600 dark:text-gray-400 text-sm mb-4 line-clamp-2">
          {project.frontMatter.description || project.content.substring(0, 150) + '...'}
        </p>
        <div className="flex flex-wrap gap-2 mb-4">
          {project.frontMatter.context && (
            <span className="px-2 py-1 text-xs bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded">
              {getContextDisplayName(project.frontMatter.context, locale)}
            </span>
          )}
          {project.frontMatter.tags?.slice(0, project.frontMatter.context ? 2 : 3).map((tag, index) => (
            <span
              key={index}
              className="px-2 py-1 text-xs bg-primary-100 dark:bg-primary-900/20 text-primary-700 dark:text-primary-300 rounded"
            >
              {tag}
            </span>
          ))}
        </div>
        <div className="mt-auto flex justify-between gap-3 text-sm text-gray-500 dark:text-gray-500">
          <span>{formatMonth(project.frontMatter.date, locale)}</span>
          <ListStats entry={statsEntryId(project.target)} />
        </div>
      </div>
    </Link>
  )
}

