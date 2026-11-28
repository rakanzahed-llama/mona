import { defineConfig } from 'vitest/config'

// Integration tests against the real Supabase project (keys from .env.local).
// Run with `npm run test:rls`. They create two throwaway users and delete them afterwards.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ['tests/rls/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
})
