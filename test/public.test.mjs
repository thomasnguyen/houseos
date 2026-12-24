// The public copy: every script of ours has an address that changes with its content, so a returning browser never mixes an old script with a new one.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fingerprinted, makePublic } from '../tools/make-public.mjs'

const to = mkdtempSync(join(tmpdir(), 'public-'))
try {
  makePublic(to)
  const scripts = readdirSync(to, { recursive: true }).map(String).filter((f) => f.endsWith('.js') && !f.startsWith('vendor/three')); assert(scripts.includes('core.js') && scripts.includes('landing/page.js'))
  for (const page of ['index.html', 'landing.html']) {
    const html = readFileSync(join(to, page), 'utf8'), map = JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/)[1]).imports
    for (const f of scripts) assert.match(map['./' + f] ?? '', new RegExp(`^\\./${f.replace(/\./g, '\\.')}\\?v=[0-9a-f]{8}$`), `${page}: ${f}`)
    assert.equal(map.three, '/vendor/three/build/three.module.min.js', 'three keeps its own address')
    for (const [, src] of html.matchAll(/<(?:script|link)\b[^>]*\s(?:src|href)="([^"]+\.js[^"]*)"/g)) assert(src.startsWith('/vendor/three/') || /\?v=[0-9a-f]{8}$/.test(src), `${page} asks for ${src} without its fingerprint`)
  }
} finally { rmSync(to, { recursive: true, force: true }) }
const page = '<link rel="modulepreload" href="a.js"><script type="importmap">{"imports":{"x":"/x.js"}}</script><script src="a.js"></script><script src="b.js"></script>'
assert.equal(fingerprinted(page, new Map([['a.js', 'a.js?v=1']]), 'p'), '<link rel="modulepreload" href="a.js?v=1"><script type="importmap">{"imports":{"x":"/x.js","./a.js":"./a.js?v=1"}}</script><script src="a.js?v=1"></script><script src="b.js"></script>')
assert.throws(() => fingerprinted('<p>', new Map(), 'p'), /no import map/)
console.log('public copy: every script carries its fingerprint')
