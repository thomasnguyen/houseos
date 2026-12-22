// Tries the 12 requests in test/ask-cases.js on the real AI, through our own server, and saves what it said.
//   node tools/try-ai.mjs --model @cf/openai/gpt-oss-120b,@cf/meta/llama-4-scout-17b-16e-instruct [--only 1,3]
//     12 requests per model, up to 3 calls each, three requests at a time per model as in the app. Costs the owner money.
//   node tools/try-ai.mjs --report                                        rewrites docs/ai-results.md from the saved replies, no network
// Saved replies (test/ask-replies.json) hold the models' words and times only.
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), need = createRequire(import.meta.url)
const { cases, catalog } = need('../test/ask-cases.js'), Ask = need('../ask.js')
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined }
// A fingerprint of exactly what the model is first sent, so a saved reply knows whether the instructions have changed since.
const prompt = (c) => createHash('sha256').update(JSON.stringify(Ask.messages({ room: c.room, request: c.request, selected: c.selected ?? null, budget: c.budget, cap: Ask.limitIn(c.request), catalog }))).digest('hex').slice(0, 12)
const HANDOVER = 37.5 // seconds server.js waits for its main model before Scout takes over (ASK_MS / 2)
const SAVED = join(ROOT, 'test/ask-replies.json'), saved = existsSync(SAVED) ? JSON.parse(readFileSync(SAVED, 'utf8')) : {}
const models = arg('model')?.split(',') ?? [], only = arg('only')?.split(',').map((n) => cases[n - 1])

async function lane(model, todo) { // one server each, so its saved replies belong to one request at a time
  const port = await new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)) }) })
  const rec = join(mkdtempSync(join(tmpdir(), 'try-ai-')), 'replies.jsonl'), base = `http://localhost:${port}`
  const srv = spawn('node', ['--env-file-if-exists=.env.local', 'server.js'], { cwd: ROOT, env: { ...process.env, PORT: port, AI: 'proxy', AI_MODEL: model, AI_RECORD: rec }, stdio: 'ignore' })
  const lines = () => (existsSync(rec) ? readFileSync(rec, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
  try {
    for (let i = 0; ; i++) { try { if ((await fetch(`${base}/api/health`)).ok) break } catch {} if (i > 40) throw new Error('server did not start'); await new Promise((r) => setTimeout(r, 200)) }
    for (let c; (c = todo.shift());) {
      const had = lines().length, t = Date.now()
      const r = await fetch(`${base}/api/ask`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ room: c.room, request: c.request, selected: c.selected, budget: c.budget }) }), out = await r.json()
      const seconds = +((Date.now() - t) / 1000).toFixed(1), replies = lines().slice(had).map(({ seconds, text }) => ({ seconds, text }))
      ;(saved[model] ??= {})[c.name] = { prompt: prompt(c), seconds, replies, ...(r.ok ? {} : { error: out.error, code: out.code }) }
      writeFileSync(SAVED, JSON.stringify(saved, null, 1) + '\n')
      console.log(`${model.split('/').pop()} | ${c.name}: ${r.status} ${seconds}s, ${replies.length} call(s)`, r.ok ? c.good(out, c.room) : out.error)
    }
  } finally { srv.kill() }
}
await Promise.all(models.flatMap((m) => { const todo = [...(only ?? cases)]; return [1, 2, 3].map(() => lane(m, todo)) }))

