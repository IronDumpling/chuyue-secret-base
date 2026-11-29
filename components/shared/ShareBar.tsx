'use client'

import { useEffect, useRef, useState } from 'react'
import { useT } from '@/components/shared/LocaleProvider'
import { withBasePath } from '@/lib/utils'
import { SHARE_TARGETS } from '@/lib/share-targets'
import ImageLightbox from '@/components/shared/ImageLightbox'
import { tileIconClass, tileLabelClass } from '@/components/shared/tileStyles'
import IconSwap from '@/components/shared/IconSwap'
import AnchoredLayer from '@/components/shared/AnchoredLayer'
import { useBreakpoint } from '@/lib/useBreakpoint'

const POPOVER_WIDTH = 288

interface ShareBarProps {
  title: string
  description?: string
  url: string
  posterPath: string
  filename: string
}

function ShareIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <img
      src={withBasePath('/images/logo/share-alt-svgrepo-com.svg')}
      alt=""
      className={`${className} dark:invert`}
    />
  )
}

function LinkIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M13.19 8.69a4.5 4.5 0 011.24 7.24l-4.5 4.5a4.5 4.5 0 01-6.37-6.36l1.76-1.76M10.81 15.31a4.5 4.5 0 01-1.24-7.24l4.5-4.5a4.5 4.5 0 016.37 6.36l-1.76 1.76"
      />
    </svg>
  )
}

function DownloadIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3"
      />
    </svg>
  )
}

function CheckIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
    </svg>
  )
}

// One glyph per platform, kept simple/monochrome so the tile's background carries the
// styling rather than each brand's own color: the site's look, not the brands'.
const PLATFORM_ICONS: Record<string, (props: { className?: string }) => React.JSX.Element> = {
  weibo: ({ className = 'w-6 h-6' }) => (
    <img
      src={withBasePath('/images/logo/weibo-social-logo-svgrepo-com.svg')}
      alt=""
      className={`${className} dark:invert`}
    />
  ),
  twitter: ({ className = 'w-6 h-6' }) => (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  ),
  facebook: ({ className = 'w-6 h-6' }) => (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M22.675 0H1.325C.593 0 0 .593 0 1.325v21.351C0 23.407.593 24 1.325 24h11.494v-9.294H9.691v-3.622h3.128V8.413c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.464.099 2.796.143v3.24h-1.92c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12V24h6.116c.73 0 1.324-.593 1.324-1.325V1.325C24 .593 23.407 0 22.675 0z" />
    </svg>
  ),
  whatsapp: ({ className = 'w-6 h-6' }) => (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.87 9.87 0 004.74 1.21h.01c5.46 0 9.9-4.45 9.9-9.91C21.95 6.45 17.5 2 12.04 2zm5.8 14.06c-.24.68-1.4 1.32-1.93 1.4-.5.08-1.11.11-1.79-.11a16.1 16.1 0 01-1.62-.6c-2.85-1.23-4.71-4.1-4.85-4.29-.14-.19-1.16-1.55-1.16-2.96 0-1.4.73-2.09.99-2.38.26-.28.57-.35.76-.35.19 0 .38 0 .55.01.18.01.41-.07.64.49.24.57.81 1.98.88 2.12.07.14.12.31.02.5-.09.19-.14.31-.28.47-.14.16-.29.36-.42.48-.14.14-.28.29-.12.57.16.28.71 1.17 1.52 1.9 1.05.94 1.93 1.23 2.21 1.37.28.14.44.12.61-.07.16-.19.68-.79.86-1.06.18-.28.36-.23.61-.14.24.09 1.55.73 1.82.87.26.14.44.2.5.31.07.12.07.66-.17 1.34z" />
    </svg>
  ),
  telegram: ({ className = 'w-6 h-6' }) => (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M21.94 4.6L18.6 20.2c-.25 1.1-.9 1.37-1.83.86l-5.05-3.72-2.44 2.35c-.27.27-.5.5-1.02.5l.36-5.15 9.38-8.47c.41-.36-.09-.56-.63-.2L6.06 12.7l-5.02-1.57c-1.09-.34-1.11-1.09.23-1.61L20.57 3.1c.91-.34 1.7.2 1.37 1.5z" />
    </svg>
  ),
}

const PLATFORM_NAMES: Record<string, string> = {
  weibo: 'Weibo',
  twitter: 'X',
  facebook: 'Facebook',
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
}

function Tile({
  onClick,
  accent,
  autoFocus,
  label,
  children,
}: {
  onClick: () => void
  accent?: boolean
  autoFocus?: boolean
  label: string
  children: React.ReactNode
}) {
  return (
    <button type="button" onClick={onClick} autoFocus={autoFocus} className="flex flex-col items-center gap-1.5">
      <span className={tileIconClass(accent)}>{children}</span>
      <span className={tileLabelClass}>{label}</span>
    </button>
  )
}

