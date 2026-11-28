export interface Link {
  url: string
  label?: string
}

// The CMS may write `date: 2026-01-04` unquoted, which gray-matter parses into a JS Date.
// Every other loader/type expects `date: string`, so normalize at the load boundary.
export function normalizeFrontMatter(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(data)) {
    out[key] = value instanceof Date ? value.toISOString().slice(0, 10) : value
  }
  return out
}

// Portfolio's github/demo/website fields are written three different ways across content:
// a plain URL string, a single {url,label} object, or a list of either. Collapse them all to
// one shape so the CMS form (and the rendering code) only ever deals with a list.
export function normalizeLinks(value: unknown): Link[] {
  if (value === undefined || value === null || value === '') return []
  if (typeof value === 'string') return [{ url: value }]
  if (Array.isArray(value)) {
    return value.map(item => (typeof item === 'string' ? { url: item } : (item as Link)))
  }
  return [value as Link]
}

// One stage of a Project's evolution, from the `versions` list in its frontmatter. Versions
// are not Entries: they have no file and no URL of their own, only `#v{index}` on the page.
export interface Version {
  index: number // 1-based position in the list; the page addresses it as #v{index}
  name: string
  label: string // tab text; defaults to V{index}
  summary?: string
  images: string[]
  links: Link[]
  body: string // Markdown source
}

// `versions` as the CMS writes it: a list of objects. Anything else is a content mistake the
// build should name rather than silently drop.
export function normalizeVersions(value: unknown, file: string): Version[] {
  if (value === undefined || value === null || value === '') return []
  if (!Array.isArray(value)) throw new Error(`${file}: \`versions\` must be a list`)
  return value.map((raw, i) => {
    const index = i + 1
    if (!raw || typeof raw !== 'object') throw new Error(`${file}: version ${index} is not an object`)
    const v = raw as Record<string, unknown>
    const name = typeof v.name === 'string' ? v.name.trim() : ''
    if (!name) throw new Error(`${file}: version ${index} has no name`)
    const label = typeof v.label === 'string' && v.label.trim() ? v.label.trim() : `V${index}`
    const summary = typeof v.summary === 'string' && v.summary.trim() ? v.summary.trim() : undefined
    const images = Array.isArray(v.images) ? v.images.filter((x): x is string => typeof x === 'string') : []
    const body = typeof v.body === 'string' ? v.body : ''
    return { index, name, label, ...(summary ? { summary } : {}), images, links: normalizeLinks(v.links), body }
  })
}
