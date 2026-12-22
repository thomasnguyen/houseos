// Draws the tiling surface textures we make ourselves: boucle nubs, flat weave, leather hide, and a calm ash from the oak.
//   node tools/make-textures.mjs     needs ffmpeg, writes web/models/tex/*.jpg
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { rng } from './models/kit.mjs'
const TEX = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'web/models/tex'), N = 512
const jpg = (name, ch, data, q = 4) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', ch === 3 ? 'rgb24' : 'gray', '-s', `${N}x${N}`, '-i', '-', '-q:v', String(q), join(TEX, name)], { input: data })
const lin = (v) => ((v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
function save(name, height, shade, k) {
  const H = new Float32Array(N * N), S = Buffer.alloc(N * N), M = Buffer.alloc(N * N * 3); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = height(x, y)
  let sum = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const at = (a, b) => H[((y + b + N) % N) * N + (x + a + N) % N], nx = -(at(1, 0) - at(-1, 0)) * k, ny = (at(0, 1) - at(0, -1)) * k, l = Math.hypot(nx, ny, 1), i = y * N + x; M[i * 3] = 127.5 + 127.5 * nx / l; M[i * 3 + 1] = 127.5 + 127.5 * ny / l; M[i * 3 + 2] = 127.5 + 127.5 / l; S[i] = Math.max(0, Math.min(255, shade(H[i], x, y))); sum += lin(S[i]) }
  jpg(`${name}.jpg`, 1, S); jpg(`${name}-n.jpg`, 3, M, name === 'hide' ? 9 : 4); console.log(name, 'lift', (N * N / sum).toFixed(2))
}
// smooth tiling noise
const soft = (cells, seed) => { const R = rng(seed), g = Array.from({ length: cells * cells }, () => R()), f = (t) => t * t * (3 - 2 * t); return (x, y) => { const a = x / N * cells, b = y / N * cells, i = Math.floor(a), j = Math.floor(b), u = f(a - i), v = f(b - j), q = (m, n) => g[((j + n) % cells) * cells + (i + m) % cells]; return (q(0, 0) * (1 - u) + q(1, 0) * u) * (1 - v) + (q(0, 1) * (1 - u) + q(1, 1) * u) * v } }
// scattered points, one per cell; returns the two nearest distances (in cells) and the nearest point's own random number
const cells = (n, seed, jitter) => { const R = rng(seed), P = Array.from({ length: n * n }, () => [.5 + (R() - .5) * jitter, .5 + (R() - .5) * jitter, R()]); return (x, y) => { const a = x / N * n, b = y / N * n, i = Math.floor(a), j = Math.floor(b); let d1 = 9, d2 = 9, r = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const p = P[((j + v + n) % n) * n + (i + u + n) % n], d = Math.hypot(i + u + p[0] - a, j + v + p[1] - b); if (d < d1) { d2 = d1; d1 = d; r = p[2] } else if (d < d2) d2 = d } return [d1, d2, r] } }
{ const c = cells(20, 3, .8), w = soft(64, 5), big = soft(6, 8); save('nubs', (x, y) => { const [d, , r] = c(x, y); return Math.sqrt(Math.max(0, 1 - (d / .78) ** 2)) * (.65 + .5 * r) + .16 * w(x, y) }, (h, x, y) => 164 + 62 * Math.min(1, h * 1.05) + 12 * big(x, y), 3.2) }
{ const w = soft(48, 9), big = soft(5, 2); save('flat', (x, y) => { const row = Math.floor(y / 16), v = (y % 16) / 16, u = ((x + (row % 2) * 16) % 32) / 32; return Math.sin(Math.PI * v) ** .6 * (.45 + .55 * Math.sin(Math.PI * u) ** .7) + .12 * w(x, y) }, (h, x, y) => 142 + 78 * h + 12 * big(x, y), 2.6) }
{ const c = cells(64, 4, .9), a = soft(5, 1), b = soft(11, 6), w = soft(90, 7); save('hide', (x, y) => { const [d, e] = c(x, y); return Math.min(1, (e - d) * 2.4) + .5 * w(x, y) + 1.2 * b(x, y) }, (h, x, y) => 176 + 34 * a(x, y) + 22 * b(x, y) + 7 * Math.min(1, h), 1.1) }
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(TEX, 'oak.jpg'), '-vf', "gblur=sigma=.6,lutyuv=y='clip((val-205)*.42+212,0,255)'", '-q:v', '5', join(TEX, 'ash.jpg')])
