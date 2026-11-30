import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Header from '@/components/layout/Header'
import Footer from '@/components/layout/Footer'
import ResizeGuard from '@/components/shared/ResizeGuard'
import { LocaleProvider } from '@/components/shared/LocaleProvider'
import { MotionProvider } from '@/components/motion/MotionProvider'
import { LOCALES, isLocale } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'
import { localePath } from '@/lib/i18n/paths'
import { absoluteUrl, siteOrigin } from '@/lib/site'
import { siteOgPath } from '@/lib/share-paths'
import '../globals.css'

// Only the languages listed here exist; anything else is a 404 (the static export only has
// these, and the layout calls notFound() for the rest). Not `dynamicParams = false`: with
// `output: 'export'` the Next 14 dev server then fails every page under [lang] with a
// misleading "missing generateStaticParams()" error.
export function generateStaticParams() {
  return LOCALES.map(lang => ({ lang }))
}

export function generateMetadata({ params }: { params: { lang: string } }): Metadata {
  if (!isLocale(params.lang)) return {}
  const t = getDictionary(params.lang)

  return {
    metadataBase: new URL(siteOrigin()),
    title: { default: t.meta.title, template: `%s | ${t.meta.siteName}` },
    description: t.meta.description,
    openGraph: {
      type: 'website',
      siteName: t.meta.siteName,
      title: t.meta.title,
      description: t.meta.description,
      url: absoluteUrl(localePath(params.lang, '/')),
      locale: t.meta.ogLocale,
      images: [{ url: absoluteUrl(siteOgPath(params.lang)), width: 1200, height: 630 }],
    },
    twitter: { card: 'summary_large_image', images: [absoluteUrl(siteOgPath(params.lang))] },
  }
}

export default function RootLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: { lang: string }
}) {
  if (!isLocale(params.lang)) notFound()

  return (
    <html lang={params.lang} suppressHydrationWarning>
      <head>
        {/* Sets the dark class before the first paint, so a dark-mode visitor never sees a light flash. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}",
          }}
        />
      </head>
      <body className="antialiased">
        <LocaleProvider locale={params.lang} dictionary={getDictionary(params.lang)}>
          <MotionProvider>
            <ResizeGuard />
            <Header />
            <main className="pt-16 md:pt-20">
              {children}
            </main>
            <Footer locale={params.lang} />
          </MotionProvider>
        </LocaleProvider>
      </body>
    </html>
  )
}
