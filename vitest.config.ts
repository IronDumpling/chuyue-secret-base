import { defineConfig } from 'vitest/config'
import path from 'path'

export default defineConfig({
  // tsconfig keeps JSX for Next (preserve); tests compile it with React's automatic runtime.
  esbuild: { jsx: 'automatic' },
  resolve: {
    alias: { '@': path.resolve(__dirname) },
  },
  test: {
    environment: 'node',
    setupFiles: ['./vitest.setup.ts'],
    include: ['lib/**/*.test.{ts,tsx}', 'workers/**/*.test.ts', 'scripts/**/*.test.ts', 'components/**/*.test.tsx'],
  },
})
