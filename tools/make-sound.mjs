// Writes what a visitor hears to WAV files, and measures them: every cue by itself, the landing film from its first dot to its last lamp, and a minute in the showroom made short.
// The cues are played by the same code the pages use (web/sound.js, web/landing/foley.js) into an OfflineAudioContext, so nothing is recorded off a screen and nobody has to be there. AI off, its own server, ffmpeg for the loudness.
//   node tools/make-sound.mjs [folder]     default docs/design/sound; prints the table of docs/design/19-sound.md
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), to = resolve(process.argv[2] || join(ROOT, 'docs/design/sound')), RATE = 44100; mkdirSync(to, { recursive: true })
const port = await new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)) }) }), srv = spawn('node', ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: port, AI: 'off' }, stdio: 'ignore' }); process.on('exit', () => srv.kill())
for (let n = 0; n < 50; n++) { try { await fetch(`http://localhost:${port}/`); break } catch { await new Promise((r) => setTimeout(r, 100)) } }
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] }), page = await browser.newPage(); await page.goto(`http://localhost:${port}/landing.html?noscrub`); await page.waitForFunction(() => window.__film, null, { timeout: 30000 })

// in the page: a graph on an offline context, its clock moved by hand, its dice always the same
await page.evaluate(async (RATE) => {
  const kit = await import('/sound.js'), reel = await import('/landing/foley.js'), file = await (await fetch('/sound/buttons.m4a')).arrayBuffer(), marks = window.__film.marks(); window.__film.pause()
  const PIECE = { sofa: { type: 'sofa', w: 2.2, d: .95, h: .8 }, chair: { type: 'chair', w: .6, d: .6, h: .8 }, lamp: { type: 'lamp', w: .4, d: .4, h: .4 }, rug: { type: 'rug', w: 2.4, d: 1.7, h: .02 } }
  const change = (kind, i) => ({ kind, to: { id: 'x', ...i } })
  const all = { pick: [], 'lift': [PIECE.chair], set: [PIECE.chair], back: [PIECE.chair], no: [], turn: [PIECE.chair], lock: [true], unlock: [false], swap: [PIECE.sofa], undo: [], redo: [], ask: [], change: [change('swap', PIECE.chair)], 'change-paint': [change('wall')], 'change-gone': [change('remove', PIECE.lamp)], ready: [], done: [], lamp: [], 'set-sofa': [PIECE.sofa], 'set-rug': [PIECE.rug] }
  const buttons = ['tap', 'lamp', 'toggleOn', 'toggleOff', 'open', 'close']
  window.__render = async (what) => {
    let clock = 0, seed = 7; const film = what === 'film', tour = what === 'showroom', long = /film-(dots|rise|lamp)/.test(what), len = long ? 5 : film ? marks.T.end / 1000 + 4 : tour ? 19 : 2.4, ctx = new OfflineAudioContext(2, RATE * len, RATE), e = kit.buildEngine(ctx, { now: () => clock, rand: () => (seed = (seed * 16807) % 2147483647) / 2147483647 }); e.buttons = await ctx.decodeAudioData(file.slice(0)); let heard = null
    const press = (role, t) => { clock = t; kit.press(e, role, t, false); kit.press(e, role, t + .09, true) }, cue = (n, t, a) => { clock = t; kit.CUES[n](e, t, a) }
    if (film) { const s = reel.createScore(marks, () => e); for (let k = 0; k / 60 * 1000 <= marks.T.end; k++) { clock = k / 60; s.at(k / 60 * 1000) } heard = s.heard }
    else if (tour) { // the kitchen's door, a chair moved, turned, refused, locked; another sofa; a request; all of it undone
      press('tap', .4); cue('pick', 1.9); cue('lift', 2.9, PIECE.chair); cue('set', 3.8, PIECE.chair); press('tap', 5); cue('turn', 5.09, PIECE.chair); cue('lift', 6.5, PIECE.chair); cue('no', 7); cue('back', 7.6, PIECE.chair); press('toggleOn', 8.7); cue('lock', 8.79, true); cue('pick', 9.8); press('open', 10.2); press('tap', 10.9); cue('swap', 11, PIECE.sofa)
      press('lamp', 12.2); cue('ask', 12.29); press('tap', 13.2); cue('change', 13.9, change('swap', PIECE.chair)); cue('change', 14.9, change('move', PIECE.sofa)); cue('change', 15.9, change('wall')); cue('done', 16.7); press('tap', 17.9); cue('undo', 17.99) }
    else if (what === 'film-dots' || what === 'film-rise') { // the held sounds alone: the film with nothing else in it
      const T = { ...marks.T, wake: 1e9, snap: 1e9, lower: 1e9, walls: 1e9 }, s = reel.createScore({ ...marks, T, lines: [], boxes: [], tags: [], rooms: [], slabs: [], things: [], lamps: [], dots: what === 'film-dots' ? marks.dots : new Float32Array(0) }, () => e), [from, to] = what === 'film-dots' ? [T.look - 100, T.over + 200] : [T.pull, T.dark]; for (let k = 0; from + k / 60 * 1000 <= to; k++) { clock = k / 60; s.at(from + k / 60 * 1000) } }
    else if (what.startsWith('film-')) { const s = reel.createScore(marks, () => e), one = s.list.filter((x) => x.kind === what.slice(5).replace('-last', '')); s.at(0); clock = .1; one.at(what.endsWith('-last') ? -1 : 0).play(.1, 1) }
    else if (what.startsWith('button-')) press(what.slice(7), .1)
    else { const base = { unlock: 'lock', 'change-paint': 'change', 'change-gone': 'change', 'set-sofa': 'set', 'set-rug': 'set' }[what] || what; cue(base, .1, ...all[what]) }
    const buf = await ctx.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1), pcm = new Int16Array(L.length * 2); let peak = 0, end = 0, start = -1
    for (let i = 0; i < L.length; i++) { const v = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (v > peak) peak = v; if (v > .001) { end = i; if (start < 0) start = i } pcm[i * 2] = Math.round(L[i] * 32767); pcm[i * 2 + 1] = Math.round(R[i] * 32767) } // .001: -60 dBFS, what is still there
    // the film has a left and a right; the rest sits in the middle, and is written once
    const two = film, keep = tour || film ? L.length : Math.min(L.length, Math.max(RATE, end + RATE * .2)) | 0, b = new Uint8Array((two ? pcm : Int16Array.from({ length: keep }, (_, i) => (pcm[i * 2] + pcm[i * 2 + 1]) / 2)).buffer); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return { two, pcm: btoa(s), peak: 20 * Math.log10(peak || 1e-9), secs: (end - Math.max(0, start)) / RATE, most: e.most, heard }
  }
  window.__names = ['film', 'showroom', ...buttons.map((b) => 'button-' + b), ...Object.keys(all), ...['dots', 'rise', 'wake', 'line', 'box', 'snap', 'tag', 'lower', 'room', 'slab', 'walls', 'thing', 'lamp', 'lamp-last'].map((k) => 'film-' + k)]
}, RATE)
const wav = (pcm, ch) => { const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(ch, 22); h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2 * ch, 28); h.writeUInt16LE(2 * ch, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); return Buffer.concat([h, pcm]) }
const loud = (f, two) => { const out = execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats -v verbose -i "$1" -af "pan=stereo|c0=c0|c1=${two ? 'c1' : 'c0'},ebur128=framelog=verbose" -f null - 2>&1`, 'sh', f], { encoding: 'utf8', maxBuffer: 1e8 }), M = [...out.matchAll(/ M:\s*(-?[\d.]+)/g)].map((x) => +x[1]); return { most: Math.max(...M), whole: +(out.match(/Integrated loudness:\s*I:\s*(-?[\d.]+)/) || [])[1] } }
console.log('| file | peak, dBFS | loudest 0.4 s, LUFS | whole, LUFS | seconds over −60 dB | voices |\n|---|---|---|---|---|---|')
for (const n of await page.evaluate(() => window.__names)) { const r = await page.evaluate((n) => window.__render(n), n), f = join(to, `19-${n === 'film' ? 'landing-film' : n === 'showroom' ? 'showroom-tour' : 'cue-' + n}.wav`); writeFileSync(f, wav(Buffer.from(r.pcm, 'base64'), r.two ? 2 : 1)); const l = loud(f, r.two); console.log(`| \`${f.split('/').pop()}\` | ${r.peak.toFixed(1)} | ${l.most.toFixed(1)} | ${/^film$|showroom/.test(n) ? l.whole.toFixed(1) : ''} | ${r.secs.toFixed(2)} | ${r.most} |${r.heard ? ' ' + JSON.stringify(r.heard) : ''}`) }
await browser.close(); srv.kill(); process.exit(0)
