// Client-safe type definitions for entries (Posts and Projects).
// These types can be imported in client components.

import type { Locale } from './i18n/config'
import type { BlogCategory, BlogGroup, PortfolioCategory, PortfolioGroup, Section } from './taxonomy'
import type { Link, Version } from './frontmatter'
import type { PageTarget } from './share-paths'
import type { ProjectContext } from './portfolio-utils'

// Re-exported so pages can take the frontmatter types from one place.
export type { Link, Version }

export interface BlogFrontMatter {
  title: string
  category: BlogCategory // from the folder
  group: BlogGroup // from lib/taxonomy.ts
  date: string
  rating?: number // Only used for reviews
  images?: string[]
  description?: string
  github: Link[] // normalized by lib/entries.ts from string | object | list
  demo: Link[]
  website: Link[]
}

export interface PortfolioFrontMatter {
  title: string
  category: PortfolioCategory // from the folder
  group: PortfolioGroup // from lib/taxonomy.ts
  date: string
  context?: ProjectContext // where it was made; not a category
  tags?: string[]
  images?: string[]
  description?: string
  github: Link[] // normalized by lib/entries.ts from string | object | list
  demo: Link[]
  website: Link[]
  versions: Version[] // [] when the Project has a single version; see CONTEXT.md
}

interface FrontMatterOf {
  blog: BlogFrontMatter
  portfolio: PortfolioFrontMatter
}

// One Post or Project in one language.
export interface Entry<S extends Section = Section> {
  slug: string
  frontMatter: FrontMatterOf[S]
  content: string
  lang: Locale // language the text is in
  isFallback: boolean // true when it is not the language the page asked for
  target: PageTarget // section, category and slug: everything a URL is built from
  nativeLanguages: Locale[] // languages this entry is really written in
  chapters: ChapterRef[] // a Work's chapters in order; [] for a single-file entry
}

// One Chapter of a Work (a Project stored as a folder), as listed on every page of the Work.
export interface ChapterRef {
  slug: string // file name without the language, e.g. '01'; the URL segment after the Work
  title: string
  label: string // tab text; defaults to the slug
  target: PageTarget // the Work's target plus this chapter
  lang: Locale // language the chapter is in
  nativeLanguages: Locale[]
}

// A Chapter with its text, and the Work it belongs to (in the same requested language).
export interface Chapter extends ChapterRef {
  content: string
  work: Entry<'portfolio'>
}

export type BlogPost = Entry<'blog'>
export type PortfolioProject = Entry<'portfolio'>
