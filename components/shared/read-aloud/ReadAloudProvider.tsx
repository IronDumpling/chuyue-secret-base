'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Locale } from '@/lib/i18n/config'
import { buildQueue, nextBlockStart, pickVoice, prevBlockStart, type QueuedSentence } from '@/lib/read-aloud'
import { glideTo } from '@/lib/smooth-scroll'
import { extractBlocks, type ReadBlock } from './extract'
import ReadAloudPlayer from './ReadAloudPlayer'
import { ReadAloudContext, type ReadAloudValue, type ReadStatus, type ScrollMode } from './context'

const RATES = [1, 1.25, 1.5, 2]
// After the reader scrolls by hand, leave the page alone for this long.
const MANUAL_SCROLL_HOLD_MS = 4000
const VOICE_WAIT_MS = 2000
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '])
// Coming back to the page, a block further than this many screens away is jumped to, not glided to.
const RETURN_GLIDE_SCREENS = 1.5

// Where the window has to be for this block to sit at its scroll margin.
const blockTop = (el: HTMLElement) =>
  el.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0)

interface ReadAloudProviderProps {
  // The language the text is written in (not the page's UI language).
  lang: Locale
  title: string
  hasToc: boolean
  children: ReactNode
}

export default function ReadAloudProvider({ lang, title, hasToc, children }: ReadAloudProviderProps) {
  const [supported, setSupported] = useState<boolean | null>(null)
  const [active, setActive] = useState(false)
  const [status, setStatus] = useState<ReadStatus>('idle')
  const [index, setIndex] = useState(0)
  const [total, setTotal] = useState(0)
  const [rate, setRate] = useState(1)
  const [tocOpen, setTocOpen] = useState(false)

  const voice = useRef<SpeechSynthesisVoice | null>(null)
  const blocks = useRef<ReadBlock[]>([])
  const queue = useRef<QueuedSentence[]>([])
  // Callbacks read these, not the state, so a sentence ending never sees stale values.
  const indexRef = useRef(0)
  const statusRef = useRef<ReadStatus>('idle')
  const rateRef = useRef(1)
  // Bumped on every cancel; an utterance whose token is old ignores its own end event.
  const token = useRef(0)
  // Kept so Chrome does not garbage-collect the utterance before it ends.
  const utterance = useRef<SpeechSynthesisUtterance | null>(null)
  const scrollMode = useRef<ScrollMode>('follow')
  const holdUntil = useRef(0)
  const lastBlock = useRef(-1)
  const highlighted = useRef<HTMLElement | null>(null)
  const stopGlide = useRef<() => void>(() => {})
  const gliding = useRef(false)
  // The page owes the reader a move to the current block once it is visible again.
  const owedScroll = useRef(false)

  const updateStatus = (next: ReadStatus) => {
    statusRef.current = next
    setStatus(next)
  }
  const moveTo = (i: number, mode: ScrollMode) => {
    scrollMode.current = mode
    indexRef.current = i
    setIndex(i)
  }

  // Voices load asynchronously in most browsers; give up after a short wait.
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSupported(false)
      return
    }
    const synth = window.speechSynthesis
    let settled = false
    const choose = (final: boolean) => {
      if (settled) return
      const picked = pickVoice(synth.getVoices(), lang)
      if (picked || final) {
        settled = true
        voice.current = picked
        setSupported(picked !== null)
      }
    }
    const onVoicesChanged = () => choose(false)
    choose(false)
    synth.addEventListener('voiceschanged', onVoicesChanged)
    const timer = window.setTimeout(() => choose(true), VOICE_WAIT_MS)
    return () => {
      settled = true
      window.clearTimeout(timer)
      synth.removeEventListener('voiceschanged', onVoicesChanged)
      token.current++
      synth.cancel()
    }
  }, [lang])

  const stopSpeech = () => {
    token.current++
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
  }

  const speakFrom = useCallback((i: number, mode: ScrollMode = 'follow') => {
    stopSpeech()
    const synth = window.speechSynthesis
    if (i >= queue.current.length) {
      updateStatus('ended')
      return
    }
    const mine = token.current
    const sentence = new SpeechSynthesisUtterance(queue.current[i].text)
    if (voice.current) {
      sentence.voice = voice.current
      sentence.lang = voice.current.lang
    } else {
      sentence.lang = lang === 'zh' ? 'zh-CN' : 'en-US'
    }
    sentence.rate = rateRef.current
    sentence.onend = () => {
      if (token.current === mine) speakFrom(i + 1)
    }
    sentence.onerror = event => {
      if (token.current !== mine || event.error === 'interrupted' || event.error === 'canceled') return
      updateStatus('paused')
    }
    utterance.current = sentence
    moveTo(i, mode)
    updateStatus('playing')
    synth.speak(sentence)
  }, [lang])

  // The first sentence of the block with this id, or -1.
  const sentenceAt = (id: string) => {
    const block = blocks.current.findIndex(b => b.el.id === id)
    return block === -1 ? -1 : queue.current.findIndex(s => s.block === block)
  }

  const start = useCallback((fromId?: string) => {
    if (supported === false) return
    blocks.current = extractBlocks()
    queue.current = buildQueue(blocks.current.map(b => b.text), lang)
    setTotal(queue.current.length)
    if (queue.current.length === 0) return
    lastBlock.current = -1
    setActive(true)
    const at = fromId ? sentenceAt(fromId) : -1
    const from =
      at !== -1 ? at : statusRef.current === 'ended' || indexRef.current >= queue.current.length ? 0 : indexRef.current
    speakFrom(from)
  }, [supported, lang, speakFrom])

  const play = useCallback(() => {
    if (!active) return start()
    speakFrom(statusRef.current === 'ended' ? 0 : indexRef.current)
  }, [active, start, speakFrom])

  const pause = useCallback(() => {
    stopSpeech()
    if (statusRef.current === 'playing') updateStatus('paused')
  }, [])

  const toggle = useCallback(() => {
    if (statusRef.current === 'playing') pause()
    else play()
  }, [pause, play])

  const seek = useCallback(
    (i: number, { autoplay, scroll = 'follow' }: { autoplay?: boolean; scroll?: ScrollMode } = {}) => {
      if (queue.current.length === 0) return
      const target = Math.max(0, Math.min(queue.current.length - 1, i))
      const keepPlaying = autoplay ?? statusRef.current === 'playing'
      if (keepPlaying) return speakFrom(target, scroll)
      stopSpeech()
      moveTo(target, scroll)
      updateStatus('paused')
    },
    [speakFrom]
  )

  const seekToId = useCallback(
    (id: string) => {
      if (!active) return
      // The contents scroll the page there themselves.
      stopGlide.current()
      const i = sentenceAt(id)
      if (i !== -1) seek(i, { scroll: 'none' })
    },
    [active, seek]
  )

  const prevSentence = useCallback(() => seek(indexRef.current - 1), [seek])
  const nextSentence = useCallback(() => {
    if (indexRef.current >= queue.current.length - 1) return
    seek(indexRef.current + 1)
  }, [seek])
  const prevParagraph = useCallback(() => seek(prevBlockStart(queue.current, indexRef.current)), [seek])
  const nextParagraph = useCallback(() => {
    const next = nextBlockStart(queue.current, indexRef.current)
    if (next !== -1) seek(next)
  }, [seek])
  const restart = useCallback(() => {
    lastBlock.current = -1
    seek(0, { autoplay: true })
  }, [seek])

  const cycleRate = useCallback(() => {
    const next = RATES[(RATES.indexOf(rateRef.current) + 1) % RATES.length]
    rateRef.current = next
    setRate(next)
    // The new speed applies from the next utterance; restart the current one with it.
    if (statusRef.current === 'playing') speakFrom(indexRef.current, 'none')
  }, [speakFrom])

  const close = useCallback(() => {
    stopSpeech()
    stopGlide.current()
    setActive(false)
    updateStatus('idle')
    moveTo(0, 'none')
  }, [])

  // Also stops a glide under way, so it does not fight the reader or a table-of-contents jump.
  const holdScroll = useCallback((ms: number) => {
    holdUntil.current = Math.max(holdUntil.current, performance.now() + ms)
    stopGlide.current()
  }, [])

  const glideToBlock = (el: HTMLElement) => {
    stopGlide.current()
    gliding.current = true
    const stop = glideTo(blockTop(el), () => {
      gliding.current = false
    })
    stopGlide.current = () => {
      stop()
      gliding.current = false
    }
  }

  // While the page is hidden nothing scrolls: animation frames do not run then, so a glide would
  // only snap to its end on return. Coming back settles the player and the page once.
  useEffect(() => {
    if (!active) return
    const onVisibility = () => {
      if (document.hidden) {
        if (gliding.current) {
          stopGlide.current()
          owedScroll.current = true
        }
        return
      }
      const synth = window.speechSynthesis
      // Mobile browsers stop the speech of a page in the background, often without an error worth
      // reporting; show it as paused rather than playing in silence. Play picks up at this sentence.
      if (statusRef.current === 'playing' && (synth.paused || (!synth.speaking && !synth.pending))) {
        stopSpeech()
        updateStatus('paused')
      }
      if (!owedScroll.current) return
      owedScroll.current = false
      const el = highlighted.current
      if (!el || performance.now() < holdUntil.current) return
      const top = blockTop(el)
      if (Math.abs(top - window.scrollY) <= window.innerHeight * RETURN_GLIDE_SCREENS) return glideToBlock(el)
      // Far away: gliding across many screens is dizzying. Arrive at once and let the highlight
      // fade in there, so the eye finds the place.
      stopGlide.current()
      el.removeAttribute('data-reading')
      window.scrollTo({ top, behavior: 'instant' })
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (highlighted.current === el) el.setAttribute('data-reading', '')
        })
      )
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [active])

  // A reader scrolling by hand takes over the page for a few seconds.
  useEffect(() => {
    if (!active) return
    const hold = () => holdScroll(MANUAL_SCROLL_HOLD_MS)
    const onKey = (event: KeyboardEvent) => {
      if (SCROLL_KEYS.has(event.key) && !(event.target instanceof HTMLInputElement)) hold()
    }
    window.addEventListener('wheel', hold, { passive: true })
    window.addEventListener('touchmove', hold, { passive: true })
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('wheel', hold)
      window.removeEventListener('touchmove', hold)
      window.removeEventListener('keydown', onKey)
    }
  }, [active, holdScroll])

  // Highlight the block being read and bring it near the top of the screen.
  useEffect(() => {
    const clear = () => {
      highlighted.current?.removeAttribute('data-reading')
      highlighted.current = null
    }
    if (!active || status === 'ended') {
      clear()
      lastBlock.current = -1
      return
    }
    const sentence = queue.current[index]
    const block = sentence && blocks.current[sentence.block]
    if (!block) return
    if (highlighted.current !== block.el) {
      clear()
      block.el.setAttribute('data-reading', '')
      highlighted.current = block.el
    }
    const mode = scrollMode.current
    scrollMode.current = 'follow'
    const changed = sentence.block !== lastBlock.current
    lastBlock.current = sentence.block
    const shouldScroll = mode === 'force' || (mode === 'follow' && changed && performance.now() >= holdUntil.current)
    if (shouldScroll) {
      // glideTo handles reduced motion itself (it jumps).
      if (document.hidden) owedScroll.current = true
      else glideToBlock(block.el)
    }
  }, [active, status, index])

  useEffect(() => {
    return () => {
      stopGlide.current()
      highlighted.current?.removeAttribute('data-reading')
    }
  }, [])

  const chapter = useMemo(() => {
    const sentence = queue.current[index]
    if (!active || !sentence) return null
    for (let b = sentence.block; b >= 0; b--) {
      const heading = blocks.current[b]?.heading
      if (heading) return heading
    }
    return null
  }, [active, index])

  const value: ReadAloudValue = {
    title,
    supported,
    active,
    status,
    index,
    total,
    chapter,
    rate,
    hasToc,
    tocOpen,
    setTocOpen,
    start,
    play,
    pause,
    toggle,
    seek,
    seekToId,
    prevSentence,
    nextSentence,
    prevParagraph,
    nextParagraph,
    restart,
    cycleRate,
    close,
    holdScroll,
  }

  return (
    <ReadAloudContext.Provider value={value}>
      {children}
      <ReadAloudPlayer />
    </ReadAloudContext.Provider>
  )
}
