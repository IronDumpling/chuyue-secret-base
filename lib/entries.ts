// Loads Posts and Projects from a content folder: the one module the site pages, the sitemap
// and the build scripts read content through.
//
// No 'server-only' and no `@/` imports, so scripts run with tsx and vitest can import it.
// The site binds it to the real content folder in lib/content.ts.

import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'
import { isWorkIndex, normalizeSlug, parseContentFilename, pickLocalized, type LangFile } from './content-lang'
import { LOCALES, DEFAULT_LOCALE, type Locale } from './i18n/config'
import { normalizeFrontMatter, normalizeLinks, normalizeVersions } from './frontmatter'
import { getCategories, getGroupOf, isValidCategory, type CategoryId, type Section } from './taxonomy'
import type { Chapter, ChapterRef, Entry } from './entry-types'
import type { PageTarget } from './share-paths'
import { dateValue } from './date'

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

type ChapterText = ChapterRef & { content: string }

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

// A Project stored as a folder: `index.<lang>.mdx` is the Project, every other file is one of
// its Chapters (CONTEXT.md, docs/adr/0002). Anything deeper is a content mistake. A folder with
// no markdown in it is a leftover and is skipped, as the build's layout check skips it.
function readWork(root: string, category: string, dirName: string): LangFile<RawFile>[] {
  const rel = `portfolio/${category}/${dirName}`
  const folder = path.join(root, 'portfolio', category, dirName)
  const items = fs.readdirSync(folder, { withFileTypes: true })
  if (!items.some(item => item.isFile() && parseContentFilename(item.name))) return []

  const index: LangFile<RawFile>[] = []
  const chapters: LangFile<RawChapter>[] = []
  for (const item of items) {
    if (item.isDirectory()) throw new Error(`${rel}/${item.name}/: a Work folder cannot contain folders`)
    const parsed = parseContentFilename(item.name)
    if (!parsed) continue
    const read = readFile(path.join(folder, item.name))
    if (!read) continue
    const file = `${rel}/${item.name}`
    if (isWorkIndex(item.name)) {
      index.push({ slug: `${category}/${dirName}`, lang: parsed.lang, value: { category, slug: dirName, file, ...read, chapters } })
      continue
    }
    if (typeof read.data.title !== 'string' || !read.data.title.trim()) {
      throw new Error(`${file}: a chapter needs a title`)
    }
    // The CMS saves the Work and the order it builds the path from; the site reads both from
    // the path, so a file moved by hand must not keep stale ones.
    const { work, order } = read.data
    if ((work !== undefined && work !== dirName) || (order !== undefined && String(order) !== parsed.slug)) {
      throw new Error(`${file}: its work/order (${String(work)}/${String(order)}) do not match its folder and file name`)
    }
    chapters.push({ slug: parsed.slug, lang: parsed.lang, value: { slug: parsed.slug, file, ...read } })
  }
  if (index.length === 0) throw new Error(`${rel}/: a Work folder needs an index file (index.zh.mdx or index.en.mdx)`)
  return index
}

