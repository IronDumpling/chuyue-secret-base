import type { Locale } from './i18n/config'
import { absoluteUrl } from './site'
import { pagePath, shareImagePath } from './share-paths'
import { summarize, type PageInfo } from './seo'

export interface ShareProps {
  title: string
  description?: string
  url: string
  posterPath: string
  filename: string
}

// The share button's data for a page, from the same PageInfo as the page's metadata
// (entryPage / chapterPage in lib/seo.ts), so what is shared matches what search engines see.
export function getShareProps(page: PageInfo, lang: Locale): ShareProps {
  const { target } = page
  return {
    title: page.title,
    description: summarize(page.description, page.body) || undefined,
    url: absoluteUrl(pagePath(target, lang)),
    posterPath: shareImagePath(target, 'poster', lang),
    filename: `${target.slug}-${lang}-poster.jpg`,
  }
}
