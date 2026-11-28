// Loads Posts and Projects from a content folder: the one module the site pages, the sitemap
// and the build scripts read content through.
//
// No 'server-only' and no `@/` imports, so scripts run with tsx and vitest can import it.
// The site binds it to the real content folder in lib/content.ts.

import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'
import { normalizeSlug, parseContentFilename, pickLocalized, type LangFile } from './content-lang'
import { LOCALES, DEFAULT_LOCALE, type Locale } from './i18n/config'
import { normalizeFrontMatter, normalizeLinks, normalizeVersions } from './frontmatter'
import { getCategories, getGroupOf, isValidCategory, type CategoryId, type Section } from './taxonomy'
import type { Chapter, ChapterRef, Entry } from './entry-types'

interface RawFile {
  category: string
  slug: string
  file: string // path inside the content folder, for error messages
  data: Record<string, unknown>
  content: string
  // A Work's chapter files, every language; shared by the Work's index files.
  chapters?: LangFile<RawChapter>[]
}

interface RawChapter {
  slug: string
  file: string
  data: Record<string, unknown>
  content: string
}

export interface ContentIndex {
  // Every entry of a section (or of one category), newest first. Each slug appears once, in
  // the requested language where it exists, else in the other one.
  entries<S extends Section>(section: S, lang: Locale, category?: CategoryId<S>): Entry<S>[]
  entry<S extends Section>(section: S, category: string, slug: string, lang: Locale): Entry<S> | null
  // One Chapter of a Work, in the requested language where it exists, else in the other one.
  chapter(category: string, slug: string, chapter: string, lang: Locale): Chapter | null
}

function readFile(file: string): { data: Record<string, unknown>; content: string } | null {
  try {
    const { data, content } = matter(fs.readFileSync(file, 'utf8'))
    return { data: normalizeFrontMatter(data), content }
  } catch (error) {
    console.error(`Error reading MDX file ${file}:`, error)
    return null
  }
}

// The file name a Work's own text is in: `index.zh.mdx`, `index.en.mdx`.
const WORK_INDEX = 'index'

// A Project stored as a folder: `index.<lang>.mdx` is the Project, every other file is one of
// its Chapters (CONTEXT.md, docs/adr/0002). Anything deeper is a content mistake.
function readWork(root: string, category: string, dirName: string): LangFile<RawFile>[] {
  const rel = `portfolio/${category}/${dirName}`
  const folder = path.join(root, 'portfolio', category, dirName)
  const index: LangFile<RawFile>[] = []
  const chapters: LangFile<RawChapter>[] = []

  for (const item of fs.readdirSync(folder, { withFileTypes: true })) {
    if (item.isDirectory()) throw new Error(`${rel}/${item.name}/: a Work folder cannot contain folders`)
    const parsed = parseContentFilename(item.name)
    if (!parsed) continue
    const read = readFile(path.join(folder, item.name))
    if (!read) continue
    const file = `${rel}/${item.name}`
    if (parsed.slug === WORK_INDEX) {
      index.push({ slug: `${category}/${dirName}`, lang: parsed.lang, value: { category, slug: dirName, file, ...read, chapters } })
    } else {
      if (typeof read.data.title !== 'string' || !read.data.title.trim()) {
        throw new Error(`${file}: a chapter needs a title`)
      }
      chapters.push({ slug: parsed.slug, lang: parsed.lang, value: { slug: parsed.slug, file, ...read } })
    }
  }
  if (index.length === 0) throw new Error(`${rel}/: a Work folder needs an index file (index.zh.mdx or index.en.mdx)`)
  return index
}

// Every language version of every entry in a section, in the categories the taxonomy knows.
// Files are keyed by category/slug: a slug is only unique within its category. In the
// portfolio a folder is a Work; the blog has no Works and reads its folders recursively.
function readSection(root: string, section: Section): LangFile<RawFile>[] {
  const files: LangFile<RawFile>[] = []
  for (const category of getCategories(section)) {
    const folder = path.join(root, section, category)
    if (!fs.existsSync(folder)) continue
    if (section === 'portfolio') {
      for (const item of fs.readdirSync(folder, { withFileTypes: true })) {
        if (item.isDirectory()) {
          files.push(...readWork(root, category, item.name))
          continue
        }
        const parsed = parseContentFilename(item.name)
        if (!parsed) continue
        const read = readFile(path.join(folder, item.name))
        if (read) {
          const file = `${section}/${category}/${item.name}`
          files.push({ slug: `${category}/${parsed.slug}`, lang: parsed.lang, value: { category, slug: parsed.slug, file, ...read } })
        }
      }
      continue
    }
    for (const name of fs.readdirSync(folder, { recursive: true })) {
      if (typeof name !== 'string') continue
      const parsed = parseContentFilename(path.basename(name))
      if (!parsed) continue
      const read = readFile(path.join(folder, name))
      if (read) {
        const file = `${section}/${category}/${name.split(path.sep).join('/')}`
        files.push({ slug: `${category}/${parsed.slug}`, lang: parsed.lang, value: { category, slug: parsed.slug, file, ...read } })
      }
    }
  }
  return files
}