// Every language version of every entry in a section, in the categories the taxonomy knows.
// Files are keyed by category/slug: a slug is only unique within its category. In the
// portfolio a folder is a Work; the blog has no Works and reads its folders recursively.
function readSection(root: string, section: Section): LangFile<RawFile>[] {
  const files: LangFile<RawFile>[] = []
  const add = (category: string, name: string) => {
    const parsed = parseContentFilename(path.basename(name))
    if (!parsed) return
    const read = readFile(path.join(root, section, category, name))
    if (!read) return
    const file = `${section}/${category}/${name.split(path.sep).join('/')}`
    files.push({ slug: `${category}/${parsed.slug}`, lang: parsed.lang, value: { category, slug: parsed.slug, file, ...read } })
  }

  for (const category of getCategories(section)) {
    const folder = path.join(root, section, category)
    if (!fs.existsSync(folder)) continue
    if (section === 'portfolio') {
      for (const item of fs.readdirSync(folder, { withFileTypes: true })) {
        if (item.isDirectory()) files.push(...readWork(root, category, item.name))
        else add(category, item.name)
      }
    } else {
      for (const name of fs.readdirSync(folder, { recursive: true })) {
        if (typeof name === 'string') add(category, name)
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

function chapterTexts(files: LangFile<RawChapter>[], lang: Locale, work: PageTarget): ChapterText[] {
  const native = nativeLanguagesOf(files)
  return pickLocalized(files, lang)
    .map(({ slug, lang: textLang, value }) => ({
      slug,
      title: String(value.data.title).trim(),
      label: typeof value.data.label === 'string' && value.data.label.trim() ? value.data.label.trim() : slug,
      target: { ...work, chapter: slug },
      lang: textLang,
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
  nativeLanguages: Locale[],
  chapters: ChapterRef[]
): Entry<S> {
  const { slug } = value
  const category = value.category as CategoryId<S>
  const versions = section === 'portfolio' ? normalizeVersions(value.data.versions, value.file) : []
  // A Project with versions shows only the versions (no separate overview), so text outside
  // them would have nowhere to go; and it is one page, so it cannot also be a Work.
  if (versions.length > 0 && value.content.trim()) {
    throw new Error(`${value.file}: a Project with \`versions\` must have an empty body. Move the text into a version`)
  }
  if (versions.length > 0 && chapters.length > 0) {
    throw new Error(`${value.file}: a Work has chapters, it cannot also have \`versions\``)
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
    chapters,
  }
}

function newestFirst<S extends Section>(entries: Entry<S>[]): Entry<S>[] {
  return entries.sort(
    (a, b) => dateValue(b.frontMatter.date || '') - dateValue(a.frontMatter.date || '')
  )
}

interface Loaded<S extends Section> {
  byLang: Map<Locale, Entry<S>[]>
  // Chapter texts by language, keyed category/work/chapter: kept from the same pass that lists
  // the chapters on their Work, so a chapter page is a lookup.
  chapters: Map<Locale, Map<string, ChapterText>>
}

const chapterKey = (category: string, work: string, chapter: string) => `${category}/${work}/${chapter}`

export function createContentIndex(root: string, { cache = false }: { cache?: boolean } = {}): ContentIndex {
  const cached = new Map<Section, Loaded<Section>>()

  function load<S extends Section>(section: S): Loaded<S> {
    const hit = cached.get(section)
    if (hit) return hit as unknown as Loaded<S>

    const files = readSection(root, section)
    const native = nativeLanguagesOf(files)

    const loaded: Loaded<S> = { byLang: new Map(), chapters: new Map() }
    for (const lang of LOCALES) {
      const texts = new Map<string, ChapterText>()
      const picked = pickLocalized(files, lang).map(file => {
        const work = { kind: section, category: file.value.category, slug: file.value.slug }
        const chapters = chapterTexts(file.value.chapters ?? [], lang, work)
        for (const c of chapters) texts.set(chapterKey(file.value.category, file.value.slug, c.slug), c)
        const refs = chapters.map(({ content: _content, ...ref }) => ref)
        return toEntry(section, file, LOCALES.filter(l => native.get(file.slug)!.includes(l)), refs)
      })
      loaded.byLang.set(lang, newestFirst(picked))
      loaded.chapters.set(lang, texts)
    }
    if (cache) cached.set(section, loaded as unknown as Loaded<Section>)
    return loaded
  }

  function find<S extends Section>(all: Entry<S>[], category: string, slug: string): Entry<S> | null {
    const wanted = normalizeSlug(slug)
    return all.find(e => e.frontMatter.category === category && e.slug.normalize('NFC') === wanted) ?? null
  }

  return {
    entries(section, lang, category) {
      const all = load(section).byLang.get(lang) ?? []
      return category ? all.filter(e => e.frontMatter.category === category) : [...all]
    },
    entry(section, category, slug, lang) {
      if (!isValidCategory(section, category)) return null
      return find(load(section).byLang.get(lang) ?? [], category, slug)
    },
    chapter(category, slug, chapter, lang) {
      if (!isValidCategory('portfolio', category)) return null
      const loaded = load('portfolio')
      const work = find(loaded.byLang.get(lang) ?? [], category, slug)
      if (!work) return null
      const text = loaded.chapters.get(lang)?.get(chapterKey(category, work.slug, normalizeSlug(chapter)))
      return text ? { ...text, work } : null
    },
  }
}
