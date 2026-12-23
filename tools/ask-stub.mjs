// Stands in for the AI in played tools and films: no request leaves this computer. The page's own /api/ask is answered in the browser's
// place from test/ask-replies.json, the conversations saved on 2026-12-22, played through ask.js onto the room the page really sent.
// So the changes, prices and refusals are worked out by today's code; only the model's words are old. Whatever is shown from here is a saved reply.
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const need = createRequire(import.meta.url), C = need('../web/core.js'), Ask = need('../ask.js'), here = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'))
const saved = here('../test/ask-replies.json')['@cf/openai/gpt-oss-120b'], catalog = C.loadCatalog(here('../web/catalog.json')), wait = (ms) => new Promise((r) => setTimeout(r, ms))
// name: which saved conversation. Its last reply is given again when the code asks once more
export async function savedAnswer(body, name) {
  const said = saved[name].replies, t = said.reduce((s, r) => s + r.seconds, 0); let k = 0
  const out = await Ask.ask({ room: C.normalise(body.room), request: body.request, selected: body.selected, budget: body.budget, house: body.house, catalog, send: async () => said[Math.min(k++, said.length - 1)].text })
  return { ...out, seconds: t }
}
// Answer this page's requests. how(body, n) returns { name } or { json } or { error: [status, code, words] } or { offline } or { ms } to be slow first. sent: every body the page sent
export async function stub(page, how, { ai = true, backup = true } = {}) {
  const sent = []; await page.route('**/api/health', (r) => r.fulfill({ json: { claude: ai, ai: ai ? 'saved replies' : null, backup } }))
  await page.route('**/api/ask', async (r) => {
    const body = r.request().postDataJSON(); sent.push(body); const o = await how(body, sent.length); if (o.ms) await wait(o.ms)
    try { if (o.offline) return await r.abort('connectionfailed'); if (o.error) return await r.fulfill({ status: o.error[0], json: { error: o.error[2] || 'No.', code: o.error[1] } }); if (o.text != null) return await r.fulfill({ contentType: 'application/json', body: o.text }); await r.fulfill({ json: o.json || await savedAnswer(body, o.name) }) } catch (e) { if (!/closed|handled|cancel|abort/i.test(e.message)) throw e } // the page stopped waiting
  }); return sent
}