function nativeLanguagesOf<T>(files: LangFile<T>[]): Map<string, Locale[]> {
  const native = new Map<string, Locale[]>()
  for (const file of files) {
    const langs = native.get(file.slug) ?? []
    const lang = file.lang ?? DEFAULT_LOCALE
    if (!langs.includes(lang)) langs.push(lang)
    native.set(file.slug, langs)
  }
  return native
}

function chapterRefs(files: LangFile<RawChapter>[], lang: Locale): (ChapterRef & { content: string })[] {
  const native = nativeLanguagesOf(files)
  return pickLocalized(files, lang)
    .map(({ slug, lang: textLang, isFallback, value }) => ({
      slug,
      title: String(value.data.title).trim(),
      label: typeof value.data.label === 'string' && value.data.label.trim() ? value.data.label.trim() : slug,
      lang: textLang,
      isFallback,
      nativeLanguages: LOCALES.filter(l => native.get(slug)!.includes(l)),
      content: value.content,
    }))
    .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
}

// Category comes from the folder and group from the taxonomy, not from the frontmatter.
// github/demo/website are normalized to a list here so every consumer sees one shape,
// regardless of whether the content file wrote a string, a single object, or a list.
function toEntry<S extends Section>(
  section: S,
  { lang, isFallback, value }: { lang: Locale; isFallback: boolean; value: RawFile },
  nativeLanguages: Locale[]
): Entry<S> {
  const { slug } = value
  const category = value.category as CategoryId<S>
  const versions = section === 'portfolio' ? normalizeVersions(value.data.versions, value.file) : []
  // A Project with versions shows only the versions (no separate overview), so text outside
  // them would have nowhere to go.
  if (versions.length > 0 && value.content.trim()) {
    throw new Error(`${value.file}: a Project with \`versions\` must have an empty body. Move the text into a version`)
  }
  return {
    slug,
    frontMatter: {
      ...value.data,
      category,
      group: getGroupOf(section, category),
      github: normalizeLinks(value.data.github),
      demo: normalizeLinks(value.data.demo),
      website: normalizeLinks(value.data.website),
      ...(section === 'portfolio' ? { versions } : {}),
    } as unknown as Entry<S>['frontMatter'],
    content: value.content,
    lang,
    isFallback,
    target: { kind: section, category, slug },
    nativeLanguages,
    chapters: chapterRefs(value.chapters ?? [], lang).map(({ content: _content, ...ref }) => ref),
  }
}

function newestFirst<S extends Section>(entries: Entry<S>[]): Entry<S>[] {
  return entries.sort(
    (a, b) => new Date(b.frontMatter.date || 0).getTime() - new Date(a.frontMatter.date || 0).getTime()
  )
}

export function createContentIndex(root: string, { cache = false }: { cache?: boolean } = {}): ContentIndex {
  const cached = new Map<Section, Map<Locale, Entry[]>>()
  const cachedRaw = new Map<Section, LangFile<RawFile>[]>()

  function rawFiles(section: Section): LangFile<RawFile>[] {
    const hit = cachedRaw.get(section)
    if (hit) return hit
    const files = readSection(root, section)
    if (cache) cachedRaw.set(section, files)
    return files
  }

  function load<S extends Section>(section: S): Map<Locale, Entry<S>[]> {
    const hit = cached.get(section)
    if (hit) return hit as Map<Locale, Entry<S>[]>

    const files = rawFiles(section)
    const native = nativeLanguagesOf(files)

    const byLang = new Map<Locale, Entry<S>[]>()
    for (const lang of LOCALES) {
      const picked = pickLocalized(files, lang).map(file =>
        toEntry(section, file, LOCALES.filter(l => native.get(file.slug)!.includes(l)))
      )
      byLang.set(lang, newestFirst(picked))
    }
    if (cache) cached.set(section, byLang as Map<Locale, Entry[]>)
    return byLang
  }

  function entry<S extends Section>(section: S, category: string, slug: string, lang: Locale): Entry<S> | null {
    if (!isValidCategory(section, category)) return null
    const wanted = normalizeSlug(slug)
    return (
      (load(section).get(lang) ?? []).find(
        e => e.frontMatter.category === category && e.slug.normalize('NFC') === wanted
      ) ?? null
    )
  }

  return {
    entries(section, lang, category) {
      const all = load(section).get(lang) ?? []
      return category ? all.filter(e => e.frontMatter.category === category) : [...all]
    },
    entry,
    chapter(category, slug, chapter, lang) {
      const work = entry('portfolio', category, slug, lang)
      if (!work || work.chapters.length === 0) return null
      const wanted = normalizeSlug(chapter)
      // Entries keep only the chapter list; the chapter's text is read from the raw files.
      const raw = rawFiles('portfolio').find(f => f.slug === `${category}/${work.slug}`)?.value.chapters ?? []
      const found = chapterRefs(raw, lang).find(c => c.slug.normalize('NFC') === wanted)
      return found ? { ...found, work } : null
    },
  }
}
