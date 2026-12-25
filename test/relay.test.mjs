// Which AI call is made when, and whose answer is used (convex/utils/relay.ts). No network.
// A controlled clock keeps process scheduling or geometry checks from changing the timing assertions.
// The last case plays whole questions through ask.js, so core.js still decides what passes.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mock } from 'node:test'
import { MOST_CALLS, PACE, relay } from '../convex/utils/relay.ts'

const need = createRequire(import.meta.url), Ask = need('../ask.js'), C = need('../web/core.js'), { catalog, room } = need('./ask-cases.js')
const FAST = 50, pace = Object.fromEntries(Object.entries(PACE).map(([k, ms]) => [k, ms / FAST])), wait = (s) => new Promise((ok) => setTimeout(ok, (s * 1000) / FAST)), json = JSON.stringify
const trouble = (kind) => Object.assign(new Error(kind), { kind })

// Run each case on the same controllable clock, but independently: no real time passes while
// a scheduled callback or its promise reactions run. Advancing one millisecond at a time
// preserves the order of the relay's timers, and lets the microtask queue settle between them.
mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 0 })
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve() }
async function advance(seconds) { for (let n = Math.ceil((seconds * 1000) / FAST); n > 0; n--) { mock.timers.tick(1); await flush() } }
async function finish(promise) {
  let done = false, failed = false, value
  Promise.resolve(promise).then((v) => { value = v; done = true }, (e) => { value = e; failed = done = true })
  for (let n = 0; n < 10000 && !done; n++) { await flush(); if (!done) mock.timers.tick(1) }
  if (!done) throw new Error('The relay did not settle within the simulated deadline.')
  if (failed) throw value
  return value
}

