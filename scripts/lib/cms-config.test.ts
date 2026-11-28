import { describe, it, expect } from 'vitest'
import { buildCmsConfig } from './cms-config'
import { getCategories } from '../../lib/taxonomy'

const config = buildCmsConfig({ repo: 'me/site', branch: 'main' }) as any

function fieldNames(collectionName: string): string[] {
  const collection = config.collections.find((c: any) => c.name === collectionName)
  return collection.fields.map((f: any) => f.name)
}

function fields(collectionName: string): any[] {
  return config.collections.find((c: any) => c.name === collectionName).fields
}

describe('buildCmsConfig', () => {
  it('uses the github backend with token login', () => {
    expect(config.backend).toEqual({ name: 'github', repo: 'me/site', branch: 'main', auth_methods: ['token'] })
  })

  it('declares a top-level media folder fallback for the global asset library', () => {
    expect(config.media_folder).toBe('/images')
    expect(config.public_folder).toBe('/images')
  })

  it('keeps generated slugs ASCII-only', () => {
    expect(config.slug).toEqual({ encoding: 'ascii', clean_accents: true })
  })

  it('declares bilingual multiple_files i18n matching the existing .en/.zh naming', () => {
    expect(config.i18n).toEqual({
      structure: 'multiple_files',
      locales: ['en', 'zh'],
      default_locale: 'zh',
      initial_locales: ['zh'],
    })
  })

  it('asks for the slug on every collection, since Chinese titles cannot become ASCII slugs', () => {
    // Chapters are named by their order (01, 02…), not by a title.
    for (const c of config.collections.filter((c: any) => c.folder && !c.name.endsWith('-chapters'))) {
      expect(c.slug).toBe('{{fields._slug}}')
    }
  })

  it('creates one collection per category, plus Works and Chapters for novel, all names unique', () => {
    const expected = getCategories('blog').length + getCategories('portfolio').length + 2
    const folders = config.collections.filter((c: any) => c.folder)
    expect(folders).toHaveLength(expected)
    expect(folders).toHaveLength(15)
    const names = folders.map((c: any) => c.name)
    expect(new Set(names).size).toBe(expected)
  })

  describe('Works and Chapters', () => {
    const byName = (name: string) => config.collections.find((c: any) => c.name === name)

    it('edits a Work as the index file of its folder, with an optional prologue', () => {
      const works = byName('portfolio-novel-works')
      expect(works).toMatchObject({ folder: 'portfolio/novel', path: '{{slug}}/index', extension: 'mdx', i18n: true })
      expect(works.fields.find((f: any) => f.name === 'body')).toMatchObject({ required: false })
    })

    it('writes a chapter into its Work folder, named by its order, grouped by Work', () => {
      const chapters = byName('portfolio-novel-chapters')
      expect(chapters).toMatchObject({
        folder: 'portfolio/novel',
        path: '{{work}}/{{order}}',
        slug: '{{order}}',
        filter: { field: 'work', pattern: '.' },
      })
      expect(chapters.view_groups.groups[0]).toMatchObject({ field: 'work' })
      expect(chapters.fields.map((f: any) => f.name)).toEqual(['work', 'order', 'label', 'title', 'body'])
      expect(chapters.fields[0]).toMatchObject({ widget: 'relation', collection: 'portfolio-novel-works', i18n: 'duplicate' })
    })

    it('has no Works collection for other categories', () => {
      expect(byName('portfolio-games-works')).toBeUndefined()
    })
  })

  describe('versions', () => {
    it('offers a versions list on categories with code, before an optional body', () => {
      const list = fields('portfolio-games')
      const versions = list.find((f: any) => f.name === 'versions')
      expect(versions).toMatchObject({ widget: 'list', i18n: true, required: false })
      expect(versions.fields.map((f: any) => [f.name, f.i18n])).toEqual([
        ['name', true],
        ['label', 'duplicate'],
        ['summary', true],
        ['images', 'duplicate'],
        ['links', 'duplicate'],
        ['body', true],
      ])
      expect(list[list.length - 1]).toMatchObject({ name: 'body', required: false })
      expect(fieldNames('portfolio-systems')).toContain('versions')
    })

    it('has no versions on pictures and writing', () => {
      for (const c of ['portfolio-photography', 'portfolio-illustration', 'portfolio-novel']) {
        expect(fieldNames(c)).not.toContain('versions')
      }
    })
  })

  it('points a blog collection at the folder and image paths the site reads', () => {
    const c = config.collections.find((x: any) => x.name === 'blog-music')
    expect(c).toMatchObject({
      folder: 'blog/music',
      extension: 'mdx',
      format: 'frontmatter',
      create: true,
      i18n: true,
      media_folder: '/images/blog/music',
      public_folder: '/images/blog/music',
    })
  })

  it('points a portfolio collection at the folder and image paths the site reads', () => {
    const c = config.collections.find((x: any) => x.name === 'portfolio-photography')
    expect(c).toMatchObject({
      folder: 'portfolio/photography',
      extension: 'mdx',
      format: 'frontmatter',
      create: true,
      i18n: true,
      media_folder: '/images/portfolio/photography',
      public_folder: '/images/portfolio/photography',
    })
  })

  it('only offers a rating field on blog review-group categories', () => {
    expect(fieldNames('blog-films')).toContain('rating')
    expect(fieldNames('blog-moments')).not.toContain('rating')
  })

  it('omits github/demo on portfolio Art-group categories, keeps them on Computing', () => {
    expect(fieldNames('portfolio-illustration')).not.toContain('github')
    expect(fieldNames('portfolio-illustration')).not.toContain('demo')
    expect(fieldNames('portfolio-photography')).not.toContain('github')
    expect(fieldNames('portfolio-games')).toContain('github')
    expect(fieldNames('portfolio-games')).toContain('demo')
  })

  it('has website as a list field on every portfolio collection', () => {
    expect(fieldNames('portfolio-illustration')).toContain('website')
    expect(fieldNames('portfolio-games')).toContain('website')
  })

  it('has no tags field on blog collections (Blog has no tags in its data model)', () => {
    expect(fieldNames('blog-films')).not.toContain('tags')
    expect(fieldNames('blog-moments')).not.toContain('tags')
  })

  it('keeps tags as a per-language list field on portfolio collections', () => {
    const tags = fields('portfolio-games').find((f: any) => f.name === 'tags')
    expect(tags).toMatchObject({ widget: 'list', i18n: true })
  })

  it('marks shared fields as i18n duplicate and per-language fields as i18n true', () => {
    const byName = (name: string) => fields('blog-films').find((f: any) => f.name === name)
    expect(byName('title')).toMatchObject({ i18n: true })
    expect(byName('description')).toMatchObject({ i18n: true })
    expect(byName('body')).toMatchObject({ i18n: true })
    expect(byName('date')).toMatchObject({ i18n: 'duplicate' })
    expect(byName('images')).toMatchObject({ i18n: 'duplicate' })
    expect(byName('rating')).toMatchObject({ i18n: 'duplicate' })

    const portfolioByName = (name: string) => fields('portfolio-games').find((f: any) => f.name === name)
    expect(portfolioByName('github')).toMatchObject({ i18n: 'duplicate' })
    expect(portfolioByName('demo')).toMatchObject({ i18n: 'duplicate' })
    expect(portfolioByName('website')).toMatchObject({ i18n: 'duplicate' })
  })

  it('uses the datetime widget with type date for the date field', () => {
    const date = fields('blog-films').find((f: any) => f.name === 'date')
    expect(date).toMatchObject({ widget: 'datetime', type: 'date' })
  })

  it('has the body field last, using the richtext widget', () => {
    const blogFields = fields('blog-films')
    expect(blogFields[blogFields.length - 1]).toMatchObject({ name: 'body', widget: 'richtext' })
    const portfolioFieldsList = fields('portfolio-games')
    expect(portfolioFieldsList[portfolioFieldsList.length - 1]).toMatchObject({ name: 'body', widget: 'richtext' })
  })

  it('compresses uploaded images to webp, max 2048px', () => {
    expect(config.media_libraries.all.transformations.raster_image).toMatchObject({
      format: 'webp',
      quality: 82,
      width: 2048,
      height: 2048,
    })
  })

  describe('rating scale', () => {
    const collection = config.collections.find((c: any) => c.name === 'ratings')
    const file = collection?.files?.[0]
    const byName = (list: any[], name: string) => list.find((f: any) => f.name === name)

    it('edits content/blog/ratings.{en,zh}.yml as one file per language', () => {
      expect(collection.format).toBe('yaml')
      expect(collection.files).toHaveLength(1)
      expect(file.file).toBe('blog/ratings.{{locale}}.yml')
      expect(file.i18n).toBeTruthy()
    })

    it('requires exactly ten tiers and has no subtitle field', () => {
      expect(byName(file.fields, 'subtitle')).toBeUndefined()
      const tiers = byName(file.fields, 'tiers')
      expect(tiers).toMatchObject({ widget: 'list', min: 10, max: 10, i18n: true })
      expect(byName(tiers.fields, 'score')).toMatchObject({ widget: 'number', value_type: 'int', min: 1, max: 10 })
      expect(byName(tiers.fields, 'name').widget).toBe('string')
      expect(byName(tiers.fields, 'definition').widget).toBe('text')
    })

    it('offers optional overrides for every review category', () => {
      const categories = byName(file.fields, 'categories')
      expect(categories).toMatchObject({ widget: 'list', required: false, i18n: true })
      const category = byName(categories.fields, 'category')
      expect(category.widget).toBe('select')
      expect(category.options).toEqual(['films', 'shows', 'music', 'video-games', 'books'])
      expect(byName(categories.fields, 'subtitle')).toBeUndefined()
      const tiers = byName(categories.fields, 'tiers')
      expect(tiers.required).toBe(false)
      expect(byName(tiers.fields, 'score').widget).toBe('number')
      expect(byName(tiers.fields, 'name').required).toBe(false)
      expect(byName(tiers.fields, 'definition').required).toBe(false)
    })
  })
})
