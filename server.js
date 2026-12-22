// Serves the web app and passes design requests to Claude. No packages needed (Node 18+).
//   ANTHROPIC_API_KEY=... node server.js
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const Core = require('./web/core.js');
const PORT = +process.env.PORT || 8787, KEY = process.env.ANTHROPIC_API_KEY, MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-6';
const WEB = path.join(__dirname, 'web'), MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg' };
// three.js comes from node_modules, and only these files of it.
const THREE = path.join(__dirname, 'node_modules/three'), VENDOR = new Set(['build/three.module.min.js', 'examples/jsm/loaders/GLTFLoader.js', 'examples/jsm/utils/BufferGeometryUtils.js']);
const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
function read(req) { return new Promise((ok, no) => { const c = []; let n = 0; req.on('data', d => { n += d.length; if (n > 25e6) { no(Object.assign(new Error('Too large'), { status: 413 })); req.destroy(); } else c.push(d); }); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(c))); } catch { no(Object.assign(new Error('Bad request'), { status: 400 })); } }); req.on('error', no); }); }
async function claude(prompt, images = []) {
  const content = [...images.slice(0, 12).map(data => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } })), { type: 'text', text: prompt }];
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model: MODEL, max_tokens: 16000, messages: [{ role: 'user', content }] }), signal: AbortSignal.timeout(120000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error('Claude API', r.status, j.error && j.error.message); throw Object.assign(new Error(r.status === 429 ? 'Claude is busy. Try again shortly.' : 'Claude returned an error. See the server log.'), { status: 502 }); }
  return j.content.filter(b => b.type === 'text').map(b => b.text).join('');
}
http.createServer(async (req, res) => {
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === '/api/health') return send(res, 200, { claude: !!KEY });
    if (req.method === 'POST' && (url === '/api/makeover' || url === '/api/estimate')) {
      if (!KEY) return send(res, 503, { error: 'Set ANTHROPIC_API_KEY on the server.' });
      if (!/^application\/json/.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'Send JSON.' });
      const b = await read(req), images = Array.isArray(b.images) ? b.images.filter(i => typeof i === 'string') : [];
      let prompt; try { prompt = url === '/api/estimate' ? Core.estimatePrompt(images.length) : Core.makeoverPrompt({ ...b, room: Core.normalise(b.room), catalog: Core.loadCatalog(b.catalog) }); } catch (e) { return send(res, 400, { error: e.message }); }
      const t = Date.now(), text = await claude(prompt, images); console.log(url, ((Date.now() - t) / 1000).toFixed(1) + 's'); return send(res, 200, { text });
    }
    if (req.method !== 'GET') return send(res, 405, { error: 'Not allowed' });
    const lib = url.startsWith('/vendor/three/') && url.slice(14);
    if (lib && !VENDOR.has(lib)) return send(res, 404, { error: 'Not found' });
    const f = lib ? path.join(THREE, lib) : path.join(WEB, url === '/' ? 'index.html' : url);
    if ((!lib && !f.startsWith(WEB + path.sep)) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return send(res, 404, { error: 'Not found' });
    send(res, 200, fs.readFileSync(f), MIME[path.extname(f)] || 'application/octet-stream');
  } catch (e) { if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'The server had a problem.' }); if (!e.status) console.error(e); }
}).listen(PORT, () => {
  console.log(`On this computer: http://localhost:${PORT}`);
  Object.values(os.networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal).forEach(i => console.log(`For the iPhone app: http://${i.address}:${PORT}`));
  if (!KEY) console.log('No ANTHROPIC_API_KEY set: makeovers will use the basic planner.');
});
