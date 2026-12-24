// How long Ask would take, before and after the second call (convex/utils/relay.ts). Free: no AI is asked, no request leaves this computer.
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON tools/ask-speed.mjs
// It is a replay, not a live result. Every call's time is one that was saved from a real call: 12 from the trial (test/ask-replies.json) and 5
// from the live site (test/ask-live.json) for the main model, 19 from the trial for the backup. Every mix of three such times goes through the
// real relay.ts, 25 times as fast. It takes for granted that a second call's time has nothing to do with the first one's. That is not proven, so
// the last row shows the other extreme: the second call is always exactly as slow as the first.
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { MOST_CALLS, PACE, relay } from '../convex/utils/relay.ts'

const need = createRequire(import.meta.url), Ask = need('../ask.js'), { cases, catalog } = need('../test/ask-cases.js')
const json = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8')), saved = json('../test/ask-replies.json'), live = json('../test/ask-live.json').answers
const [MAIN, BACKUP] = ['@cf/openai/gpt-oss-120b', '@cf/meta/llama-4-scout-17b-16e-instruct'], times = (m) => Object.values(saved[m]).flatMap((s) => s.replies.map((r) => r.seconds))
const main = [...times(MAIN), ...live.filter((a) => a.answer.tries === 1).map((a) => a.answer.seconds)], backup = times(BACKUP)
const FAST = 25, wait = (s, signal) => new Promise((ok, no) => { const t = setTimeout(ok, (s * 1000) / FAST); signal.addEventListener('abort', () => { clearTimeout(t); no(new Error('stopped')) }) })

const pace = Object.fromEntries(Object.entries(PACE).map(([k, ms]) => [k, ms / FAST]))
async function after(first, second, spare) {
  const mains = [first, second], used = []; let calls = 0
  const send = relay({ pace, backupCouldHelp: () => true, call: async (who, _, signal) => { calls++; await wait(who === 'main' ? mains.shift() : spare, signal); used.push(who); return who } })
  const t = performance.now(), who = await send([]); return { seconds: ((performance.now() - t) * FAST) / 1000, who, calls }
}
// As it was until now: 40 seconds for the main model, then the backup
const before = (first, _, spare) => (first <= 40 ? { seconds: first, who: 'main', calls: 1 } : { seconds: 40 + spare, who: 'backup', calls: 2 })

const mixes = main.flatMap((a) => main.flatMap((b) => backup.map((c) => [a, b, c]))), alike = main.flatMap((a) => backup.map((c) => [a, a, c]))
async function play(list) { const out = []; for (let k = 0; k < list.length; k += 600) out.push(...(await Promise.all(list.slice(k, k + 600).map((m) => after(...m))))); return out }
const now = await play(mixes), worst = await play(alike)

// How good each model's saved answers are, by today's checks and the rules in test/ask-cases.js
async function good(model) {
  let n = 0
  for (const c of cases) { const said = saved[model][c.name].replies; let k = 0; try { const out = await Ask.ask({ ...c, catalog, send: async () => { if (k >= said.length) throw new Error('no more saved'); return said[k++].text } }); if (!c.good(out, c.room).length) n++ } catch {} }
  return n / cases.length
}
const right = { main: await good(MAIN), backup: await good(BACKUP) }, pct = (n) => (n * 100).toFixed(1) + '%'
const row = (name, l) => { const s = l.map((r) => r.seconds).sort((a, b) => a - b), at = (q) => s[Math.min(s.length - 1, Math.floor(q * s.length))].toFixed(1), share = l.filter((r) => r.who === 'backup').length / l.length
  return { '': name, median: at(.5), '9 in 10': at(.9), slowest: at(1), 'over 30 s': pct(s.filter((x) => x > 30).length / s.length), 'from the backup': pct(share), 'right (est.)': pct(right.main * (1 - share) + right.backup * share), 'calls each': (l.reduce((n, r) => n + r.calls, 0) / l.length).toFixed(2) } }
console.log(`${main.length} main and ${backup.length} backup times, all from single calls; ${mixes.length} mixes. Prompt: ${cases.map((c) => Ask.messages({ ...c, selected: null, catalog, cap: null }).reduce((n, m) => n + m.content.length, 0)).sort((a, b) => a - b).filter((_, k, l) => !k || k === l.length - 1).join(' to ')} characters`)
console.table([row('before', mixes.map((m) => before(...m))), row('after', now), row('after, second call no quicker', worst)]); console.log(`At most ${MOST_CALLS} calls a question. Right in the trial, by the saved replies: main ${pct(right.main)}, backup ${pct(right.backup)}`)
