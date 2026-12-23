// Films a page by the frames the browser itself puts on the screen. A screenshot taken while things move is drawn apart from them, and on a phone's page (two
// pixels to a point) a third of those came out with half of the lamp's line missing, which no frame on the screen had.
//   const f = await film(page); …play…; const frames = await f.stop()   → [{ file, t }], t in ms since the start
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
export async function film(page, { quality = 80 } = {}) {
  const cdp = await page.context().newCDPSession(page), dir = mkdtempSync(join(tmpdir(), 'film-')), frames = [], t0 = Date.now(), { width, height } = page.viewportSize(), k = await page.evaluate(() => devicePixelRatio)
  cdp.on('Page.screencastFrame', (f) => { const file = join(dir, `${String(frames.length).padStart(5, '0')}.jpg`); writeFileSync(file, Buffer.from(f.data, 'base64')); frames.push({ file, t: Math.max(0, f.metadata.timestamp * 1000 - t0) }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}) })
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality, maxWidth: width * k, maxHeight: height * k })
  return { t0, stop: async () => { await cdp.send('Page.stopScreencast').catch(() => {}); await cdp.detach().catch(() => {}); return frames } }
}
// n of them, evenly apart in time. Nothing is sent while nothing moves, so the frame that was on the screen at that moment is taken
export const evenly = (frames, n, from = 0, to = frames.at(-1)?.t ?? 0) => Array.from({ length: n }, (_, k) => { const t = from + (to - from) * k / Math.max(1, n - 1); return frames.filter((f) => f.t <= t + 1).at(-1) ?? frames[0] })
