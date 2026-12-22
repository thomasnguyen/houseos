// How long until the house is on screen, for a stranger and for someone who has been here before.
//   PORT=8955 AI=off node server.js     then     node tools/first-visit.mjs http://localhost:8955/
// "first visit": every shader gets a number of its own added, so neither Chrome nor macOS has it built already.
// "later visit": the same page as it is. Both end at a pixel read back from the first frame with every model in,
// which can't return before the graphics card has drawn it. Three new browsers each, the middle one is the figure.
import { chromium } from 'playwright-core'

const url = process.argv[2] ?? 'http://localhost:8787/'
for (const cold of [true, false]) {
  const all = []
  for (let k = 0; k < 3; k++) {
    const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] })
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    await page.addInitScript(({ n, cold }) => {
      const P = WebGL2RenderingContext.prototype, source = P.shaderSource
      if (cold) P.shaderSource = function (s, t) { const end = t.lastIndexOf('}'), out = /pc_fragColor/.test(t) ? 'pc_fragColor.r' : 'gl_Position.x'; return source.call(this, s, `${t.slice(0, end)}${out} += float(${n}) * 1e-13;${t.slice(end)}`) }
      const mark = performance.mark.bind(performance)
      performance.mark = (name, ...a) => { if (name === 'house-first') requestAnimationFrame(() => { const g = window.__house.renderer.getContext(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); window.__first = Math.round(performance.now()) }); return mark(name, ...a) }
    }, { n: Math.floor(Math.random() * 1e6), cold })
    await page.goto(url)
    await page.waitForFunction(() => window.__first && document.querySelector('canvas').dataset.settled === '1', null, { timeout: 20000 })
    all.push(await page.evaluate(() => [window.__first, Math.round(performance.now())]))
    await browser.close()
  }
  all.sort((a, b) => a[0] - b[0])
  console.log(`${cold ? 'first visit' : 'later visit'}: house on screen after ${all[1][0]} ms (${all.map((a) => a[0]).join(', ')}), at rest after ${all[1][1]} ms, opening included`)
}
