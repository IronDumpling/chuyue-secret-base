// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { AnimatePresence, m } from 'motion/react'
import { waitFor } from '@testing-library/react'
import { renderWithMotion } from '@/test/motion'

function Panel({ show }: { show: boolean }) {
  return (
    <AnimatePresence>
      {show && (
        <m.div key="panel" data-testid="panel" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      )}
    </AnimatePresence>
  )
}

describe('MotionProvider', () => {
  it('removes an exiting child at once when animations are skipped', async () => {
    const { queryByTestId, rerender } = renderWithMotion(<Panel show />)
    expect(queryByTestId('panel')).not.toBeNull()
    rerender(<Panel show={false} />)
    await waitFor(() => expect(queryByTestId('panel')).toBeNull(), { timeout: 100 })
  })
})
