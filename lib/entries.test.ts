import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createContentIndex } from './entries'

let dir: string
function write(rel: string, text: string) {
  const full = path.join(dir, rel)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, text)
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'entries-'))
})
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

describe('entries', () => {
  it('takes category and group from the folder, not the frontmatter', () => {
    write('blog/films/her-review.mdx', '---\ntitle: "Her Review"\ncategory: "music"\nrating: 8\n---\n\nBody text')
    write('portfolio/applications/pact.mdx', '---\ntitle: "PA:CT"\n---\n\nPact body')

    const index = createContentIndex(dir)
    const [her] = index.entries('blog', 'en')
    expect(her).toMatchObject({
      slug: 'her-review',
      frontMatter: { title: 'Her Review', category: 'films', group: 'reviews', rating: 8 },
      target: { kind: 'blog', category: 'films', slug: 'her-review' },
      lang: 'en',
      isFallback: false,
    })
    expect(her.content.trim()).toBe('Body text')

    const [pact] = index.entries('portfolio', 'en')
    expect(pact.frontMatter).toMatchObject({ category: 'applications', group: 'computing' })
  })

  it('ignores folders that are not categories, non-markdown files and a missing root', () => {
    write('blog/not-a-category/x.mdx', '---\ntitle: "X"\n---\n')
    write('blog/music/notes.txt', 'nope')
    expect(createContentIndex(dir).entries('blog', 'en')).toEqual([])
    expect(createContentIndex(path.join(dir, 'missing')).entries('blog', 'en')).toEqual([])
  })

  it('finds posts in subfolders of a category', () => {
    write('blog/music/2026/deep.mdx', '---\ntitle: "Deep"\n---\n')
    expect(createContentIndex(dir).entries('blog', 'en').map(e => e.slug)).toEqual(['deep'])
  })

  it('keeps the same slug in two categories apart', () => {
    write('blog/music/same.mdx', '---\ntitle: "Music"\n---\n')
    write('blog/films/same.zh.mdx', '---\ntitle: "电影"\n---\n')
    const index = createContentIndex(dir)
    expect(index.entries('blog', 'en')).toHaveLength(2)
    expect(index.entry('blog', 'music', 'same', 'zh')).toMatchObject({ lang: 'en', nativeLanguages: ['en'] })
    expect(index.entry('blog', 'films', 'same', 'en')).toMatchObject({ lang: 'zh', nativeLanguages: ['zh'] })
  })

  it('filters by category', () => {
    write('blog/music/a.mdx', '---\ntitle: "A"\n---\n')
    write('blog/films/b.mdx', '---\ntitle: "B"\n---\n')
    expect(createContentIndex(dir).entries('blog', 'en', 'films').map(e => e.slug)).toEqual(['b'])
  })

  it('serves the requested language, falls back to the other one, and lists the native ones', () => {
    write('blog/music/a.mdx', '---\ntitle: "A"\n---\nen body')
    write('blog/music/a.zh.mdx', '---\ntitle: "甲"\n---\nzh body')
    write('blog/music/b.mdx', '---\ntitle: "B"\n---\nonly english')
    write('portfolio/applications/p.zh.mdx', '---\ntitle: "项目"\n---\nonly chinese')
    const index = createContentIndex(dir)

    const zh = index.entries('blog', 'zh')
    expect(zh.find(e => e.slug === 'a')).toMatchObject({ frontMatter: { title: '甲' }, lang: 'zh', isFallback: false })
    expect(zh.find(e => e.slug === 'b')).toMatchObject({ frontMatter: { title: 'B' }, lang: 'en', isFallback: true })
    expect(zh.find(e => e.slug === 'a')!.nativeLanguages).toEqual(['en', 'zh'])
    expect(zh.find(e => e.slug === 'b')!.nativeLanguages).toEqual(['en'])

    const [p] = index.entries('portfolio', 'en')
    expect(p).toMatchObject({ lang: 'zh', isFallback: true, nativeLanguages: ['zh'] })
  })

  it('prefers an explicit .en.mdx over an unmarked .mdx', () => {
    write('blog/music/a.mdx', '---\ntitle: "Unmarked"\n---\n')
    write('blog/music/a.en.mdx', '---\ntitle: "Explicit"\n---\n')
    const entries = createContentIndex(dir).entries('blog', 'en')
    expect(entries).toHaveLength(1)
    expect(entries[0].frontMatter.title).toBe('Explicit')
  })

  it('normalizes links and unquoted dates', () => {
    write('blog/films/a.mdx', '---\ntitle: "A"\ndate: 2026-01-04\nwebsite: "https://example.com"\n---\n')
    write(
      'portfolio/applications/p.mdx',
      '---\ntitle: "P"\ngithub:\n  url: "https://github.com/x"\n  label: "Code"\ndemo:\n  - "https://demo.example"\n---\n'
    )
    const index = createContentIndex(dir)

    const [a] = index.entries('blog', 'en')
    expect(a.frontMatter.date).toBe('2026-01-04')
    expect(a.frontMatter.website).toEqual([{ url: 'https://example.com' }])
    expect(a.frontMatter.github).toEqual([])

    const [p] = index.entries('portfolio', 'en')
    expect(p.frontMatter.github).toEqual([{ url: 'https://github.com/x', label: 'Code' }])
    expect(p.frontMatter.demo).toEqual([{ url: 'https://demo.example' }])
    expect(p.frontMatter.website).toEqual([])
  })

  it('sorts newest first, entries without a date last', () => {
    write('blog/music/old.mdx', '---\ntitle: "Old"\ndate: "2024-05-01"\n---\n')
    write('blog/music/loose.mdx', '---\ntitle: "Loose"\ndate: "2026-2-5"\n---\n')
    write('blog/films/new.mdx', '---\ntitle: "New"\ndate: "2026-02-15"\n---\n')
    write('blog/books/none.mdx', '---\ntitle: "None"\n---\n')
    expect(createContentIndex(dir).entries('blog', 'en').map(e => e.slug)).toEqual(['new', 'loose', 'old', 'none'])
  })
})