// Unified share entry point: Copy Link, Save Poster (preview-then-download), native Web
// Share (feature-detected, with a best-effort poster file attachment) and one-click links to
// platforms that have a web share intent, in an AnchoredLayer (a popover from `md`, a bottom
// sheet below it). The first option takes focus when it opens.
export default function ShareBar({ title, description, url, posterPath, filename }: ShareBarProps) {
  const t = useT()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [canShare, setCanShare] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const desktop = useBreakpoint('md')

  // navigator.share only exists on some browsers; decide after mount so the server-rendered
  // and first client-rendered HTML stay identical.
  useEffect(() => {
    setCanShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function')
  }, [])

  const closeMenu = () => setOpen(false)

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      // Let the check mark show a moment, close, then restore the label once the panel is gone.
      setTimeout(() => {
        closeMenu()
        setTimeout(() => setCopied(false), 400)
      }, 1200)
    } catch {
      window.prompt(t.share.copyLink, url)
      closeMenu()
    }
  }

  const openPosterPreview = () => {
    closeMenu()
    setPreviewOpen(true)
  }

  const systemShare = async () => {
    closeMenu()
    try {
      let files: File[] | undefined
      try {
        const res = await fetch(withBasePath(posterPath))
        const blob = await res.blob()
        const file = new File([blob], filename, { type: blob.type || 'image/jpeg' })
        if (navigator.canShare?.({ files: [file] })) {
          files = [file]
        }
      } catch {
        // Couldn't fetch/attach the poster; fall back to a text-only share below.
      }
      await navigator.share(files ? { title, text: description, url, files } : { title, text: description, url })
    } catch {
      // User cancelled the share sheet, or the call was rejected; nothing to do.
    }
  }

  const shareToPlatform = (buildUrl: (input: { title: string; url: string }) => string) => {
    closeMenu()
    window.open(buildUrl({ title, url }), '_blank', 'noopener,noreferrer')
  }

  const options = (
    <ShareOptions
      t={t}
      canShare={canShare}
      copied={copied}
      onCopyLink={copyLink}
      onSavePoster={openPosterPreview}
      onSystemShare={systemShare}
      onPlatform={shareToPlatform}
    />
  )

  // No wrapping block/margin here — this renders as one tile inside the caller's link+share
  // row (see the portfolio/blog detail pages), matching LinkTile's shape exactly.
  return (
    <>
      <button
        type="button"
        ref={triggerRef}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="flex flex-col items-center gap-1.5"
      >
        <span className={tileIconClass(false)}>
          <ShareIcon className="w-6 h-6" />
        </span>
        <span className={tileLabelClass}>{t.share.shareButton}</span>
      </button>
      <AnchoredLayer
        open={open}
        onClose={closeMenu}
        anchorRef={triggerRef}
        width={POPOVER_WIDTH}
        closeLabel={t.share.close}
        label={t.share.shareButton}
      >
        {/* Below the sheet's close button on narrow screens. */}
        <div className={desktop ? 'grid grid-cols-3 gap-3' : 'mt-6 grid grid-cols-4 gap-4'}>{options}</div>
      </AnchoredLayer>
      <ImageLightbox
        images={[posterPath]}
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        alt={title}
        downloadHref={withBasePath(posterPath)}
        downloadFilename={filename}
      />
    </>
  )
}

function ShareOptions({
  t,
  canShare,
  copied,
  onCopyLink,
  onSavePoster,
  onSystemShare,
  onPlatform,
}: {
  t: ReturnType<typeof useT>
  canShare: boolean
  copied: boolean
  onCopyLink: () => void
  onSavePoster: () => void
  onSystemShare: () => void
  onPlatform: (buildUrl: (input: { title: string; url: string }) => string) => void
}) {
  return (
    <>
      <Tile onClick={onSavePoster} accent autoFocus label={t.share.savePoster}>
        <DownloadIcon />
      </Tile>
      <Tile onClick={onCopyLink} accent label={copied ? t.share.copied : t.share.copyLink}>
        <IconSwap a={<LinkIcon />} b={<CheckIcon />} showB={copied} className="h-6 w-6" />
      </Tile>
      {canShare && (
        <Tile onClick={onSystemShare} label={t.share.shareButton}>
          <ShareIcon className="w-6 h-6" />
        </Tile>
      )}
      {SHARE_TARGETS.map(target => {
        const Icon = PLATFORM_ICONS[target.id]
        return (
          <Tile key={target.id} onClick={() => onPlatform(target.buildUrl)} label={PLATFORM_NAMES[target.id]}>
            <Icon />
          </Tile>
        )
      })}
    </>
  )
}
