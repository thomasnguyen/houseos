// Who may do what with which link. Runs every public function of convex/ on a small made-up database, with the link that can edit and with the
// view-only one. test/functions.mjs says what each may do; this fails when a function is missing there.
import assert from 'node:assert';
import { mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { getFunctionName } from 'convex/server';
import { LOOK_ONLY, PUBLIC, ROUTES, isRefused } from './functions.mjs';
import { wrongWith } from './validate.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const need = createRequire(import.meta.url);
const C = need('../web/core.js');
const json = (file) => JSON.parse(readFileSync(path.join(ROOT, file), 'utf8'));
const copy = (value) => JSON.parse(JSON.stringify(value));

process.env.FIRECRAWL_API_KEY = process.env.ASSEMBLYAI_API_KEY = process.env.AI_PROXY_TOKEN = 'made-up';
process.env.AI_PROXY_URL = 'https://proxy.invalid/';
process.env.SUPERMEMORY_API_KEY = 'made-up';
process.env.WORKOS_CLIENT_ID = 'client_made_up';
let fetched = 0;
console.warn = () => {}; // the server's own log lines
globalThis.fetch = async () => {
  fetched++;
  throw new Error('no partner is asked in this test');
};

// ---------- the functions, as Convex would find them: anything exported from any file in convex/ ----------
const files = readdirSync(path.join(ROOT, 'convex'), { recursive: true })
  .map(String)
  .filter((f) => /\.ts$/.test(f) && !/\.d\.ts$|^_generated|\.config\.ts$/.test(f));
const out = mkdtempSync(path.join(tmpdir(), 'houseos-access-'));
process.on('exit', () => rmSync(out, { recursive: true, force: true }));
symlinkSync(path.join(ROOT, 'node_modules'), path.join(out, 'node_modules'));
await build({
  entryPoints: files.map((f) => path.join(ROOT, 'convex', f)),
  outbase: path.join(ROOT, 'convex'),
  outdir: out,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  external: ['convex', 'convex/*', '@convex-dev/*'],
  logLevel: 'error',
});
const functions = {};
let routes = [];
for (const file of files) {
  const name = file.replace(/\.ts$/, '');
  const all = await import(pathToFileURL(path.join(out, name + '.mjs')));
  for (const [key, f] of Object.entries(all))
    if (f?.isPublic || f?.isInternal) functions[`${name}.${key}`] = f;
  if (name === 'http') routes = all.default.getRoutes().map(([where, method]) => `${method} ${where}`);
}
const isPublic = (name) => !!functions[name].isPublic;

// ---------- the list is whole ----------
const found = Object.keys(functions).filter(isPublic).sort();
assert.deepEqual(
  found.filter((name) => !PUBLIC[name]),
  [],
  'Say in test/functions.mjs what a view-only link may do with these',
);
assert.deepEqual(Object.keys(PUBLIC).sort(), found, 'test/functions.mjs names a function that is not there');
assert.deepEqual(routes, ROUTES, 'Say in test/functions.mjs that this address takes no house’s link');
const takesALink = (name) => /"slug"/.test(functions[name].exportArgs());
for (const [name, { use }] of Object.entries(PUBLIC)) {
  assert(['look', 'edit', 'none'].includes(use), name);
  assert.equal(
    takesALink(name),
    use !== 'none',
    `${name}: "none" is for a function that takes no link, and only for that`,
  );
}

// ---------- a small database ----------
const EDIT = 'edit-link-keep-me-secret';
const VIEW = 'view-link-for-everybody1';
const OLD = 'edit-link-from-before-it';
const VISITOR = 'visitor-secret-of-ann';
const catalog = C.loadCatalog(json('web/catalog.json'));
const house = copy(C.furnish(C.load(json('web/sample-scan.json')), json('web/showroom.json'), catalog));
const room = C.roomsOf(house).find((r) => r.name === 'Living room');
const piece = room.items.find((i) => i.type === 'sofa');

function world() {
  const floors = house.floors.map(({ id, name }) => ({ id, name }));
  const { id: roomId, floor: ground, ...rest } = room;
  const roomRow = { ...rest, roomId, ground, floor: 0, order: 0, version: 1, first: room.items };
  const product = {
    ...{ url: 'https://www.shop.example.com/old', shop: 'shop.example.com', startedAt: 1, status: 'ready' },
    ...{ name: 'Sofa', type: 'sofa', price: 5, currency: 'USD', w: 1.8, d: 0.9, h: 0.8 },
    ...{ color: '#aaaaaa', sizeFrom: 'page' },
  };
  const person = { visitor: 'visitor-secret-of-ben', publicId: 'ben', name: 'Maple', colour: '#e07a5f' };
  const tables = {
    houses: [
      { _id: 'house1', slug: EDIT, viewSlug: VIEW, name: 'Home', floors },
      { _id: 'house2', slug: OLD, name: 'Old home', floors },
    ],
    rooms: [{ _id: 'room1', houseId: 'house1', ...roomRow }],
    presence: [{ _id: 'person1', houseId: 'house1', ...person, roomId: null, pieceId: null, seenAt: 1 }],
    products: [{ _id: 'product1', houseId: 'house1', ...product }],
    asks: [
      { _id: 'ask1', houseId: 'house1', roomId, status: 'ready', answer: { reply: 'A private answer' } },
    ],
  };
  tables.kept = [{ _id: 'kept1', userId: 'user_ann', houseId: 'house1', slug: EDIT }];
  const touched = []; // everything that was written, planned or counted
  const query = (table) => {
    let rows = tables[table];
    const compare = (test) => (field, value) => ((rows = rows.filter((r) => test(r[field], value))), range);
    const range = {
      eq: compare((a, b) => a === b),
      gt: compare((a, b) => a > b),
      lt: compare((a, b) => a < b),
    };
    const result = {
      withIndex: (_, narrow) => (narrow?.(range), result),
      order: () => result,
      filter: () => result,
      collect: async () => copy(rows),
      take: async (n) => copy(rows.slice(0, n)),
      first: async () => copy(rows[0] ?? null),
      unique: async () => (assert(rows.length < 2, table + ': more than one'), copy(rows[0] ?? null)),
    };
    return result;
  };
  const plan = (what) => async () => void touched.push(what);
  const patch = async (id, value) => {
    touched.push('patch');
    Object.assign(
      Object.values(tables)
        .flat()
        .find((r) => r._id === id),
      value,
    );
  };
  const insert = async (table, value) => {
    touched.push('insert');
    const _id = table + ' new';
    tables[table].push({ _id, ...value });
    return _id;
  };
  const run = async (ref, args) => {
    let name;
    try {
      name = getFunctionName(ref).replace(':', '.');
    } catch {
      name = '';
    }
    if (functions[name]) return functions[name]._handler(ctx, args);
    touched.push('a limit'); // the rate limiter, which is a component with tables of its own
    return { ok: true };
  };
  const ctx = {
    db: {
      query,
      get: async (id) =>
        copy(
          Object.values(tables)
            .flat()
            .find((r) => r._id === id) ?? null,
        ),
      normalizeId: (table, id) => (tables[table].some((r) => r._id === id) ? id : null),
      insert,
      patch,
      replace: plan('replace'),
      delete: plan('delete'),
    },
    scheduler: { runAfter: plan('plan'), runAt: plan('plan') },
    runQuery: run,
    runMutation: run,
    runAction: run,
  };
  return { ctx, touched, tables };
}

// One call, in a world of its own. An error is an answer too: it must not give anything away either.
async function call(name, slug, more = {}) {
  const { ctx, touched, tables } = world();
  const ids = { productId: 'product1', askId: 'ask1', version: 1 };
  const args = PUBLIC[name].args({ slug, visitor: VISITOR, house, room, piece, ...ids });
  Object.assign(args, more);
  const shape = argsOf(name);
  assert.equal(wrongWith(shape, copy(args)), null, name + ': the call itself must be right');
  fetched = 0;
  let answer;
  try {
    answer = await functions[name]._handler(ctx, args);
  } catch (e) {
    answer = { threw: String(e?.stack ?? e) };
  }
  return { answer, touched: [...touched, ...Array(fetched).fill('a partner')], tables };
}

// Convex exports a function's validator as JSON. This turns it into what validate.mjs reads.
function argsOf(name) {
  const read = ({ type, value }, optional) => {
    const more = optional ? { isOptional: 'optional' } : {};
    if (type === 'object') {
      const fields = Object.entries(value).map(([k, f]) => [k, read(f.fieldType, f.optional)]);
      return { kind: 'object', fields: Object.fromEntries(fields), ...more };
    }
    if (type === 'array') return { kind: 'array', element: read(value), ...more };
    if (type === 'union') return { kind: 'union', members: value.map((m) => read(m)), ...more };
    return { kind: type === 'number' ? 'float64' : type, value, ...more };
  };
  return read(JSON.parse(functions[name].exportArgs()));
}

// ---------- each function, with each link ----------
let edits = 0;
let looks = 0;
for (const [name, { use }] of Object.entries(PUBLIC)) {
  if (use === 'none') continue;
  const byView = await call(name, VIEW);
  const byEdit = await call(name, EDIT);
  assert(!isRefused(byEdit.answer), `${name} refuses the link that can edit`);

  const said = JSON.stringify(byView.answer);
  for (const secret of [EDIT, VISITOR, 'visitor-secret-of-ben']) {
    assert(!said.includes(secret), `${name} gives a viewer ${secret}`);
  }
  if (use === 'edit') {
    edits++;
    assert(
      isRefused(byView.answer),
      `${name} must refuse a view-only link. It answered ${said.slice(0, 300)}`,
    );
    assert.deepEqual(byView.touched, [], `${name} refused, but did something first`);
    assert(!said.includes('private answer'));
  } else {
    looks++;
    assert(
      !isRefused(byView.answer) && !byView.answer?.threw,
      `${name} must work with a view-only link: ${said}`,
    );
  }
}

// ---------- what a viewer does get ----------
{
  const [byView, byEdit] = [await call('houses.get', VIEW), await call('houses.get', EDIT)];
  assert.equal(byView.answer.canEdit, false);
  assert.equal(byEdit.answer.canEdit, true);
  assert.deepEqual({ ...byView.answer, canEdit: true }, byEdit.answer, 'the same house');
  assert(!JSON.stringify(byEdit.answer).includes(VIEW), 'nobody is handed a link they did not ask for');
}
{
  const { answer, tables } = await call('presence.beat', VIEW);
  const me = tables.presence.at(-1);
  assert.deepEqual(
    [answer.ok, answer.visitor, me.looking],
    [true, me.publicId, true],
    'listed as someone who looks',
  );
  const editor = (await call('presence.beat', EDIT)).tables.presence.at(-1);
  assert.equal(editor.looking, false);
}
// ---------- a name and a face ----------
{
  const beat = async (more) => (await call('presence.beat', EDIT, more)).tables.presence.at(-1);
  const given = await beat({});
  assert(given.name && given.name !== 'Maple' && given.face, 'nobody picked: a free name with a face');
  const mom = await beat({ name: '  Mom ', face: 'mom' });
  assert.deepEqual([mom.name, mom.face, mom.colour], ['Mom', 'mom', '#6fb98f'], 'the colour comes with the face');
  const odd = await beat({ name: 'A\u202e\n\u0000B' + 'x'.repeat(400), face: '../../secret' });
  assert.equal(odd.name, 'A B' + 'x'.repeat(17), 'one short line, nothing invisible');
  assert.equal(odd.face, given.face, 'a face we do not have is no face');
  assert.equal((await beat({ name: ' \u200b ' })).name, given.name, 'an empty name is no name');
}
// ---------- the houses in someone's account ----------
{
  const { ctx, tables, touched } = world();
  const run = (name, args) => functions[`accounts.${name}`]._handler(ctx, args);
  const names = async (userId) => (await run('keptBy', { userId })).map((h) => [h.name, h.slug]);
  assert.deepEqual(await names('user_ann'), [['Home', EDIT]]);
  assert.deepEqual(await names('user_ben'), [], 'nobody sees another person’s houses');
  assert.equal((await run('drop', { userId: 'user_ben', id: 'kept1' })).kind, 'missing', 'or takes one out');
  assert.deepEqual(touched, []);
  assert(isRefused(await run('add', { userId: 'user_ben', slug: VIEW })), 'a view-only link keeps nothing');
  assert.equal((await run('add', { userId: 'user_ben', slug: 'x'.repeat(24) })).kind, 'missing');
  assert((await run('add', { userId: 'user_ann', slug: EDIT })).ok);
  assert.equal(tables.kept.length, 1, 'kept twice is kept once');
  assert((await run('add', { userId: 'user_ben', slug: EDIT })).ok);
  assert.deepEqual(Object.keys(tables.kept.at(-1)).sort(), ['_id', 'houseId', 'slug', 'userId']);
  tables.houses[0].slug = 'the-link-was-replaced-now';
  assert.deepEqual(await names('user_ann'), [[null, null]], 'replacing a link shuts an account out as well');
  const { answer, touched: did } = await call('accounts.keep', EDIT, { token: 'nonsense' });
  assert.equal(answer.kind, 'account');
  assert.deepEqual(did, [], 'something that is no token asks nobody');
}
// ---------- what Ask remembers ----------
{
  const { ctx, tables } = world();
  const ask = (request) =>
    functions['asks.start']._handler(ctx, { slug: EDIT, roomId: room.id, request, visitor: VISITOR });
  const place = () => functions['memory.lookUp']._handler(ctx, { slug: EDIT });
  assert.deepEqual(await place(), { ok: true, namespace: null }, 'nothing was asked, so nobody is asked');
  assert((await ask('We have a cat')).ok);
  assert.equal(tables.asks.at(-1).memory, undefined, 'the first request has nothing to look up');
  assert((await ask('A new table')).ok);
  const { namespace } = await place();
  assert.equal(namespace, 'house-house1-0');
  assert(![EDIT, VIEW].some((s) => namespace.includes(s)), 'the link is not in the name');
  assert.equal(tables.asks.at(-1).memory, namespace);
  assert.equal((await functions['memory.startOver']._handler(ctx, { slug: EDIT })).namespace, namespace);
  assert((await functions['memory.isCurrent']._handler(ctx, { houseId: 'house1', namespace })) === false);
  assert.deepEqual(await place(), { ok: true, namespace: null });
  const { memory } = await functions['asks.material']._handler(ctx, { askId: tables.asks.at(-1)._id });
  assert.equal(memory, null, 'a request from before it was cleared no longer looks there');
}
// ---------- the view-only link itself ----------
{
  const { ctx } = world(), run = (name, slug) => functions[name]._handler(ctx, { slug });
  assert(isRefused(await run('houses.prepareEditLink', VIEW)));
  const pending = (await run('houses.prepareEditLink', EDIT)).editSlug;
  assert.equal((await run('houses.prepareEditLink', EDIT)).editSlug, pending, 'preparing again recovers the same link');
  assert.equal((await run('houses.get', pending)).pendingEdit, true);
  assert(!JSON.stringify(await run('houses.get', VIEW)).includes(pending), 'viewers never receive the new edit link');
  assert.equal((await run('houses.finishEditLink', EDIT)).kind, 'bad', 'the old link cannot finish');
  assert.equal((await run('houses.cancelEditLink', pending)).kind, 'bad', 'the new link cannot cancel');
  assert((await run('houses.cancelEditLink', EDIT)).ok);
  assert.equal(await run('houses.get', pending), null, 'cancelling revokes the pending link');
  const next = (await run('houses.prepareEditLink', EDIT)).editSlug;
  assert((await run('houses.finishEditLink', next)).ok);
  assert.equal(await run('houses.get', EDIT), null, 'finishing revokes the old edit link');
  assert.equal((await run('houses.get', next)).canEdit, true);
  assert.equal((await run('houses.get', VIEW)).canEdit, false, 'the view link remains valid');
  assert((await run('houses.finishEditLink', next)).ok, 'finishing is safe to retry');
}
{
  const given = await call('houses.viewLink', EDIT);
  assert.deepEqual(given.answer, { ok: true, viewSlug: VIEW }, 'the one it has');
  assert.deepEqual(given.touched, []);
  const old = await call('houses.viewLink', OLD);
  assert.match(old.answer.viewSlug, /^[\w-]{24}$/, 'a house saved before there were any gets one');
  assert.equal(old.tables.houses[1].viewSlug, old.answer.viewSlug, 'and keeps it');
  assert.equal(old.tables.houses[1].slug, OLD);
}
for (const nothing of ['', 'undefined', 'null', 'x'.repeat(24), 'x'.repeat(5000)]) {
  assert.equal(
    (await call('houses.get', nothing)).answer,
    null,
    'a house without a view-only link is not opened by an empty one',
  );
}
assert.match(LOOK_ONLY, /only for looking/);
console.log(
  `access: ${edits} functions refuse a view-only link, ${looks} work with one, and no other is public`,
);