describe('entry', () => {
  it('finds one entry by category and slug, including a percent-encoded slug', () => {
    write('blog/video-games/résidence-evil.mdx', '---\ntitle: "RE"\n---\n')
    const index = createContentIndex(dir)
    expect(index.entry('blog', 'video-games', 'r%C3%A9sidence-evil', 'en')?.frontMatter.title).toBe('RE')
    expect(index.entry('blog', 'films', 'r%C3%A9sidence-evil', 'en')).toBeNull()
  })

  it('returns null for an unknown category or slug', () => {
    write('blog/music/a.mdx', '---\ntitle: "A"\n---\n')
    const index = createContentIndex(dir)
    expect(index.entry('blog', 'nope', 'a', 'en')).toBeNull()
    expect(index.entry('blog', 'music', 'b', 'en')).toBeNull()
    expect(index.entry('portfolio', 'music', 'a', 'en')).toBeNull()
  })
})

describe('Works and Chapters', () => {
  function work() {
    write('portfolio/novel/short.zh.mdx', '---\ntitle: "短篇"\ndate: "2025-01-01"\n---\n\n正文')
    write('portfolio/novel/day/index.zh.mdx', '---\ntitle: "意识消逝之日"\ndate: "2026-10-13"\n---\n')
    write('portfolio/novel/day/index.en.mdx', '---\ntitle: "The Day"\ndate: "2026-10-13"\n---\n')
    write('portfolio/novel/day/02.zh.mdx', '---\ntitle: "2"\n---\n\n第二章')
    write('portfolio/novel/day/01.zh.mdx', '---\ntitle: "1"\nlabel: "第一章"\n---\n\n第一章')
    write('portfolio/novel/day/01.en.mdx', '---\ntitle: "One"\n---\n\nChapter one')
  }

  it('reads a folder as one Work next to single-file Projects', () => {
    work()
    const slugs = createContentIndex(dir).entries('portfolio', 'zh', 'novel').map(e => e.slug)
    expect(slugs.sort()).toEqual(['day', 'short'])
  })

  it('lists chapters in file-name order, with labels defaulting to the slug', () => {
    work()
    const day = createContentIndex(dir).entry('portfolio', 'novel', 'day', 'zh')!
    expect(day.chapters.map(c => [c.slug, c.label, c.title])).toEqual([
      ['01', '第一章', '1'],
      ['02', '02', '2'],
    ])
    expect(createContentIndex(dir).entry('portfolio', 'novel', 'short', 'zh')!.chapters).toEqual([])
  })

  it('falls back per chapter when a chapter is not translated', () => {
    work()
    const day = createContentIndex(dir).entry('portfolio', 'novel', 'day', 'en')!
    expect(day.chapters.map(c => [c.slug, c.lang, c.nativeLanguages])).toEqual([
      ['01', 'en', ['en', 'zh']],
      ['02', 'zh', ['zh']],
    ])
  })

  it('returns one chapter with its text and its Work', () => {
    work()
    const index = createContentIndex(dir)
    const ch = index.chapter('novel', 'day', '01', 'en')!
    expect(ch).toMatchObject({ slug: '01', title: 'One', lang: 'en', work: { slug: 'day', lang: 'en' } })
    expect(ch.content.trim()).toBe('Chapter one')
    expect(index.chapter('novel', 'day', '09', 'en')).toBeNull()
    expect(index.chapter('novel', 'short', '01', 'en')).toBeNull()
  })

  it('names the folder when a Work has no index, a subfolder or an untitled chapter', () => {
    write('portfolio/novel/day/01.zh.mdx', '---\ntitle: "1"\n---\n')
    expect(() => createContentIndex(dir).entries('portfolio', 'zh')).toThrow('portfolio/novel/day/: a Work folder needs an index file')

    write('portfolio/novel/day/index.zh.mdx', '---\ntitle: "作品"\n---\n')
    write('portfolio/novel/day/extra/x.zh.mdx', '---\ntitle: "x"\n---\n')
    expect(() => createContentIndex(dir).entries('portfolio', 'zh')).toThrow('portfolio/novel/day/extra/')

    fs.rmSync(path.join(dir, 'portfolio/novel/day/extra'), { recursive: true })
    write('portfolio/novel/day/02.zh.mdx', '---\nlabel: "二"\n---\n')
    expect(() => createContentIndex(dir).entries('portfolio', 'zh')).toThrow('portfolio/novel/day/02.zh.mdx: a chapter needs a title')
  })
})

