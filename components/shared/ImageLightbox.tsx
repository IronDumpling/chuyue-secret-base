'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, m } from 'motion/react'
import SafeImage from '@/components/shared/SafeImage'
import { useT } from '@/components/shared/LocaleProvider'
import { SPRINGS } from '@/lib/motion/springs'
import { lockScroll } from '@/lib/scroll-lock'
import { withBasePath } from '@/lib/utils'
import { posterSaveMode } from '@/lib/poster-save'
import { canShareFiles, usePosterShare } from '@/lib/usePosterShare'

interface ImageLightboxProps {
  images: string[]
  initialIndex?: number
  isOpen: boolean
  onClose: () => void
  alt?: string
  // Both optional and only meaningful together: when set, a save button appears next to the
  // close button. Existing callers (e.g. MDXHeaderImage) omit them and see no visual change.
  downloadHref?: string
  downloadFilename?: string
}

export default function ImageLightbox({
  images,
  initialIndex = 0,
  isOpen,
  onClose,
  alt = 'Image',
  downloadHref,
  downloadFilename,
}: ImageLightboxProps) {
  const t = useT()
  const [currentIndex, setCurrentIndex] = useState(initialIndex)
  const canSave = Boolean(downloadHref && downloadFilename)
  const saveLinkRef = useRef<HTMLAnchorElement>(null)
  // On iOS the poster is shared (the share sheet's "Save Image" puts it in Photos); elsewhere the
  // link downloads it. Decided once the preview opens, since it reads the browser.
  const sharesPoster =
    isOpen &&
    canSave &&
    typeof navigator !== 'undefined' &&
    posterSaveMode({
      userAgent: navigator.userAgent,
      platform: navigator.platform,
      maxTouchPoints: navigator.maxTouchPoints,
      canShareFiles: canShareFiles(downloadFilename!),
    }) === 'share'
  const poster = usePosterShare(downloadHref, downloadFilename, sharesPoster)
  // Touch screens get a long-press hint: in WeChat's browser that is the only way to save.
  // Decided after mount so the server-rendered and first client-rendered HTML match.
  const [touch, setTouch] = useState(false)

  useEffect(() => {
    setTouch(window.matchMedia('(pointer: coarse)').matches)
  }, [])

  const save = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.stopPropagation()
    if (!poster.hasFile()) return // plain download through the link
    e.preventDefault()
    poster.share().then(outcome => {
      // The file is dropped on failure, so this click goes through as a download.
      if (outcome === 'failed') saveLinkRef.current?.click()
    })
  }

  // Start at initialIndex every time the lightbox opens, not only when it changes:
  // otherwise reopening at the same picture would resume wherever it was last left.
  useEffect(() => {
    if (isOpen) setCurrentIndex(initialIndex)
  }, [initialIndex, isOpen])

  // Navigation functions
  const goToNext = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % images.length)
  }, [images.length])

  const goToPrevious = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + images.length) % images.length)
  }, [images.length])

  // Handle keyboard navigation
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      } else if (e.key === 'ArrowLeft') {
        goToPrevious()
      } else if (e.key === 'ArrowRight') {
        goToNext()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, goToPrevious, goToNext, onClose])

  // Prevent body scroll when lightbox is open
  useEffect(() => {
    if (isOpen) return lockScroll()
  }, [isOpen])

  // Warm the neighbours so stepping to them does not wait on the network.
  useEffect(() => {
    if (!isOpen || images.length < 2) return
    for (const offset of [1, -1]) {
      new Image().src = withBasePath(images[(currentIndex + offset + images.length) % images.length])
    }
  }, [isOpen, currentIndex, images])

  if (typeof document === 'undefined') return null

  // Rendered into <body>, not where the component sits: an ancestor with backdrop-filter,
  // transform or overflow (the About card has them) would otherwise turn "fixed, full
  // screen" into "inside that ancestor".
  //
  // The overlay fades in and out instead of popping, and the picture settles in with a slight
  // scale. A leaving overlay takes no clicks, so a second tap goes to the page underneath.
  return createPortal(
    <AnimatePresence>
      {isOpen && (
    <m.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, pointerEvents: 'none' }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90"
      onClick={onClose}
    >
      {/* Close button */}
      <button
        onClick={onClose}
        className="absolute top-4 right-4 z-50 p-2 text-white hover:text-gray-300 transition-colors"
        aria-label={t.share.close}
      >
        <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>

      {/* Save button (only when the caller passed a download target, e.g. the share menu's
          poster preview) */}
      {canSave && (
        <a
          ref={saveLinkRef}
          href={downloadHref}
          download={downloadFilename}
          target="_blank"
          rel="noopener noreferrer"
          onClick={save}
          className="absolute top-4 right-16 z-50 inline-flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-full text-sm transition-colors"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3"
            />
          </svg>
          {t.share.savePoster}
        </a>
      )}

      {/* Image counter */}
      {images.length > 1 && (
        <div className="absolute top-4 left-1/2 transform -translate-x-1/2 z-50 px-4 py-2 bg-black/50 text-white rounded-full text-sm">
          {currentIndex + 1} / {images.length}
        </div>
      )}

      {/* Previous button */}
      {images.length > 1 && (
        <button
          onClick={(e) => {
            e.stopPropagation()
            goToPrevious()
          }}
          className="absolute left-4 z-50 p-3 text-white hover:text-gray-300 transition-all hover:scale-110 bg-black/30 hover:bg-black/50 rounded-full"
          aria-label="Previous image"
        >
          <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
      )}

      {/* Image container */}
      <m.div
        initial={{ scale: 0.95 }}
        animate={{ scale: 1 }}
        exit={{ scale: 0.95 }}
        transition={SPRINGS.smooth}
        className="relative w-full h-full flex items-center justify-center p-4 md:p-12"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative max-w-7xl max-h-full w-full h-full flex items-center justify-center">
          {/* Keyed by picture, so stepping to another one fades it in rather than swapping it. */}
          <m.div key={currentIndex} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="relative w-full h-full">
            <SafeImage
              src={images[currentIndex]}
              alt={`${alt} ${currentIndex + 1}`}
              fill
              objectFit="contain"
              className="object-contain"
              priority
            />
          </m.div>
        </div>
      </m.div>

      {/* Next button */}
      {images.length > 1 && (
        <button
          onClick={(e) => {
            e.stopPropagation()
            goToNext()
          }}
          className="absolute right-4 z-50 p-3 text-white hover:text-gray-300 transition-all hover:scale-110 bg-black/30 hover:bg-black/50 rounded-full"
          aria-label="Next image"
        >
          <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </button>
      )}

      {canSave && touch && (
        <p className="pointer-events-none absolute inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 text-center text-sm text-white/70">
          {t.share.longPressHint}
        </p>
      )}

      {/* Thumbnail navigation (optional, for many images) */}
      {images.length > 1 && images.length <= 10 && (
        <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 z-50 flex gap-2 p-2 bg-black/50 rounded-lg max-w-full overflow-x-auto">
          {images.map((image, index) => (
            <button
              key={index}
              onClick={(e) => {
                e.stopPropagation()
                setCurrentIndex(index)
              }}
              className={`relative w-16 h-16 flex-shrink-0 rounded overflow-hidden transition-all ${
                index === currentIndex
                  ? 'ring-2 ring-primary-500 scale-110'
                  : 'opacity-60 hover:opacity-100'
              }`}
            >
              <SafeImage
                src={image}
                alt={`Thumbnail ${index + 1}`}
                fill
                className="object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </m.div>
      )}
    </AnimatePresence>,
    document.body
  )
}

