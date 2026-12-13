import { INTL_LOCALE, type Locale } from '@/lib/i18n/config'

/** 1,234 below ten thousand; 1.2万 / 12.3K above. */
export function formatCount(n: number, locale: Locale): string {
  const opts: Intl.NumberFormatOptions =
    n < 10_000 ? {} : { notation: 'compact', maximumFractionDigits: 1 }
  return new Intl.NumberFormat(INTL_LOCALE[locale], opts).format(n)
}
