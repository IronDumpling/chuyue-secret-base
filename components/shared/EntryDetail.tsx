import type { ReactNode } from 'react'
import { renderMDX } from '@/components/shared/MDXContent'
import TableOfContents from '@/components/shared/toc/TableOfContents'
import ReadAloudProvider from '@/components/shared/read-aloud/ReadAloudProvider'
import ReadAloudButton from '@/components/shared/read-aloud/ReadAloudButton'
import { CONTENT_ID, TITLE_ID } from '@/components/shared/read-aloud/extract'
import MDXHeaderImage from '@/components/shared/MDXHeaderImage'
import ShareBar from '@/components/shared/ShareBar'
import { EntryStatsProvider } from '@/components/shared/stats/EntryStatsProvider'
import EntryStatsLine from '@/components/shared/stats/EntryStatsLine'
import ReactionBar from '@/components/shared/stats/ReactionBar'
import LinkTile from '@/components/shared/LinkTile'
import ListBackLink from '@/components/shared/ListBackLink'
import FallbackNotice from '@/components/shared/FallbackNotice'
import type { FolderItem } from '@/components/shared/folder-stack/FolderStack'
import WorkStack from '@/components/shared/folder-stack/Work'
import { VersionsProvider, VersionStack, VersionToc } from '@/components/shared/folder-stack/Versions'
import { describeLink, pickPrimaryLink, secondaryLinks } from '@/lib/link-icon'
import { getShareProps } from '@/lib/share'
import { chapterPage, entryPage } from '@/lib/seo'
import { formatLongDay } from '@/lib/date'
import { localePath } from '@/lib/i18n/paths'
import { getDictionary } from '@/lib/i18n'
import { TOC_MIN_HEADINGS } from '@/lib/toc'
import { FOLDER_STACK_ID, PROLOGUE_HASH, versionHash } from '@/lib/folder-stack'
import { pagePath } from '@/lib/share-paths'
import { statsEntryId } from '@/lib/stats/entry-id'
import type { TocHeading } from '@/lib/rehype-collect-headings'
import type { Locale } from '@/lib/i18n/config'
import type { Section } from '@/lib/taxonomy'
import type { Chapter, Entry, Version } from '@/lib/entry-types'

const PLACEHOLDER: Record<Section, string> = {
  blog: '/images/placeholder/blog-default.jpg',
  portfolio: '/images/placeholder/portofolio-default.jpg',
}

const PROSE = 'prose prose-lg dark:prose-invert max-w-none'

interface EntryDetailProps {
  entry: Entry
  lang: Locale // language of the page, which may differ from the language of the text
  badges?: ReactNode // shown after the date: what differs between a Post and a Project
  // On a chapter's page: the chapter, open. Left out on the Work's own page, where every
  // chapter is closed (the stack is the Work's contents) and the prologue opens in place.
  chapter?: Chapter
}

type Dictionary = ReturnType<typeof getDictionary>

// What differs between a plain body, a Project's versions and a Work's chapters. The page
// layout calls these without knowing which kind it has.
interface Body {
  node: ReactNode // the body column below the link tiles
  toc: (variant: 'sidebar' | 'floating') => ReactNode
  hasToc: boolean
  contentLang: Locale
  wrap?: (page: ReactNode) => ReactNode // state the body shares with the rest of the page
}

function plainToc(headings: TocHeading[], t: Dictionary): Pick<Body, 'toc' | 'hasToc'> {
  return {
    toc: variant => <TableOfContents headings={headings} labels={t.toc} variant={variant} />,
    hasToc: headings.length >= TOC_MIN_HEADINGS,
  }
}

// The page of one Post or Project. Owns the layout and the DOM contract the table of
// contents and read-aloud rely on (TITLE_ID, CONTENT_ID, the .prose body). A Project with
// versions and a Work with chapters show their body as a folder stack (CONTEXT.md).
export default async function EntryDetail({ entry, lang, badges, chapter }: EntryDetailProps) {
  const section = entry.target.kind
  const { title, images } = entry.frontMatter
  const t = getDictionary(lang)
  const versions = entry.target.kind === 'portfolio' ? (entry as Entry<'portfolio'>).frontMatter.versions : []

  const body: Body =
    versions.length > 0
      ? await versionsBody(entry, versions, t)
      : entry.chapters.length > 0
        ? await workBody(entry, chapter, lang, t)
        : await plainBody(entry, t)

  // One row of same-size icon tiles. The primary link (demo > website > github, see
  // lib/link-icon.ts) is accented; secondary links and Share are neutral.
  const links = { github: entry.frontMatter.github, demo: entry.frontMatter.demo, website: entry.frontMatter.website }
  const primary = pickPrimaryLink(links)
  const secondary = secondaryLinks(links, primary)
  // The same PageInfo the route's metadata is built from, so the share text matches it.
  const pageInfo = chapter ? chapterPage(chapter) : entryPage(entry)
  // Reader stats belong to the Entry: both languages and every chapter share one count.
  const statsId = statsEntryId(entry.target)

  const page = (
    <ReadAloudProvider lang={body.contentLang} title={title} hasToc={body.hasToc}>
      {/* Wide screens: three columns with the table of contents in the left gutter, so the
          body column keeps its width and stays centred. */}
      <div className="container max-w-4xl xl:grid xl:max-w-none xl:grid-cols-[1fr_minmax(0,52rem)_1fr] xl:gap-8">
        <aside className="hidden xl:block">{body.toc('sidebar')}</aside>
        <div className="min-w-0">
          <FallbackNotice pageLang={lang} contentLang={body.contentLang} />
          {/* Header */}
          <div className="mb-8">
            <ListBackLink
              href={localePath(lang, `/${section}`)}
              className="inline-flex items-center gap-2 text-primary-600 dark:text-primary-400 hover:underline mb-4"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              {t[section].back}
            </ListBackLink>
            <h1 id={TITLE_ID} lang={entry.lang} className="text-4xl font-bold mb-4">{title}</h1>
            <div className="flex flex-wrap items-center gap-4 text-gray-600 dark:text-gray-400 mb-4">
              <span className="text-sm">{formatLongDay(entry.frontMatter.date, lang)}</span>
              <EntryStatsLine />
              {badges}
            </div>
          </div>

          <MDXHeaderImage images={images && images.length > 0 ? images : [PLACEHOLDER[section]]} title={title} />

          <div className="flex flex-wrap items-start gap-4 mb-8">
            {primary && <LinkTile href={primary.url} {...tileProps(primary)} accent />}
            {secondary.map(link => (
              <LinkTile key={link.url} href={link.url} {...tileProps(link)} />
            ))}
            <ShareBar {...getShareProps(pageInfo, lang)} />
            <ReadAloudButton />
          </div>

          {body.node}
          <ReactionBar />
        </div>
      </div>
      <div className="xl:hidden">{body.toc('floating')}</div>
    </ReadAloudProvider>
  )

  const stats = <EntryStatsProvider entry={statsId}>{page}</EntryStatsProvider>

  return (
    <article className="toc-shift section bg-white dark:bg-gray-900">
      {body.wrap ? body.wrap(stats) : stats}
    </article>
  )
}