// ---------- the report ----------
const usd = (n) => (n < 0 ? '−$' : '$') + Math.abs(n), cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ')
const intro = existsSync(join(ROOT, 'docs/ai-results.md')) ? readFileSync(join(ROOT, 'docs/ai-results.md'), 'utf8').split('<!-- results -->')[0] : '# Ask AI: which model\n\n'
const table = [], detail = [], names = Object.keys(saved), sum = {}, MAIN = '@cf/openai/gpt-oss-120b'
for (const [k, c] of cases.entries()) {
  detail.push(`## ${k + 1}. ${c.name}\n\n“${c.request}”, ${c.room.name}, budget $${c.budget}`)
  const mine = names.map((m) => saved[m][c.name]).filter(Boolean).map((s) => (s.prompt === prompt(c) ? 'final' : 'earlier')), row = [`${k + 1}. ${c.name}`, [...new Set(mine)].join(' and ')]
  for (const m of names) {
    const s = saved[m][c.name], t = (sum[m] ??= { pass: 0, late: 0, secs: [], calls: 0, final: [0, 0], earlier: [0, 0] }); if (!s) { row.push('not run'); continue }
    let out, bad; let n = 0
    try { out = await Ask.ask({ room: c.room, request: c.request, selected: c.selected, budget: c.budget, catalog, send: async () => { if (!s.replies[n]) throw new Error(s.error || 'no more saved replies'); return s.replies[n++].text } }); bad = c.good(out, c.room) } catch (e) { bad = [e.message] }
    const v = s.prompt === prompt(c) ? 'final' : 'earlier', late = m === MAIN && s.replies.some((r) => r.seconds > HANDOVER); t[v][1]++
    if (!bad.length) { t.pass++; t[v][0]++; if (late) t.late++ } t.secs.push(s.seconds); t.calls += s.replies.length
    const mark = bad.length ? 'FAIL' : late ? 'Right, but TOO LATE for the app' : 'PASS'
    row.push(`${mark}, ${s.seconds} s, ${s.replies.length} call${s.replies.length === 1 ? '' : 's'}`)
    detail.push(`**${m}**: ${mark}${bad.length ? ` (${bad.join('; ')})` : ''}, ${v} instructions, ${s.seconds} s, ${s.replies.length} call${s.replies.length === 1 ? '' : 's'}${s.replies.length > 1 ? ` (${s.replies.map((r) => r.seconds + ' s').join(', ')})` : ''}${late && !bad.length ? `\n\nThis can’t happen in the app as built: after ${HANDOVER} s Scout takes over, so this answer would never be shown.` : ''}\n\n` + (out ? [`> ${cell(out.reply)}`, '', ...out.changes.map((x) => `- ${x.step}. ${x.kind} **${cell(x.name)}**${x.sku ? ` (${x.sku})` : ''}, ${usd(x.price)}: ${cell(x.reason)}`), ...out.refused.map((r) => `- turned down (${r.code})${r.name ? ` **${cell(r.name)}**` : ''}: ${cell(r.why)}`), `- total ${usd(out.total.after)} of $${out.total.budget}`].join('\n') : `Error: ${bad[0]}`) + `\n\n<details><summary>What the model sent</summary>\n\n${s.replies.map((r) => '```json\n' + r.text.trim().replace(/```/g, "'''") + '\n```').join('\n\n')}\n\n</details>`)
  }
  table.push(row)
}
const mid = (a) => { const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return +(s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2).toFixed(2) }
const head = `| Request | Instructions | ${names.join(' | ')} |\n|---|---|${names.map(() => '---|').join('')}\n` + table.map((r) => `| ${r.join(' | ')} |`).join('\n') + `\n| **Right change** | both | ${names.map((m) => `**${sum[m].pass} of ${cases.length}**`).join(' | ')} |\n| In time for the app too | both | ${names.map((m) => (m === MAIN ? `${sum[m].pass - sum[m].late} of ${cases.length}` : 'not judged: it is the backup')).join(' | ')} |${['final', 'earlier'].map((v) => `\n| Right change | ${v} | ${names.map((m) => `${sum[m][v][0]} of ${sum[m][v][1]}`).join(' | ')} |`).join('')}\n| Middle time (median) | both | ${names.map((m) => mid(sum[m].secs) + ' s').join(' | ')} |\n| Slowest | both | ${names.map((m) => Math.max(...sum[m].secs) + ' s').join(' | ')} |\n| Calls behind these answers | both | ${names.map((m) => sum[m].calls).join(' | ')} |`
writeFileSync(join(ROOT, 'docs/ai-results.md'), `${intro}<!-- results -->\n${head}\n\n${detail.join('\n\n')}\n`)
for (const m of names) console.log(m, `${sum[m].pass}/${cases.length}, ${sum[m].late} too late`, `${sum[m].calls} calls`)
