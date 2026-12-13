import fs from 'fs'
import path from 'path'

// The emoji picker's data, served from our own site instead of a CDN: Chinese names from CLDR,
// English from emojibase. public/emoji/ is generated, not committed.
const SOURCES: Record<string, string> = {
  zh: 'zh/cldr-native/data.json',
  en: 'en/emojibase/data.json',
}

const from = path.join(process.cwd(), 'node_modules', 'emoji-picker-element-data')
const to = path.join(process.cwd(), 'public', 'emoji')
fs.mkdirSync(to, { recursive: true })
for (const [locale, source] of Object.entries(SOURCES)) {
  fs.copyFileSync(path.join(from, source), path.join(to, `${locale}.json`))
}
console.log(`[emoji] copied picker data: ${Object.keys(SOURCES).join(', ')}`)
