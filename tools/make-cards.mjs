// Draws the catalog's pictures: every product's real model, one JPEG each, 408x306, into web/cards/<sku>.jpg.
//   node tools/make-cards.mjs        run it again after a change to a model, to finish.js or to web/card.js
// It opens the showroom on a port of its own and asks it for the pictures, so a card and the house share models and finishes.
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), OUT = join(ROOT, 'web/cards'), list = JSON.parse(readFileSync(join(ROOT, 'web/catalog.json'), 'utf8')), catalog = Array.isArray(list) ? list : list.items
mkdirSync(OUT, { recursive: true })
const port = await new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)) }) })
const srv = spawn('node', ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: port, AI: 'off' }, stdio: 'ignore' }), url = `http://localhost:${port}/?still`
let browser, bytes = 0
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(url)).ok) break } catch {} await new Promise((r) => setTimeout(r, 250)) }
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] })
  const page = await browser.newPage(); await page.goto(url); await page.waitForSelector("canvas[data-settled='1']", { timeout: 60000 })
  for (const c of catalog) {
    const data = await page.evaluate((c) => window.__house.portrait(window.Core.asItem(c), window.__house.floors[0].rooms[0].room), c)
    const jpg = Buffer.from(data.split(',')[1], 'base64'); bytes += jpg.length; writeFileSync(join(OUT, `${c.sku.toLowerCase()}.jpg`), jpg)
  }
  console.log(`${catalog.length} pictures, ${(bytes / 1024).toFixed(0)} KB in all, ${(bytes / 1024 / catalog.length).toFixed(1)} KB each`)
} finally { await browser?.close(); srv.kill() }
