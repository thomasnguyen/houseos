// The house builds itself: slabs lift off a pile, the measured outline draws, walls rise, pieces drop in, lights come on.
// Order, times and curves: docs/design/06-generate.md section 3 (Core.buildTimes). It drives a view from house.js that is asleep
// until the swap. Only transforms and lamp levels change; no geometry is made while it runs. One clock drives everything, so Skip
// can take whatever is still to come to its end together.
import { THREE } from './house.js';
const C = window.Core, INK = '#f4ead9', WIDE = .07, PILE = .32, clamp = (v) => Math.min(1, Math.max(0, v));

// A room's outline as one mesh of short cream strips, in drawing order: how much of it shows is only a draw range.
function outline(poly, ink) {
  const pos = [], es = C.edges(poly), sum = es.reduce((s, e) => s + e.len, 0), h = WIDE / 2;
  for (const e of es) {
    const n = Math.max(1, Math.round(e.len / sum * 160)), x0 = -h, len = e.len + WIDE, P = (q, o) => pos.push(e.a[0] + e.u[0] * q + e.n[0] * o, .02, e.a[1] + e.u[1] * q + e.n[1] * o);
    for (let k = 0; k < n; k++) { const a = x0 + len * k / n, b = x0 + len * (k + 1) / n; P(a, -h); P(b, h); P(b, -h); P(a, -h); P(a, h); P(b, h); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const m = new THREE.Mesh(g, ink); m.renderOrder = 4; m.userData.count = pos.length / 3; return m;
}

// v: a view that has started. say(text): the caption. slow: ms a room for the staged phone scan.
export function createBuild(v, { say = () => {}, slow = 0 } = {}) {
  const E = v.EASE, floors = v.floors, rooms = floors.flatMap((f) => f.rooms.map((r) => ({ f, r }))), F = floors.length, R = rooms.length, on = (f) => f.rooms.flatMap((r) => r.pieces);
  const furnished = rooms.some(({ r }) => r.room.items.length), T = C.buildTimes(F, R, Math.max(...floors.map((f) => on(f).length)), { furnished, slow });
  const size = rooms.reduce((s, { r }) => s + Math.abs(C.area(r.room.poly)), 0), count = floors.reduce((n, f) => n + on(f).filter((p) => !p.userData.item.added).length, 0), many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const ink = new THREE.MeshBasicMaterial({ color: new THREE.Color(INK).multiplyScalar(1.5), transparent: true, depthWrite: false, side: THREE.DoubleSide }), lines = rooms.map(({ f, r }) => { const m = outline(r.room.poly, ink); f.group.add(m); return m; });
  const parts = [], add = (at, ms, ease, set) => parts.push({ at, ms, ease, set, v: -1 }); let held = null, skipping = false, finish = null, over = null;

  // the camera: one move, ending exactly on the house view. A drag takes the turn and nothing else.
  const cam = { az: v.view.az, fit: v.view.dist }; add(T.swap, T.end - T.swap, E.travel, (u) => { if (!held || held.turn) v.view.az = cam.az - 16 * (1 - u); v.view.dist = cam.fit * (1 + .12 * (1 - u)); });
  // the slabs lie in the pile lighter than they stand in the house, so they can be told from each other and from the night
  { const m = v.mats.slab, was = m.color.clone(), pale = was.clone().lerp(new THREE.Color(v.theme.plinth?.color || '#a8998c'), .45); add(T.walls, 500, E.glide, (u) => m.color.lerpColors(pale, was, u)); }
  floors.forEach((f, k) => { if (k) add(T.stack + (F - 1 - k) * T.step, 700, E.travel, (u) => { f.group.position.y = k * PILE + (f.baseY - k * PILE) * u; }); });
  if (v.strings) add(T.stack + T.stackMs - 220, 220, E.glide, (u) => { v.strings.visible = u > .01; v.strings.material.opacity = v.stringsOn * u; });
  rooms.forEach(({ r }, n) => {
    const line = lines[n], c = r.centre, at = T.lines + n * T.lineGap;
    add(at, T.line, (u) => u, (u) => { line.visible = u > 0; line.geometry.setDrawRange(0, Math.floor(u * line.userData.count / 6) * 6); });
    add(at + T.line - 60, 300, E.glide, (u) => { r.mesh.visible = u > 0; r.mesh.scale.set(Math.max(.001, u), 1, Math.max(.001, u)); r.mesh.position.set(c[0] * (1 - u), 0, c[1] * (1 - u)); });
  });
  floors.forEach((f, k) => add(T.walls + k * T.step, 500, E.pop, (u) => { for (const m of [f.wallMesh, f.glassMesh]) { m.visible = u > 0; m.scale.y = Math.max(.001, u); } }));
  add(T.walls, T.wallsMs, (u) => u, (u) => { ink.opacity = 1 - u; });
  floors.forEach((f) => { // with no furniture in the file there is no such beat: the ceiling lights come up with the walls
    const ps = on(f).filter((p) => p.visible), gap = furnished ? Math.min(60, (T.thingsMs - 360) / Math.max(1, ps.length - 1)) : 0, at = furnished ? T.things : T.things - 360;
    ps.forEach((p, n) => { const y = p.position.y; add(at + n * gap, 360, E.pop, (u) => { p.visible = u > 0; p.position.y = y + .35 * (1 - u); p.scale.setScalar(.6 + .4 * u); }); });
  });
  const glow = [...floors].reverse().flatMap((f) => f.rooms); glow.forEach((r, n) => add(T.lights + n * T.lampGap, 600, E.glide, (u) => v.level(r.room.id, u)));

  const caption = (t) => (t < T.lines ? (slow ? 'Sample scan playing' : 'Reading the scan')
    : t < T.walls ? (slow ? `Sample scan playing · ${rooms[Math.min(R - 1, Math.floor((t - T.lines) / T.line))].r.room.name}` : `Drawing ${many(R, 'room')} · ${(size * clamp((t - T.lines) / T.linesMs)).toFixed(0)} m²`)
    : t < T.things ? 'Raising the walls' : t < T.lights ? (furnished ? `Moving ${many(count, 'piece')} in` : 'Raising the walls') : 'Lights on');
  const put = (p, u) => { if (u !== p.v) { p.v = u; p.set(u); } };
  function at(t) { // everything as it is t ms in; the moon's shadow is redrawn while anything that casts one moves
    if (t < T.dark + 60) v.renderer.shadowMap.needsUpdate = true;
    for (const p of parts) put(p, t <= p.at ? 0 : t >= p.at + p.ms ? 1 : p.ease((t - p.at) / p.ms)); say(caption(t));
  }
  function end() { if (over) return; over = true; v.renderer.shadowMap.needsUpdate = true; for (const p of parts) put(p, 1); for (const m of lines) { m.removeFromParent(); m.geometry.dispose(); } ink.dispose(); v.steer(false); finish?.(); }
  return {
    T, at, end,
    // Every buffer, texture and shader is sent to the graphics card before the first frame, so nothing stalls midway. One frame, never seen.
    warm() { v.liveOnce(); const gl = v.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); },
    // call right after wake(): the pile of slabs under the moon is the first picture
    play() { cam.az = v.view.az; cam.fit = v.view.dist; held = v.steer(true); at(T.swap); v.liveOnce(); v.tween(T.end - T.swap, (u) => at(T.swap + (T.end - T.swap) * u), { ease: (u) => u, done: end }); return new Promise((ok) => { finish = ok; if (over) ok(); }); },
    skip() { if (skipping || over || !held) return; skipping = true; v.halt(); const left = parts.filter((p) => p.v !== 1).map((p) => ({ p, from: p.v })); v.tween(220, (u) => { v.renderer.shadowMap.needsUpdate = true; for (const { p, from } of left) put(p, from + (1 - from) * u); }, { done: end, most: 32 }); },
  };
}

// Frame time of the build: its frames played back to back at even steps from the first to the last, each batch ended by a pixel read.
export async function benchBuild(v, batches = 9, n = 40) {
  const b = createBuild(v), gl = v.renderer.getContext(), px = new Uint8Array(4), read = () => { v.renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }, ms = []; let calls = 0; const tags = document.body.classList;
  await v.settled(); b.warm(); tags.add('building');
  for (let k = 0; k < batches; k++) { await new Promise((ok) => setTimeout(ok, 40)); read(); const t0 = performance.now(); for (let i = 0; i < n; i++) { b.at(b.T.swap + (b.T.end - b.T.swap) * (k * n + i) / (batches * n - 1)); v.liveOnce(); calls = Math.max(calls, v.stat.calls); } read(); ms.push(+((performance.now() - t0) / n).toFixed(2)); }
  tags.remove('building'); b.end(); const s = [...ms].sort((a, c) => a - c); return { median: s[batches >> 1], worst: s[batches - 1], inOrder: ms, calls, px: [v.renderer.domElement.width, v.renderer.domElement.height] };
}
