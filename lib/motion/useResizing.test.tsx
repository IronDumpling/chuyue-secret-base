// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { useResizing } from './useResizing'

afterEach(() => {
  cleanup()
  delete document.documentElement.dataset.resizing
})

describe('useResizing', () => {
  it('reports true while html[data-resizing] is set and false after', async () => {
    const { result } = renderHook(() => useResizing())
    expect(result.current).toBe(false)

    await act(async () => {
      document.documentElement.dataset.resizing = ''
    })
    expect(result.current).toBe(true)

    await act(async () => {
      delete document.documentElement.dataset.resizing
    })
    expect(result.current).toBe(false)
  })
})
