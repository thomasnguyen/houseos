// What a browser may send, and what may be stored (convex/utils/shapes.ts): good input passes, older shapes too, and bad input is refused.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as Shapes from '../convex/utils/shapes.ts';
import { wrongWith } from './validate.mjs';

const need = createRequire(import.meta.url);
const C = need('../web/core.js');
const Ask = need('../ask.js');
const { cases } = need('./ask-cases.js');
const json = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const copy = (value) => JSON.parse(JSON.stringify(value));
const passes = (shape, value, what) => assert.equal(wrongWith(Shapes[shape], value), null, what);
const fails = (shape, value, words) =>
  assert.match(wrongWith(Shapes[shape], value) ?? 'nothing wrong', words);

const catalog = C.loadCatalog(json('../web/catalog.json'));
const furnished = copy(
  C.furnish(C.load(json('../web/sample-scan.json')), json('../web/showroom.json'), catalog),
);
const allRooms = C.roomsOf(furnished);
const [room] = allRooms;
const sofa = C.asItem(catalog[0]);

// ---------- good houses ----------
passes('sentHouse', furnished, 'the furnished sample house');
for (const file of ['../web/sample-scan.json', './long-house.json', './one-room.json']) {
  passes('sentHouse', copy(C.load(json(file))), file);
}
passes(
  'sentHouse',
  {
    floors: [
      {
        rooms: [
          {
            poly: [
              [0, 0],
              [4, 0],
              [4, 4],
            ],
          },
        ],
      },
    ],
  },
  'the least a house can be',
);
{
  // An unknown field in a scan file never gets as far as the server: core.js leaves it out when the page opens the file
  const scan = copy(furnished);
  scan.madeBy = 'another app';
  C.roomsOf(scan)[0].ceiling = 'sloped';
  C.roomsOf(scan)[0].source = 7;
  passes('sentHouse', copy(C.load(scan)));
}
{
  const older = copy(furnished);
  for (const r of C.roomsOf(older)) {
    delete r.fittings;
    delete r.wall;
    r.openings.forEach((o) => (o.edge = String(o.edge)));
    r.items.forEach((i) => delete i.color);
  }
  passes('sentHouse', older, 'an older house, with fields missing and wall numbers as text');
}
{
  // core.js notes which rooms of a scan it couldn't use
  const halfRead = copy(furnished);
  C.roomsOf(halfRead)[0].poly = [];
  const loaded = copy(C.load(halfRead));
  assert.equal(loaded.skipped, 1);
  passes('sentHouse', loaded);
}

// ---------- bad houses ----------
const spoil = (change) => {
  const house = copy(furnished);
  change(
    house,
    C.roomsOf(house).find((r) => r.items.length && r.openings.length && r.fittings.length),
  );
  return house;
};
fails('sentHouse', null, /not an object/);
fails('sentHouse', 'a house', /not an object/);
fails('sentHouse', {}, /floors is missing/);
fails('sentHouse', { floors: [{}] }, /rooms is missing/);
fails(
  'sentHouse',
  spoil((h) => (h.owner = 'me')),
  /owner is not known/,
);
fails(
  'sentHouse',
  spoil((h, r) => (r.items[0].x = '1')),
  /x is not a number/,
);
fails(
  'sentHouse',
  spoil((h, r) => (r.items[0].script = 'x')),
  /script is not known/,
);
fails(
  'sentHouse',
  spoil((h, r) => (r.items = { length: 1 })),
  /items is not a list/,
);
fails(
  'sentHouse',
  spoil((h, r) => (r.items[0] = null)),
  /not an object/,
);
fails(
  'sentHouse',
  spoil((h, r) => (r.poly[0] = ['0', 0])),
  /poly.* is not a number/,
);
fails(
  'sentHouse',
  spoil((h, r) => (r.openings[0].width = null)),
  /width is not a number/,
);
fails(
  'sentHouse',
  spoil((h, r) => (r.fittings[0].power = 'full')),
  /power is not a number/,
);

// ---------- a new house, as the server cleans it (convex/utils/clean.ts) ----------
{
  const { build } = await import('esbuild');
  const entryPoints = [new URL('../convex/utils/clean.ts', import.meta.url).pathname];
  const { outputFiles } = await build({ entryPoints, bundle: true, format: 'esm', write: false });
  const { cleanHouse } = await import('data:text/javascript,' + encodeURIComponent(outputFiles[0].text));
  assert.equal(C.roomsOf(cleanHouse(furnished)).length, allRooms.length);

  const wide = (metres) => ({
    floors: [
      {
        rooms: [
          {
            poly: [
              [0, 0],
              [metres, 0],
              [metres, 4],
              [0, 4],
            ],
          },
        ],
      },
    ],
  });
  passes('sentHouse', wide(5000), 'its shape is fine');
  assert.doesNotThrow(() => cleanHouse(wide(99)));
  assert.throws(() => cleanHouse(wide(101)), /too big to share/, 'one room 101 m long');
  const [near, far] = [0, 5000].map((x) => ({
    poly: [
      [x, 0],
      [x + 4, 0],
      [x + 4, 4],
      [x, 4],
    ],
  }));
  assert.throws(
    () => cleanHouse({ floors: [{ rooms: [near, far] }] }),
    /too big to share/,
    'two rooms far apart',
  );
}

// ---------- one piece ----------
const waiting = { ...sofa, mine: { item: sofa, at: null } };
passes('sentPiece', waiting, 'with the person’s own piece kept behind it');
passes('storedPiece', waiting);
passes('sentPiece', { id: 'a' });
fails('storedPiece', { id: 'a' }, /is missing/);
fails(
  'sentPiece',
  { ...sofa, mine: { item: { ...sofa, mine: waiting.mine }, at: null } },
  /mine is not known/,
);
fails('sentPiece', { ...sofa, locked: 'no' }, /locked is not a boolean/);
fails('sentFitting', { ...room.fittings[0], price: 5 }, /price is not known/);

// ---------- what the tables hold ----------
for (const r of allRooms) {
  r.items.forEach((i) => passes('storedPiece', i));
  r.fittings.forEach((f) => passes('storedFitting', f));
  r.openings.forEach((o) => passes('storedOpening', o));
}

// ---------- answers from Ask ----------
// Every saved conversation, played through ask.js, gives an answer that fits. asks.finish would turn any other into "The AI had a problem".
let answers = 0;
for (const [model, saved] of Object.entries(json('./ask-replies.json'))) {
  for (const { name, room, request, selected, budget } of cases) {
    if (!saved[name]) continue;
    const texts = saved[name].replies.map((r) => r.text);
    let k = 0;
    const send = async () => texts[Math.min(k++, texts.length - 1)];
    const answer = await Ask.ask({ room, request, selected, budget, catalog, send }).catch(() => null); // nothing readable was said
    if (!answer) continue;
    passes('askAnswer', copy({ ...answer, seconds: 1.5 }), `${model}: ${name}`);
    fails('askAnswer', copy({ ...answer, seconds: 1.5, status: 'maybe' }), /status is not/);
    answers++;
  }
}
assert(answers >= 20, `${answers} answers looked at`);

console.log(`shapes: all good, ${answers} saved answers among them`);
