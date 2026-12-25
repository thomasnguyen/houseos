// Serves the web app and passes design requests to an AI. No packages needed (Node 18+).
//   npm start        reads AI_PROXY_URL and AI_PROXY_TOKEN from .env.local; or set ANTHROPIC_API_KEY to use Claude
// AI=proxy|claude|off picks one (default: the proxy when it's set, then Claude). AI_MODEL picks the proxy's model.
// The keys are read here and nowhere else. They go into one request header, never into a log, a reply or an error.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const Core = require('./web/core.js'), Ask = require('./ask.js'), env = process.env;
const PORT = +env.PORT || 8787, KEY = env.ANTHROPIC_API_KEY, MODEL = env.CLAUDE_MODEL || 'claude-opus-5-6';
const PROXY = env.AI_PROXY_URL && env.AI_PROXY_TOKEN && { url: env.AI_PROXY_URL.replace(/\/+$/, '') + '/chat/completions', token: env.AI_PROXY_TOKEN };
const PROXY_MODEL = env.AI_MODEL || '@cf/openai/gpt-oss-120b', SEES = '@cf/meta/llama-4-scout-17b-16e-instruct'; // SEES reads photos
const can = { proxy: PROXY, claude: KEY }, AI = env.AI ? (can[env.AI] ? env.AI : null) : PROXY ? 'proxy' : KEY ? 'claude' : null;
const WEB = path.join(__dirname, 'web'), MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.m4a': 'audio/mp4' };
// three.js comes from node_modules, and only these files of it.
const THREE = path.join(__dirname, 'node_modules/three'), VENDOR = new Set(['build/three.module.min.js', 'examples/jsm/loaders/GLTFLoader.js', 'examples/jsm/utils/BufferGeometryUtils.js']);
const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
const MOST = 25e6, bad = (status, message) => Object.assign(new Error(message), { status, code: 'bad_request' });
// Reads a JSON body. Too big: stop storing, let the rest go by unread so the caller can hear the answer, then say so and close.
function read(req) {
  return new Promise((ok, no) => {
    let c = [], n = 0, timer; const big = () => { clearTimeout(timer); no(Object.assign(bad(413, 'That’s too much to send at once. The limit is 25 MB.'), { close: true })); };
    req.on('data', d => { n += d.length; if (n <= MOST) c.push(d); else if (!timer) { c = []; timer = setTimeout(big, 10000); } }); // someone who never stops sending gets 10 seconds
    req.on('end', () => { if (n > MOST) return big(); try { ok(JSON.parse(Buffer.concat(c))); } catch { no(bad(400, 'That request couldn’t be read.')); } });
    req.on('error', e => { clearTimeout(timer); no(e); });
  });
}
// For the log: what sort of failure. Only words on these lists are ever written. Anything else came from outside and could carry the key or the address.
const NET = new Set(['ECONNREFUSED', 'ECONNRESET', 'ECONNABORTED', 'ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENETUNREACH', 'ENETDOWN', 'EADDRNOTAVAIL', 'EPIPE', 'EPROTO', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET',
  'CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'ERR_TLS_CERT_ALTNAME_INVALID', 'ERR_SSL_WRONG_VERSION_NUMBER', 'ERR_INVALID_URL', 'AbortError']);
const TYPES = new Set(['insufficient_quota', 'rate_limit_exceeded', 'rate_limit_error', 'overloaded_error', 'invalid_request_error', 'authentication_error', 'permission_error', 'not_found_error', 'billing_error', 'api_error', 'server_error']);
const kind = e => { const c = e.cause || e; return [c.code, ((c.errors || [])[0] || {}).code, c.name].find(v => NET.has(v)) || 'unknown'; };
const type = j => { const e = (j && j.error) || {}, t = [e.type, e.code].find(v => TYPES.has(v)); return t ? ' ' + t : ''; };
const fail = (status, code, message) => Object.assign(new Error(message), { status, code });
// One AI call with a hard time limit. messages: [{role, content}] in plain text; photos go with the last one. → text
async function chat(messages, { images = [], ms = 120000, schema, use } = {}) {
  if (!AI) throw fail(503, 'off', 'No AI is set up on the server.');
  const pics = images.slice(0, 12), model = AI === 'claude' ? MODEL : use || (pics.length ? SEES : PROXY_MODEL), last = messages[messages.length - 1], t = Date.now(); let r, j;
  const turns = l => (pics.length ? [...l.slice(0, -1), { role: 'user', content: [...pics.map(d => (AI === 'claude' ? { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: d } } : { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + d } })), { type: 'text', text: last.content }] }] : l);
  const note = w => console.log(`ai ${model} ${((Date.now() - t) / 1000).toFixed(1)}s ${w}`);
  try {
    if (AI === 'claude') {
      const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
      r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model, max_tokens: 16000, ...(system ? { system } : {}), messages: turns(messages.filter(m => m.role !== 'system')) }), signal: AbortSignal.timeout(ms) });
    } else {
      const oss = model.includes('gpt-oss'); // it thinks before it answers, and a system line is the only way to ask it to be brief through the proxy
      r = await fetch(PROXY.url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + PROXY.token }, body: JSON.stringify({ model, max_tokens: 8000, temperature: .2, messages: turns(oss ? [{ role: 'system', content: 'Reasoning: low' }, ...messages] : messages), ...(schema && !oss ? { response_format: { type: 'json_schema', json_schema: { name: 'answer', schema } } } : {}) }), signal: AbortSignal.timeout(ms) });
    }
    j = (await r.json().catch(e => { if (e.name === 'TimeoutError') throw e; return {}; })) || {}; // a body of `null` is valid JSON
  } catch (e) { note(e.name === 'TimeoutError' ? 'timed out' : `not reached ${kind(e)}`); throw e.name === 'TimeoutError' ? fail(504, 'timeout', 'The AI took too long to answer. Try again.') : fail(502, 'offline', 'The AI can’t be reached right now. Check the internet connection and try again.'); }
  if (!r.ok) { // the reason stays short and is never passed on: it comes from outside
    const why = String((j.error && j.error.message) || ''); note(`error ${r.status}${type(j)}`);
    throw r.status === 429 || r.status === 529 || /capacity|rate limit|overloaded/i.test(why) ? fail(503, 'busy', 'The AI is busy. Try again in a moment.') : r.status === 401 || r.status === 403 ? fail(502, 'key', 'The AI didn’t accept the server’s key.') : fail(502, 'ai_error', 'The AI had a problem. Try again.');
  }
  const c = AI === 'claude' ? (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('') : ((j.choices || [])[0] || {}).message?.content, text = typeof c === 'string' ? c : c == null ? '' : JSON.stringify(c); note('ok');
  if (env.AI_RECORD) fs.appendFileSync(env.AI_RECORD, JSON.stringify({ model, seconds: +((Date.now() - t) / 1000).toFixed(1), text }) + '\n'); // for tools/try-ai.mjs
  return text;
}
const BACKUP = AI === 'proxy' && !env.AI_MODEL && PROXY_MODEL !== SEES; // does a second, quicker model stand by for /api/ask?
const ASK_MS = +env.AI_ASK_MS || 75000; // the longest one request may take, all tries together
const CATALOG = () => JSON.parse(fs.readFileSync(path.join(WEB, 'catalog.json'), 'utf8'));
// POST /api/ask: see HANDOFF.md for the shape. Three answers at most.
async function ask(b) {
  if (!AI) throw fail(503, 'off', 'No AI is set up on the server.');
  if (!b || typeof b !== 'object') throw fail(400, 'bad_request', 'Send a room and a request.');
  let room, catalog; try { room = Core.normalise(b.room || {}); catalog = Core.loadCatalog(b.catalog || CATALOG()); } catch (e) { throw fail(400, 'bad_request', e.message); }
  const t = Date.now(), end = t + ASK_MS;
  const backup = BACKUP; let use; // the better model is sometimes slow, so after 37 seconds, or when it is busy or fails, the quick one takes over; not when the proxy is out of reach or refuses the key
  const one = most => { const ms = Math.min(most, end - Date.now()); if (ms < ASK_MS / 15) throw fail(504, 'timeout', 'The AI took too long to answer. Try again.'); return chat(messages, { ms, schema: Ask.SCHEMA, use }); }; let messages;
  const send = async m => { messages = m; if (!backup || use) return one(ASK_MS / 2); try { return await one(ASK_MS / 2); } catch (e) { if (!['timeout', 'busy', 'ai_error'].includes(e.code)) throw e; use = SEES; return one(ASK_MS / 2); } };
  const out = await Ask.ask({ room, request: b.request, selected: b.selected == null ? null : String(b.selected), budget: b.budget, house: b.house, catalog, send });
  return { ...out, seconds: +((Date.now() - t) / 1000).toFixed(1) };
}
http.createServer(async (req, res) => {
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === '/live.json') return send(res, 200, { convexUrl: env.CONVEX_URL || null, api: true }); // where the shared houses live; api: this server answers /api/*. A host that only hands out files has web/live.json instead, written by tools/make-public.mjs
    if (url === '/api/health') return send(res, 200, { claude: !!AI, ai: AI, backup: BACKUP }); // "claude" is what the page looks for: any AI will do
    if (req.method === 'POST' && ['/api/ask', '/api/makeover', '/api/estimate'].includes(url)) {
      if (!AI) throw fail(503, 'off', 'No AI is set up on the server.');
      if (!/^application\/json/.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'Send JSON.', code: 'bad_request' });
      const b = await read(req); if (url === '/api/ask') return send(res, 200, await ask(b));
      const images = Array.isArray(b.images) ? b.images.filter(i => typeof i === 'string') : [];
      let prompt; try { prompt = url === '/api/estimate' ? Core.estimatePrompt(images.length) : Core.makeoverPrompt({ ...b, room: Core.normalise(b.room), catalog: Core.loadCatalog(b.catalog) }); } catch (e) { return send(res, 400, { error: e.message, code: 'bad_request' }); }
      // The proxy's stronger model can't see, so a makeover goes without the photos there.
      return send(res, 200, { text: await chat([{ role: 'user', content: prompt }], { images: AI === 'claude' || url === '/api/estimate' ? images : [] }) });
    }
    if (req.method !== 'GET') return send(res, 405, { error: 'Not allowed' });
    const lib = url.startsWith('/vendor/three/') && url.slice(14);
    if (lib && !VENDOR.has(lib)) return send(res, 404, { error: 'Not found' });
    const f = lib ? path.join(THREE, lib) : path.join(WEB, url === '/' ? 'index.html' : url);
    if ((!lib && !f.startsWith(WEB + path.sep)) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return send(res, 404, { error: 'Not found' });
    const type = MIME[path.extname(f)] || 'application/octet-stream', size = fs.statSync(f).size, m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || ''); // Safari plays a film only from a server that answers ranges
    if (m && (m[1] || m[2])) {
      const from = m[1] ? +m[1] : Math.max(0, size - m[2]), to = m[1] && m[2] ? Math.min(size - 1, +m[2]) : size - 1;
      if (from > to) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); }
      res.writeHead(206, { 'content-type': type, 'content-range': `bytes ${from}-${to}/${size}`, 'content-length': to - from + 1, 'accept-ranges': 'bytes', 'cache-control': 'no-store' }); return fs.createReadStream(f, { start: from, end: to }).pipe(res);
    }
    res.setHeader('accept-ranges', 'bytes'); send(res, 200, fs.readFileSync(f), type);
  } catch (e) { if (e.close) res.setHeader('connection', 'close'); if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'The server had a problem.', code: e.code && e.status ? e.code : 'server' }); if (!e.status) console.error(e); }
}).listen(PORT, () => {
  console.log(`On this computer: http://localhost:${PORT}`);
  Object.values(os.networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal).forEach(i => console.log(`For the iPhone app: http://${i.address}:${PORT}`));
  console.log(AI === 'proxy' ? `AI: ${PROXY_MODEL} through the proxy` : AI ? `AI: ${MODEL}` : 'No AI set up: makeovers will use the basic planner.');
});
