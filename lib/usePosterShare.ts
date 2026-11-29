'use client'

import { useCallback, useEffect, useRef } from 'react'
import { shouldFallbackToDownload } from './poster-save'

export type ShareOutcome = 'shared' | 'cancelled' | 'failed'

// Whether this browser's share sheet takes image files at all: a probe with an empty file,
// before anything is fetched.
export function canShareFiles(filename: string): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false
  return Boolean(navigator.canShare?.({ files: [new File([], filename, { type: 'image/jpeg' })] }))
}

// The poster as a file for the share sheet. iOS only opens the sheet from a tap, and an await
// between the tap and navigator.share can make it decide the share no longer follows one. So
// the poster is fetched while `active` (the menu or preview is open), and share() calls the
// sheet at once: with the file if it has arrived, without it otherwise.
//   hasFile()  the file has arrived and the browser can share it
//   share()    'shared'; 'cancelled' when the person closed the sheet; 'failed' otherwise, after
//              which the file is dropped so the caller's fallback is not routed back here
export function usePosterShare(href: string | undefined, filename: string | undefined, active: boolean) {
  const file = useRef<File | null>(null)

  useEffect(() => {
    file.current = null
    if (!active || !href || !filename) return
    let cancelled = false
    fetch(href)
      .then(res => {
        if (!res.ok) throw new Error(`poster ${res.status}`)
        return res.blob()
      })
      .then(blob => {
        if (cancelled) return
        const poster = new File([blob], filename, { type: blob.type || 'image/jpeg' })
        if (navigator.canShare?.({ files: [poster] })) file.current = poster
      })
      .catch(() => {
        // Not fetched: share() goes without the file.
      })
    return () => {
      cancelled = true
    }
  }, [active, href, filename])

  const hasFile = useCallback(() => file.current !== null, [])

  const share = useCallback(async (data: ShareData = {}): Promise<ShareOutcome> => {
    const poster = file.current
    try {
      await navigator.share(poster ? { ...data, files: [poster] } : data)
      return 'shared'
    } catch (error) {
      if (!shouldFallbackToDownload(error)) return 'cancelled'
      file.current = null
      return 'failed'
    }
  }, [])

  return { hasFile, share }
}
