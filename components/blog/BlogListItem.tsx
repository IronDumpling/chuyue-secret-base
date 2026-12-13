'use client'

import Link from 'next/link'
import { m } from 'motion/react'
import type { BlogPost } from '@/lib/entry-types'
import type { RatingScale } from '@/lib/ratings'
import { getCategoryDisplayName, getCategoryPath, getExcerpt, hasRating } from '@/lib/blog-utils'
import { formatDay } from '@/lib/date'
import RatingBadge from '@/components/blog/rating/RatingBadge'
import { hasScore } from '@/lib/rating-meter'
import RotatingImage from '@/components/shared/RotatingImage'
import { useLocale, useLocalePath } from '@/components/shared/LocaleProvider'
import { SPRINGS } from '@/lib/motion/springs'
import ListStats from '@/components/shared/stats/ListStats'
import { statsEntryId } from '@/lib/stats/entry-id'

interface BlogListItemProps {
  post: BlogPost
  scale?: RatingScale // the post category's rating scale, for reviews
  // Seconds before the row comes in, so a new list arrives one row after another.
  delay?: number
}

// One post in the blog list: category, title, a two-line summary and a line of facts on the
// left, a small cover on the right. The whole row is the link (the title's ::after covers it);
// the rating is a button raised above that overlay, so it opens the rating scale instead of the
// post, and is not a nested link. The divider
// sits on the outer element so it stays straight while the row inside has rounded corners.
export default function BlogListItem({ post, scale, delay = 0 }: BlogListItemProps) {
  const locale = useLocale()
  const lp = useLocalePath()
  const { frontMatter } = post
  const url = lp(`/blog/${frontMatter.category}/${post.slug}`)
  const summary = getExcerpt(frontMatter.description, post.content)
  const cover = frontMatter.images?.slice(0, 1)
  const score = hasRating(frontMatter.group) ? frontMatter.rating : undefined

  return (
    <m.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...SPRINGS.snappy, delay }}
      className="border-t border-gray-200 first:border-t-0 dark:border-gray-800"
    >
      <article className="group relative -mx-3 flex gap-4 rounded-lg px-3 py-5 transition-colors duration-200 hover:bg-gray-50 dark:hover:bg-gray-800/50 sm:gap-6">
        <div className="min-w-0 flex-1">
          <p className="mb-1 text-sm font-medium text-primary-600 dark:text-primary-400">
            {getCategoryPath(frontMatter.category, locale).join(' · ')}
          </p>
          <h3
            lang={post.lang}
            className="text-xl font-semibold leading-snug transition-colors duration-200 group-hover:text-primary-600 dark:group-hover:text-primary-400 md:text-2xl line-clamp-2"
          >
            <Link href={url} className="after:absolute after:inset-0">
              {frontMatter.title}
            </Link>
          </h3>
          {summary && (
            <p lang={post.lang} className="mt-2 text-base text-gray-600 dark:text-gray-400 line-clamp-2">
              {summary}
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-500 dark:text-gray-400">
            <time dateTime={frontMatter.date}>{formatDay(frontMatter.date, locale)}</time>
            <ListStats entry={statsEntryId(post.target)} />
            {hasScore(score) && scale && (
              <RatingBadge
                score={score}
                scale={scale}
                categoryName={getCategoryDisplayName(frontMatter.category, locale)}
                size="sm"
              />
            )}
            {post.isFallback && (
              // The text is in the other language than the page.
              <span className="rounded border border-gray-300 px-1 py-px text-[10px] leading-none dark:border-gray-600">
                {post.lang === 'zh' ? '中' : 'EN'}
              </span>
            )}
          </div>
        </div>

        <div className="relative aspect-[4/3] w-28 shrink-0 self-start overflow-hidden rounded-lg bg-gray-100 dark:bg-gray-800 sm:w-40 lg:w-48">
          <RotatingImage
            images={cover}
            alt=""
            defaultSrc="/images/placeholder/blog-default.jpg"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        </div>
      </article>
    </m.div>
  )
}