describe('Work folder rules', () => {
  it('skips a leftover folder with no markdown in it', () => {
    write('portfolio/novel/empty/notes.txt', 'nothing')
    expect(createContentIndex(dir).entries('portfolio', 'zh')).toEqual([])
  })

  it('refuses a chapter whose saved work or order disagrees with its path', () => {
    write('portfolio/novel/day/index.zh.mdx', '---\ntitle: "作品"\n---\n')
    write('portfolio/novel/day/01.zh.mdx', '---\nwork: "day"\norder: "01"\ntitle: "1"\n---\n')
    expect(() => createContentIndex(dir).entries('portfolio', 'zh')).not.toThrow()
    write('portfolio/novel/day/02.zh.mdx', '---\nwork: "other"\norder: "02"\ntitle: "2"\n---\n')
    expect(() => createContentIndex(dir).entries('portfolio', 'zh')).toThrow('portfolio/novel/day/02.zh.mdx: its work/order')
  })

  it('refuses a Work that also has versions', () => {
    write('portfolio/novel/day/index.zh.mdx', '---\ntitle: "作品"\nversions:\n  - name: "V"\n---\n')
    write('portfolio/novel/day/01.zh.mdx', '---\ntitle: "1"\n---\n')
    expect(() => createContentIndex(dir).entries('portfolio', 'zh')).toThrow('a Work has chapters, it cannot also have `versions`')
  })
})

describe('versions', () => {
  it('normalizes the versions list of a Project', () => {
    write(
      'portfolio/games/signal.en.mdx',
      '---\ntitle: "Signal"\nversions:\n  - name: "Over-Clock"\n    links: "https://github.com/x/a"\n    body: "## A"\n  - name: "Signal Android"\n---\n'
    )
    const [p] = createContentIndex(dir).entries('portfolio', 'en')
    expect(p.frontMatter.versions.map(v => [v.index, v.label, v.name])).toEqual([
      [1, 'V1', 'Over-Clock'],
      [2, 'V2', 'Signal Android'],
    ])
    expect(p.frontMatter.versions[0].links).toEqual([{ url: 'https://github.com/x/a' }])
  })

  it('gives a Project without versions an empty list', () => {
    write('portfolio/games/plain.en.mdx', '---\ntitle: "Plain"\n---\n\nBody')
    expect(createContentIndex(dir).entries('portfolio', 'en')[0].frontMatter.versions).toEqual([])
  })

  it('refuses a body next to versions', () => {
    write('portfolio/games/both.en.mdx', '---\ntitle: "Both"\nversions:\n  - name: "V"\n---\n\nStray text')
    expect(() => createContentIndex(dir).entries('portfolio', 'en')).toThrow('portfolio/games/both.en.mdx: a Project with `versions` must have an empty body')
  })
})
