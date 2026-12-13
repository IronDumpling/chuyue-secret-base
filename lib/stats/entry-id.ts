import type { PageTarget } from '@/lib/share-paths'

/**
 * The id reader data is stored under: section/category/slug. No language, so both languages share
 * one count; no chapter, so a Work's chapters share the Work's count.
 */
export function statsEntryId(t: PageTarget): string {
  return `${t.kind}/${t.category}/${t.slug}`
}
