import { defineConfig } from 'vitest/config'

// Kept separate from vite.config.ts so unit tests don't boot the Start plugin.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    environment: 'node',
  },
})
