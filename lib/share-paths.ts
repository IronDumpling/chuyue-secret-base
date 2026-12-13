import type { Locale } from './i18n/config'

type PageKind = 'blog' | 'portfolio'

// Which page: everything its URL and its share images are built from.
export interface PageTarget {
  kind: PageKind
  category: string
  slug: string
  chapter?: string // a Chapter of a Work: one more URL segment, same share images as the Work
}

// The page without its chapter: section, category, slug.
export function segments(t: PageTarget): string[] {
  return [t.kind, t.category, t.slug]
}

// Both languages have every page: a post without a Chinese version is still served at
// /zh/... (in English, with a notice), so this works for any target and language.
export function pagePath(t: PageTarget, lang: Locale): string {
  const parts = t.chapter ? [...segments(t), t.chapter] : segments(t)
  return `/${lang}/${parts.join('/')}/`
}

export function shareImagePath(t: PageTarget, variant: 'og' | 'poster', lang: Locale): string {
  return `/share/${variant}/${lang}/${segments(t).join('/')}.jpg`
}

export function siteOgPath(lang: Locale): string {
  return `/share/og/${lang}/site.jpg`
}
