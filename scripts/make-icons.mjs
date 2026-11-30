// Draws the app icons (normal and discreet) as PNGs with Playwright's Chromium.
//   node scripts/make-icons.mjs
// Icons are full-bleed squares with the mark inside the central 60%, so they work as
// "maskable" icons on Android and look right after iOS rounds the corners.
import { chromium } from '@playwright/test'

const MONA = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#557459"/><text x="50" y="66" font-family="Georgia, 'Times New Roman', serif" font-size="50" font-weight="600" text-anchor="middle" fill="#fffdf8">M</text></svg>`
const NOTES = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#f2f2f2"/><rect x="31" y="26" width="38" height="48" rx="5" fill="#fff" stroke="#9a9a9a" stroke-width="3"/><path d="M39 40h22M39 49h22M39 58h14" stroke="#9a9a9a" stroke-width="3" stroke-linecap="round"/></svg>`

const browser = await chromium.launch()
const page = await browser.newPage()
for (const [name, svg] of [['mona', MONA], ['notes', NOTES]])
  for (const size of [180, 192, 512]) {
    await page.setViewportSize({ width: size, height: size })
    await page.setContent(`<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`)
    await page.screenshot({ path: `public/icons/${name}-${size}.png`, clip: { x: 0, y: 0, width: size, height: size } })
  }
await browser.close()
console.log('Wrote public/icons/{mona,notes}-{180,192,512}.png')
