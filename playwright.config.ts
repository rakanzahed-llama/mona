import { defineConfig, devices } from '@playwright/test'

// Its own port, so a `npm run dev` server on 3000 is never mistaken for the build under test.
const PORT = 3100

export default defineConfig({
  testDir: './e2e',
  use: { baseURL: `http://localhost:${PORT}` },
  // Tests run against a production build: closer to what she'll use, and no dev-server reloads mid-test.
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
  projects: [
    { name: 'mobile', use: { ...devices['iPhone 13'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
})
