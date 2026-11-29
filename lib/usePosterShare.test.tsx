// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { usePosterShare } from './usePosterShare'

// A stand-in for fetch's Response: Node's own Blob is not one jsdom's File accepts.
const reply = (status: number) => ({
  ok: status === 200,
  status,
  blob: async () => new Blob(['jpeg'], { type: 'image/jpeg' }),
})

const share = vi.fn<(data: ShareData) => Promise<void>>()
let canShareFiles = true

beforeEach(() => {
  share.mockReset().mockResolvedValue(undefined)
  canShareFiles = true
  Object.defineProperty(navigator, 'share', { value: share, configurable: true })
  Object.defineProperty(navigator, 'canShare', {
    value: (data: ShareData) => (data.files ? canShareFiles : true),
    configurable: true,
  })
  vi.stubGlobal('fetch', vi.fn(async () => reply(200)))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function mount(active = true) {
  const hook = renderHook(({ on }) => usePosterShare('/poster.jpg', 'poster.jpg', on), { initialProps: { on: active } })
  // Let the fetch and the blob settle.
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 10))
  })
  return hook
}

describe('usePosterShare', () => {
  it('fetches the poster while active and shares it with the rest of the data', async () => {
    const { result } = await mount()
    expect(result.current.hasFile()).toBe(true)

    expect(await result.current.share({ url: 'https://x/' })).toBe('shared')
    const sent = share.mock.calls[0][0]
    expect(sent.url).toBe('https://x/')
    expect(sent.files?.[0].name).toBe('poster.jpg')
  })

  it('fetches nothing while inactive, and shares without a file if asked anyway', async () => {
    const { result } = await mount(false)
    expect(fetch).not.toHaveBeenCalled()
    expect(result.current.hasFile()).toBe(false)

    await result.current.share({ url: 'https://x/' })
    expect(share.mock.calls[0][0]).toEqual({ url: 'https://x/' })
  })

  it('does not call the share sheet later than the call itself (no await before it)', async () => {
    const { result } = await mount()
    void result.current.share({ url: 'https://x/' })
    expect(share).toHaveBeenCalledTimes(1)
  })

  it('leaves the file out when the browser cannot share it, or the poster is missing', async () => {
    canShareFiles = false
    expect((await mount()).result.current.hasFile()).toBe(false)
    cleanup()

    canShareFiles = true
    vi.stubGlobal('fetch', vi.fn(async () => reply(404)))
    expect((await mount()).result.current.hasFile()).toBe(false)
  })

  it('reports a closed sheet as cancelled and keeps the file', async () => {
    share.mockRejectedValue(new DOMException('', 'AbortError'))
    const { result } = await mount()
    expect(await result.current.share()).toBe('cancelled')
    expect(result.current.hasFile()).toBe(true)
  })

  it('reports any other refusal as failed and drops the file, so a fallback is not routed back', async () => {
    share.mockRejectedValue(new DOMException('', 'NotAllowedError'))
    const { result } = await mount()
    expect(await result.current.share()).toBe('failed')
    expect(result.current.hasFile()).toBe(false)
  })

  it('drops the file when it becomes inactive', async () => {
    const { result, rerender } = await mount()
    rerender({ on: false })
    expect(result.current.hasFile()).toBe(false)
  })
})