// plan: { main: [...], backup: [...] }, what each call does in turn: [seconds, answer], [seconds, an error], or nothing at all (it never answers)
function stand(plan, stubborn = false) { // stubborn: an answer comes even after the call was stopped
  const calls = [], told = [], left = { main: [...(plan.main || [])], backup: [...(plan.backup || [])] }, began = Date.now()
  const send = relay({ pace, backupCouldHelp: (e) => ['timeout', 'busy', 'error'].includes(e.kind), onTrouble: (e) => told.push(e.kind),
    call: (who, messages, signal) => new Promise((ok, no) => {
      const c = { who, messages, at: ((Date.now() - began) * FAST) / 1000, stopped: false }; calls.push(c); signal.addEventListener('abort', () => { c.stopped = true; if (!stubborn) no(trouble('timeout')) })
      const does = left[who].shift(); if (does) wait(does[0]).then(() => (does[1] instanceof Error ? no(does[1]) : ok(does[1])))
    }) })
  return { send, calls, told, who: () => calls.map((c) => c.who).join(), seconds: () => ((Date.now() - began) * FAST) / 1000 }
}
const isGood = (text) => !text.startsWith('bad'), tests = {
  async 'a quick answer: one call, as before'() { const s = stand({ main: [[4, 'one']] }); assert.equal(await finish(s.send([], 0, isGood)), 'one'); await advance(30); assert.equal(s.who(), 'main') },
  async 'a slow main call: the second one answers, and the first is stopped'() {
    const s = stand({ main: [[42, 'late'], [5, 'second']] }); assert.equal(await finish(s.send([], 0, isGood)), 'second'); assert.equal(s.who(), 'main,main'); assert(s.calls[1].at >= 9.9); assert.deepEqual(s.calls.map((c) => c.stopped), [true, false]); assert.deepEqual(s.told, [], 'a call we stopped is no trouble') },
  async 'the first call may still win'() { const s = stand({ main: [[13, 'first'], [9, 'second']] }); assert.equal(await finish(s.send([], 0, isGood)), 'first'); assert.equal(s.calls[1].stopped, true) },
  async 'a late loser is ignored, also when it answers after it was stopped'() {
    let looked = 0; const s = stand({ main: [[14, 'late'], [2, 'second']], backup: [] }, true), got = []; await finish(s.send([], 0, (t) => { looked++; return isGood(t) }).then((t) => got.push(t))); await advance(40); assert.deepEqual(got, ['second']); assert.equal(looked, 1); assert.equal(s.calls.length, 2) },
  async 'both main calls slow: the backup is asked early and used late'() {
    const s = stand({ main: [], backup: [[3, 'spare']] }); assert.equal(await finish(s.send([], 0, isGood)), 'spare'); assert.equal(s.who(), 'main,main,backup'); assert(s.calls[2].at >= 17.9); assert(s.seconds() >= 27.9, 'the main model had its time'); assert(s.calls.slice(0, 2).every((c) => c.stopped)) },
  async 'the main model beats a backup that was quicker'() { const s = stand({ main: [[25, 'main']], backup: [[2, 'spare']] }); assert.equal(await finish(s.send([], 0, isGood)), 'main') },
  async 'main busy or broken: the backup at once, and for the rest of the question'() {
    for (const kind of ['busy', 'error', 'timeout']) { const s = stand({ main: [[1, trouble(kind)]], backup: [[2, 'bad'], [2, 'fixed']] }); assert.equal(await finish(s.send([], 0, isGood)), 'bad'); assert(s.seconds() < 10); assert.equal(await finish(s.send([], 1, isGood)), 'fixed'); assert.equal(s.who(), 'main,backup,backup'); assert.deepEqual(s.told, [kind]) } },
  async 'main refused, or out of reach: nobody else is asked'() { for (const kind of ['key', 'money', 'offline']) { const s = stand({ main: [[1, trouble(kind)]] }); await finish(assert.rejects(s.send([], 0, isGood), (e) => e.kind === kind)); await advance(25); assert.equal(s.who(), 'main') } },
  async 'all fail: said once, with the last trouble'() {
    const s = stand({ main: [[70, trouble('timeout')], [60, trouble('timeout')]], backup: [[52, trouble('timeout')]] }); await finish(assert.rejects(s.send([], 0, isGood), (e) => e.kind === 'timeout')); assert.equal(s.calls.length, 3)
    const t = stand({ main: [[1, trouble('busy')]], backup: [[1, trouble('error')]] }); await finish(assert.rejects(t.send([], 0, isGood), (e) => e.kind === 'error')); assert.equal(t.calls.length, 2) },
  async 'an answer to correct: taken at once when nothing else is running'() { const s = stand({ main: [[5, 'bad'], [3, 'fixed']] }); assert.equal(await finish(s.send(['a'], 0, isGood)), 'bad'); assert(s.seconds() < 10); assert.equal(await finish(s.send(['b'], 1, isGood)), 'fixed'); assert.deepEqual(s.calls.map((c) => c.messages[0]), ['a', 'b']) },
  async 'an answer to correct waits a moment for a better one on its way'() {
    const s = stand({ main: [[12, 'bad'], [4, 'good']] }); assert.equal(await finish(s.send([], 0, isGood)), 'good'); const t = stand({ main: [[12, 'bad'], [40, 'good']] }); assert.equal(await finish(t.send([], 0, isGood)), 'bad'); assert(t.seconds() < 22)
    const u = stand({ main: [[21, 'bad']], backup: [[1, 'spare']] }); assert.equal(await finish(u.send([], 0, isGood)), 'spare', 'a passing backup beats a main answer that fails') },
  async 'never more calls than allowed'() {
    const s = stand({ main: [[29, 'bad'], [29, 'bad'], [29, 'bad'], [29, 'bad']], backup: [[30, 'bad'], [30, 'bad'], [30, 'bad']] }); for (const k of [0, 1, 2]) await finish(s.send([], k, isGood)); assert(s.calls.length <= MOST_CALLS, s.who())
    const t = stand({ main: [[21, 'bad'], null, [1, trouble('busy')]], backup: [[30, 'bad'], [2, 'bad'], [2, 'bad']] }); await finish(t.send([], 0, isGood)); await finish(t.send([], 1, isGood)); await finish(assert.rejects(t.send([], 2, isGood), (e) => e.kind === 'busy')); assert.equal(t.calls.length, MOST_CALLS) },
  async 'a check that breaks does not leave the question hanging'() { const s = stand({ main: [[1, 'one']] }); assert.equal(await finish(s.send([], 0, () => { throw new Error('x') })), 'one') },

  // ---------- whole questions, judged by core.js ----------
  async 'a whole question: one answer, one set of changes, and it passes the same checks'() {
    const living = room('Living room'), sofa = living.items.find((i) => i.type === 'sofa'), swap = (sku) => json({ reply: 'Swapped.', changes: [{ do: 'swap', id: sofa.id, sku, why: 'x' }], cannot: [] }), ask = (send) => Ask.ask({ room: living, request: 'a new sofa', budget: 5000, catalog, send })
    const s = stand({ main: [[14, swap('SF-101')], [2, swap('SF-104')]] }, true), out = await finish(ask(s.send)); await advance(20); assert.deepEqual(out.changes.map((c) => c.sku), ['SF-104']); assert.equal(out.tries, 1); assert.deepEqual(C.check(out.room, { baseline: C.normalise(living), budget: 5000 }), [])
    // the first to come names a piece that does not exist; the second passes and is used without another round
    const t = stand({ main: [[12, swap('SF-999')], [4, swap('SF-104')]] }), good = await finish(ask(t.send)); assert.deepEqual([good.changes.map((c) => c.sku), good.refused, good.tries, t.calls.length], [['SF-104'], [], 1, 2])
    // nothing better on its way: it goes back to be corrected, as before
    const u = stand({ main: [[3, swap('SF-999')], [3, swap('SF-104')]] }), fixed = await finish(ask(u.send)); assert.deepEqual([fixed.changes.map((c) => c.sku), fixed.tries, u.calls.length], [['SF-104'], 2, 2]); assert(u.calls[1].messages.at(-1).content.includes('SF-999')) },
}
try {
  for (const [name, f] of Object.entries(tests)) { try { await f() } catch (e) { e.message = `${name}: ${e.message}`; throw e } }
} finally { mock.timers.reset() }
console.log(`relay: ${Object.keys(tests).length} cases of slow, failing and late AI calls`)
