// Speaking to Ask: the microphone to AssemblyAI, and its words back. The microphone is asked for on the press and let go at the end, always.
// token(): { ok, token, url, sampleRate, seconds } from our server. on(words, final): everything heard so far, and whether AssemblyAI says the
// sentence is over. ended(why, words, whole): once, whatever happened. whole: AssemblyAI closed it itself, so no words are missing.
const QUIET = 8000, WHY = { denied: 'The microphone is not allowed here. Allow it in the browser’s settings for this page, or type instead.', none: 'No microphone was found. You can type instead.', silent: 'No words were heard. Try again a little closer, or type.', lost: 'The connection was lost. What was heard is kept.', nothing: 'The connection was lost before any words came. Try again, or type.', token: 'Speaking isn’t available right now. You can type instead.' };
export const can = () => !!(navigator.mediaDevices?.getUserMedia && window.AudioWorkletNode && window.WebSocket);
const ours = (u) => { try { const a = new URL(u); return a.protocol === 'wss:' && /(^|\.)assemblyai\.com$/.test(a.hostname); } catch { return false; } }; // a voice goes there and nowhere else

export function listen({ token, on, ready = () => {}, ended }) {
  let mic = null, sound = null, node = null, ws = null, over = false, closing = false, quiet = 0, most = 0, bye = 0; const turns = new Map(), words = () => [...turns].sort((a, b) => a[0] - b[0]).map((t) => t[1].text).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim(), final = () => !![...turns].sort((a, b) => a[0] - b[0]).filter((t) => t[1].text).at(-1)?.[1].over;
  function deaf() { try { node?.port.postMessage('stop'); node?.disconnect(); } catch {} mic?.getTracks().forEach((t) => t.stop()); sound?.close().catch(() => {}); mic = sound = node = null; }
  function end(why = '', said = '', whole = false) { if (over) return; over = true; for (const t of [quiet, most, bye]) clearTimeout(t); deaf(); if (ws) { ws.onmessage = ws.onclose = ws.onerror = null; if (ws.readyState < 2) ws.close(); } const w = words(); ended(said || (why === 'lost' && !w ? WHY.nothing : WHY[why] || ''), w, whole); }
  function stop() { // the last words are still on their way: a moment for them, then it ends
    if (over || closing) return; closing = true; clearTimeout(quiet); deaf(); if (ws?.readyState !== 1) return end(); try { ws.send('{"type":"Terminate"}'); } catch { return end(); } bye = setTimeout(() => end(words() ? '' : 'silent'), 2500);
  }
  const hush = () => { clearTimeout(quiet); quiet = setTimeout(() => { if (!words()) { try { ws?.send('{"type":"Terminate"}'); } catch {} end('silent'); } else stop(); }, QUIET); };
  (async () => {
    try { mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }); } catch (e) { return end(['NotFoundError', 'OverconstrainedError'].includes(e.name) ? 'none' : 'denied'); } if (over || closing) return end();
    let t; try { t = await token(); } catch { return end('token'); } if (over || closing) return end(); if (!t?.ok || !t.token || !ours(t.url)) return end('token', typeof t?.message === 'string' ? t.message.slice(0, 200) : ''); const rate = t.sampleRate >= 8000 && t.sampleRate <= 48000 ? t.sampleRate : 16000;
    try {
      sound = new AudioContext(); await sound.audioWorklet.addModule(import.meta.resolve('./voice-worklet.js')); if (over || closing) return end(); node = new AudioWorkletNode(sound, 'to-pcm', { numberOfOutputs: 0, processorOptions: { rate } }); node.port.onmessage = (e) => { if (ws?.readyState === 1) ws.send(e.data); }; sound.createMediaStreamSource(mic).connect(node); if (sound.state === 'suspended') await sound.resume(); mic.getTracks()[0].onended = stop;
    } catch (e) { console.warn(e); return end('none'); } if (over || closing) return end();
    ws = new WebSocket(`${t.url}${t.url.includes('?') ? '&' : '?'}token=${encodeURIComponent(t.token)}`); ws.binaryType = 'arraybuffer';
    ws.onopen = () => { if (closing) return end(); ready(); hush(); most = setTimeout(stop, Math.min(120, t.seconds || 60) * 1000 - 1500); };
    // the end of a turn often comes with no new words, and is told all the same
    ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.type === 'Turn' && typeof m.transcript === 'string') { const was = words(), done = final(); turns.set(Number(m.turn_order) || 0, { text: m.transcript.slice(0, 600), over: !!m.end_of_turn }); if (words() !== was || final() !== done) { if (!closing) hush(); on(words(), final()); } } else if (m.type === 'Termination') end(words() ? '' : 'silent', '', true); };
    ws.onclose = () => end(closing ? (words() ? '' : 'silent') : 'lost');
  })();
  return { stop, drop: () => { try { if (ws?.readyState === 1) ws.send('{"type":"Terminate"}'); } catch {} end(); } };
}
