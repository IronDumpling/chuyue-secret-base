import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getChapter, getEntries } from '@/lib/content'
import EntryDetail from '@/components/shared/EntryDetail'
import ProjectBadges from '@/components/portfolio/ProjectBadges'
import { buildChapterMetadata } from '@/lib/seo'
import type { Locale } from '@/lib/i18n/config'

interface ChapterPageProps {
  params: {
    lang: Locale
    category: string
    slug: string
    chapter: string
  }
}

// Every chapter of every Work. Chapters fall back to the other language like Entries do, so
// listing them from one language gives every slug.
export function generateStaticParams() {
  return getEntries('portfolio', 'en').flatMap(work =>
    work.chapters.map(chapter => ({
      category: work.frontMatter.category,
      slug: work.slug,
      chapter: chapter.slug,
    }))
  )
}

export function generateMetadata({ params }: ChapterPageProps): Metadata {
  const chapter = getChapter(params.category, params.slug, params.chapter, params.lang)
  return chapter ? buildChapterMetadata(chapter, params.lang) : {}
}

export default function ChapterPage({ params }: ChapterPageProps) {
  const chapter = getChapter(params.category, params.slug, params.chapter, params.lang)
  if (!chapter) notFound()

  return (
    <EntryDetail
      entry={chapter.work}
      lang={params.lang}
      badges={<ProjectBadges tags={chapter.work.frontMatter.tags} />}
      chapter={chapter}
    />
  )
}
