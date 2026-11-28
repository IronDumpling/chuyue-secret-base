import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getEntries, getEntry } from '@/lib/content'
import EntryDetail from '@/components/shared/EntryDetail'
import ProjectBadges from '@/components/portfolio/ProjectBadges'
import { buildEntryMetadata } from '@/lib/seo'
import type { Locale } from '@/lib/i18n/config'

interface ProjectPageProps {
  params: {
    lang: Locale
    category: string
    slug: string
  }
}

export function generateStaticParams() {
  return getEntries('portfolio', 'en').map(project => ({
    category: project.frontMatter.category,
    slug: project.slug,
  }))
}

export function generateMetadata({ params }: ProjectPageProps): Metadata {
  const project = getEntry('portfolio', params.category, params.slug, params.lang)
  return project ? buildEntryMetadata(project, params.lang) : {}
}

export default function ProjectPage({ params }: ProjectPageProps) {
  const project = getEntry('portfolio', params.category, params.slug, params.lang)
  if (!project) notFound()

  return (
    <EntryDetail
      entry={project}
      lang={params.lang}
      badges={<ProjectBadges tags={project.frontMatter.tags} />}
    />
  )
}
