// Tries the 12 requests in test/ask-cases.js on the real AI, through our own server, and saves what it said.
//   node tools/try-ai.mjs --model @cf/openai/gpt-oss-120b,@cf/meta/llama-4-scout-17b-16e-instruct [--only 1,3]
//     12 requests per model, up to 3 calls each, three requests at a time per model as in the app. Costs the owner money.
//   node tools/try-ai.mjs --report                                        rewrites docs/ai-results.md from the saved replies, no network
// Saved replies (test/ask-replies.json) hold the models' words and times only.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), need = createRequire(import.meta.url)
const { cases, catalog } = need('../test/ask-cases.js'), Ask = need('../ask.js')
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined }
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
      ;(saved[model] ??= {})[c.name] = { seconds, replies, ...(r.ok ? {} : { error: out.error, code: out.code }) }
      writeFileSync(SAVED, JSON.stringify(saved, null, 1) + '\n')
      console.log(`${model.split('/').pop()} | ${c.name}: ${r.status} ${seconds}s, ${replies.length} call(s)`, r.ok ? c.good(out, c.room) : out.error)
    }
  } finally { srv.kill() }
}
await Promise.all(models.flatMap((m) => { const todo = [...(only ?? cases)]; return [1, 2, 3].map(() => lane(m, todo)) }))

// ---------- the report ----------
const usd = (n) => (n < 0 ? '−$' : '$') + Math.abs(n), cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ')
const intro = existsSync(join(ROOT, 'docs/ai-results.md')) ? readFileSync(join(ROOT, 'docs/ai-results.md'), 'utf8').split('<!-- results -->')[0] : '# Ask AI: which model\n\n'
const table = [], detail = [], names = Object.keys(saved), sum = {}
for (const [k, c] of cases.entries()) {
  detail.push(`## ${k + 1}. ${c.name}\n\n“${c.request}”, ${c.room.name}, budget $${c.budget}`)
  const row = [`${k + 1}. ${c.name}`]
  for (const m of names) {
    const s = saved[m][c.name], t = (sum[m] ??= { pass: 0, secs: [], calls: 0 }); if (!s) { row.push('not run'); continue }
    let out, bad; let n = 0
    try { out = await Ask.ask({ room: c.room, request: c.request, selected: c.selected, budget: c.budget, catalog, send: async () => { if (!s.replies[n]) throw new Error(s.error || 'no more saved replies'); return s.replies[n++].text } }); bad = c.good(out, c.room) } catch (e) { bad = [e.message] }
    if (!bad.length) t.pass++; t.secs.push(s.seconds); t.calls += s.replies.length
    row.push(`${bad.length ? 'FAIL' : 'PASS'}, ${s.seconds} s, ${s.replies.length} call${s.replies.length === 1 ? '' : 's'}`)
    detail.push(`**${m}**: ${bad.length ? `FAIL (${bad.join('; ')})` : 'PASS'}, ${s.seconds} s, ${s.replies.length} call${s.replies.length === 1 ? '' : 's'}${s.replies.length > 1 ? ` (${s.replies.map((r) => r.seconds + ' s').join(', ')})` : ''}\n\n` + (out ? [`> ${cell(out.reply)}`, '', ...out.changes.map((x) => `- ${x.step}. ${x.kind} **${cell(x.name)}**${x.sku ? ` (${x.sku})` : ''}, ${usd(x.price)}: ${cell(x.reason)}`), ...out.refused.map((r) => `- turned down (${r.code})${r.name ? ` **${cell(r.name)}**` : ''}: ${cell(r.why)}`), `- total ${usd(out.total.after)} of $${out.total.budget}`].join('\n') : `Error: ${bad[0]}`) + `\n\n<details><summary>What the model sent</summary>\n\n${s.replies.map((r) => '```json\n' + r.text.trim().replace(/```/g, "'''") + '\n```').join('\n\n')}\n\n</details>`)
  }
  table.push(row)
}
const mid = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]
const head = `| Request | ${names.join(' | ')} |\n|---|${names.map(() => '---|').join('')}\n` + table.map((r) => `| ${r.join(' | ')} |`).join('\n') + `\n| **Passed** | ${names.map((m) => `**${sum[m].pass} of ${cases.length}**`).join(' | ')} |\n| Middle time | ${names.map((m) => mid(sum[m].secs) + ' s').join(' | ')} |\n| Slowest | ${names.map((m) => Math.max(...sum[m].secs) + ' s').join(' | ')} |\n| Calls | ${names.map((m) => sum[m].calls).join(' | ')} |`
writeFileSync(join(ROOT, 'docs/ai-results.md'), `${intro}<!-- results -->\n${head}\n\n${detail.join('\n\n')}\n`)
for (const m of names) console.log(m, `${sum[m].pass}/${cases.length}`, `${sum[m].calls} calls`)