async function plainBody(entry: Entry, t: Dictionary): Promise<Body> {
  const { content, headings } = await renderMDX(entry.content)
  return {
    node: (
      <div id={CONTENT_ID} lang={entry.lang} className={PROSE}>
        {content}
      </div>
    ),
    ...plainToc(headings, t),
    contentLang: entry.lang,
  }
}

// The open folder's one heading: its title. Its label (V2, 第一幕, 01) is on the folder's tab.
function folderHeading(title: string, aside?: ReactNode) {
  return (
    <div className="mb-6 border-b border-gray-200 pb-4 dark:border-gray-800">
      {/* Not an h2: the table of contents lists the text's own headings only. */}
      <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{title}</p>
      {aside}
    </div>
  )
}

// Each version's images lead its text, rendered like images in the body (lightbox, base path).
function versionSource(v: Version): string {
  const pictures = v.images.map(src => `![${v.name}](${src})`).join('\n\n')
  return pictures ? `${pictures}\n\n${v.body}` : v.body
}

async function versionsBody(entry: Entry, versions: Version[], t: Dictionary): Promise<Body> {
  const rendered = await Promise.all(versions.map(v => renderMDX(versionSource(v), { idPrefix: `v${v.index}-` })))
  const items: FolderItem[] = versions.map(v => ({
    key: `v${v.index}`,
    label: v.label,
    title: v.name,
    href: versionHash(v.index - 1),
  }))
  const panels = versions.map((v, i) => (
    <div key={v.index}>
        {folderHeading(
          v.name,
          <>
            {v.summary && <p className="mt-2 text-gray-600 dark:text-gray-400">{v.summary}</p>}
            {v.links.length > 0 && (
              <div className="mt-4 flex flex-wrap items-start gap-4">
                {v.links.map(link => (
                  <LinkTile key={link.url} href={link.url} {...tileProps(link)} />
                ))}
              </div>
            )}
          </>
        )}
      <div lang={entry.lang} className={PROSE}>
        {rendered[i].content}
      </div>
    </div>
  ))
  const headings = rendered.map(r => r.headings)
  return {
    node: <VersionStack items={items} panels={panels} labels={t.folderStack} />,
    // The table of contents follows the open version (VersionsProvider, in `wrap`).
    toc: variant => <VersionToc headings={headings} labels={t.toc} variant={variant} />,
    hasToc: headings.some(list => list.length >= TOC_MIN_HEADINGS),
    contentLang: entry.lang,
    wrap: page => <VersionsProvider count={versions.length}>{page}</VersionsProvider>,
  }
}

async function workBody(entry: Entry, chapter: Chapter | undefined, lang: Locale, t: Dictionary): Promise<Body> {
  const workPath = pagePath(entry.target, lang)
  const hasPrologue = entry.content.trim().length > 0
  const prologue = t.folderStack.prologue
  const items: FolderItem[] = [
    ...(hasPrologue ? [{ key: 'prologue', label: prologue, title: prologue, href: `${workPath}${PROLOGUE_HASH}` }] : []),
    ...entry.chapters.map(c => ({
      key: c.slug,
      label: c.label,
      title: c.title,
      href: `${pagePath(c.target, lang)}#${FOLDER_STACK_ID}`,
    })),
  ]
  // A chapter's page shows that chapter; the Work's page holds the prologue (closed at first).
  const index = chapter ? items.findIndex(i => i.key === chapter.slug) : hasPrologue ? 0 : -1
  const source = chapter ? chapter.content : entry.content
  const contentLang = chapter ? chapter.lang : entry.lang
  const { content, headings } = source.trim() ? await renderMDX(source) : { content: null, headings: [] }
  const shown = index >= 0 ? items[index] : null

  return {
    node: (
      <WorkStack
        items={items}
        chapterIndex={chapter ? index : undefined}
        closeHref={`${workPath}#${FOLDER_STACK_ID}`}
        labels={t.folderStack}
      >
        {shown && (
          <div id={CONTENT_ID} lang={contentLang}>
            {folderHeading(shown.title)}
            <div className={PROSE}>{content}</div>
          </div>
        )}
      </WorkStack>
    ),
    ...plainToc(headings, t),
    contentLang,
  }
}

function tileProps(link: Parameters<typeof describeLink>[0]) {
  const { iconId, label } = describeLink(link)
  return { iconId, label }
}
