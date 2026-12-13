'use client'

import { useRef, useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { SPRINGS } from '@/lib/motion/springs'
import { useT } from '@/components/shared/LocaleProvider'
import AnchoredLayer from '@/components/shared/AnchoredLayer'
import { format } from '@/lib/i18n/format'
import { layoutReactions, type DefaultReaction } from '@/lib/stats/reactions'
import { useEntryStats } from './EntryStatsProvider'
import EmojiPicker from './EmojiPicker'

const NAME_KEY: Record<DefaultReaction, 'like' | 'look' | 'love'> = { '👍': 'like', '👀': 'look', '❤️': 'love' }

const CHIP =
  'inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm tabular-nums transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 disabled:cursor-default'
const ON = 'bg-primary-50 font-medium text-primary-600 dark:bg-primary-900/20 dark:text-primary-400'
const OFF =
  'bg-gray-100 text-gray-600 enabled:hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-400 dark:enabled:hover:bg-gray-700'

// The reaction bar at the end of a Post or Project: the three defaults always, then other emoji
// readers chose, then "+" for the picker. Outside the read-aloud content, so it is never read out.
export default function ReactionBar() {
  const stats = useEntryStats()
  const t = useT()
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const add = useRef<HTMLButtonElement>(null)
  if (!stats) return null

  const { shown, hidden } = layoutReactions(stats.counts, stats.mine)
  const list = expanded ? [...shown, ...hidden] : shown
  const nameOf = (emoji: string) => {
    const key = NAME_KEY[emoji as DefaultReaction]
    return key ? t.stats.names[key] : undefined
  }

  return (
    <div
      id="reactions"
      role="group"
      aria-label={t.stats.barLabel}
      className="mt-12 scroll-mt-24 flex flex-wrap items-center gap-2 border-t border-gray-200 pt-6 dark:border-gray-800"
    >
      <AnimatePresence initial={false} mode="popLayout">
        {list.map(r => (
          <m.button
            key={r.emoji}
            layout
            type="button"
            disabled={!stats.canReact}
            aria-pressed={r.mine}
            aria-label={`${nameOf(r.emoji) ?? r.emoji} ${r.n}`}
            title={nameOf(r.emoji)}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            whileTap={stats.canReact ? { scale: 0.95 } : undefined}
            transition={SPRINGS.snappy}
            onClick={() => stats.toggle(r.emoji)}
            className={`${CHIP} ${r.mine ? ON : OFF}`}
          >
            <span aria-hidden className="text-base leading-none">{r.emoji}</span>
            {r.n > 0 && <span aria-hidden>{r.n}</span>}
          </m.button>
        ))}
      </AnimatePresence>
      {!expanded && hidden.length > 0 && (
        <button type="button" onClick={() => setExpanded(true)} className={`${CHIP} ${OFF}`}>
          {format(t.stats.more, { n: hidden.length })}
        </button>
      )}
      {stats.canReact && (
        <>
          <button
            ref={add}
            type="button"
            aria-label={t.stats.add}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => setOpen(o => !o)}
            className={`${CHIP} w-9 justify-center !px-0 ${OFF}`}
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
              <path strokeLinecap="round" d="M12 5v14M5 12h14" />
            </svg>
          </button>
          <AnchoredLayer
            open={open}
            onClose={() => setOpen(false)}
            anchorRef={add}
            width={340}
            closeLabel={t.stats.close}
            label={t.stats.add}
          >
            <EmojiPicker
              onPick={emoji => {
                setOpen(false)
                stats.pick(emoji)
              }}
            />
          </AnchoredLayer>
        </>
      )}
      {stats.notice === 'limit' && (
        <p role="status" className="w-full text-sm text-gray-500 dark:text-gray-400">
          {t.stats.limit}
        </p>
      )}
    </div>
  )
}
