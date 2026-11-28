// Turns one long portfolio file into a Work folder (docs/adr/0002): the text before the first
// split heading becomes the index file's body (the prologue), and each split heading starts a
// chapter file. Deletes the original. Run once per language file; review the result in git.
//
//   npx tsx scripts/split-chapters.ts <file.<lang>.mdx> [--level 1] [--match RE] [--label-is-title]
//
// --level N         split at headings of this level (default 1: "# ")
// --match RE        only at those whose text matches RE (e.g. "^第.幕"); others stay as text
// --label-is-title  use the whole heading as the tab text too (e.g. 2008年), instead of
//                   splitting "第一幕 粉先生的口供" into label "第一幕" and title "粉先生的口供"
import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'
import { parseContentFilename } from '../lib/content-lang'
import { normalizeFrontMatter } from '../lib/frontmatter'

interface Options {
  level: number
  match?: RegExp
  labelIsTitle: boolean
}

export interface SplitChapter {
  order: string
  title: string
  label?: string
  body: string
}

// Headings inside ``` fences are code, not structure.
function headingLevel(line: string, inFence: boolean): number {
  if (inFence) return 0
  const match = /^(#{1,6})\s+\S/.exec(line)
  return match ? match[1].length : 0
}

export function splitBody(body: string, { level, match, labelIsTitle }: Options): { prologue: string; chapters: SplitChapter[] } {
  const lines = body.replace(/\r\n/g, '\n').split('\n')
  const prologue: string[] = []
  const chapters: { heading: string; lines: string[] }[] = []
  let inFence = false

  for (const line of lines) {
    if (/^\s*```/.test(line)) inFence = !inFence
    const depth = headingLevel(line, inFence)
    const text = line.replace(/^#+\s+/, '').trim()
    if (depth === level && (!match || match.test(text))) {
      chapters.push({ heading: text, lines: [] })
      continue
    }
    // Inside a chapter, deeper headings move up so the chapter's own sections start at ##.
    const shifted = depth > level && level > 1 ? line.slice(level - 1) : line
    if (chapters.length === 0) prologue.push(line)
    else chapters[chapters.length - 1].lines.push(shifted)
  }

  // A parent heading right before the first chapter ("# 剧情") has no text of its own.
  const isEmptyOrParent = (line: string) => {
    const depth = headingLevel(line, false)
    return line.trim() === '' || (depth > 0 && depth < level)
  }
  while (prologue.length > 0 && isEmptyOrParent(prologue[prologue.length - 1])) prologue.pop()

  const width = Math.max(2, String(chapters.length).length)
  return {
    prologue: prologue.join('\n').trim(),
    chapters: chapters.map((c, i) => {
      const order = String(i + 1).padStart(width, '0')
      const space = c.heading.indexOf(' ')
      const [label, title] =
        labelIsTitle ? [c.heading, c.heading] : space > 0 ? [c.heading.slice(0, space), c.heading.slice(space + 1).trim()] : [undefined, c.heading]
      return { order, title, ...(label ? { label } : {}), body: c.lines.join('\n').trim() }
    }),
  }
}

// gray-matter reads unquoted dates as Dates; write them back as the YYYY-MM-DD they were.
function frontmatter(data: Record<string, unknown>, body: string): string {
  return matter.stringify(body ? `\n${body}\n` : '', normalizeFrontMatter(data))
}

function main() {
  const args = process.argv.slice(2)
  const file = args.find((a, i) => !a.startsWith('--') && !['--level', '--match'].includes(args[i - 1]))
  if (!file) throw new Error('usage: split-chapters <file.<lang>.mdx> [--level N] [--match RE] [--label-is-title]')
  const levelAt = args.indexOf('--level')
  const matchAt = args.indexOf('--match')
  const options: Options = {
    level: levelAt >= 0 ? Number(args[levelAt + 1]) : 1,
    ...(matchAt >= 0 ? { match: new RegExp(args[matchAt + 1]) } : {}),
    labelIsTitle: args.includes('--label-is-title'),
  }

  const parsed = parseContentFilename(path.basename(file))
  if (!parsed?.lang) throw new Error(`${file}: the file name needs a language, e.g. ${path.basename(file)}.zh.mdx`)
  const { data, content } = matter(fs.readFileSync(file, 'utf8'))
  const { prologue, chapters } = splitBody(content, options)
  if (chapters.length < 2) throw new Error(`${file}: found ${chapters.length} level-${options.level} headings, nothing to split`)

  const work = parsed.slug
  const dir = path.join(path.dirname(file), work)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, `index.${parsed.lang}.mdx`), frontmatter(data, prologue))
  for (const c of chapters) {
    // `work` and `order` are what the CMS builds the chapter's path from; the site ignores them.
    const front = { work, order: c.order, ...(c.label ? { label: c.label } : {}), title: c.title }
    fs.writeFileSync(path.join(dir, `${c.order}.${parsed.lang}.mdx`), frontmatter(front, c.body))
  }
  fs.rmSync(file)
  console.log(`[split] ${file} -> ${dir}/ (${prologue ? 'prologue + ' : ''}${chapters.length} chapters)`)
}

if (require.main === module) {
  try {
    main()
  } catch (error) {
    console.error((error as Error).message)
    process.exit(1)
  }
}
