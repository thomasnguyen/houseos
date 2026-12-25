# Hackathon log

- **Project:** HouseOS
- **Event:** Build Break
- **What it does:** Shopping photos cannot tell you whether a sofa will block your doorway. Paste a shop link and HouseOS reads the real size, stands the piece in your 3D room, and says yes, or no and why. Share the house and everyone sees each move live. Ask for a redesign by typing or speaking, and only changes that fit are saved.
- **Live app:** https://determined-okapi-225.convex.site/?showroom
- **Repo:** https://github.com/thomasnguyen/houseos
- **Frontend:** Convex static hosting (`@convex-dev/static-hosting`), same address as the live app
- **Convex deployment:** https://determined-okapi-225.convex.cloud
- **Components:** @convex-dev/static-hosting, @convex-dev/rate-limiter
- **Partner stack:** convex, firecrawl, assemblyai, sentry
- **Convex features:** schema, indexes, queries, mutations, actions, internal functions, HTTP actions, crons, scheduled functions, realtime subscriptions, components
- **Auth:** none; a house opens with a random edit link or a view-only link
- **AI models:** assemblyai-stt-3-7-realtime-agent (AssemblyAI streaming), gpt-oss-120b with llama-4-scout as backup (Cloudflare Workers AI)
- **Started:** 2026-12-22T09:48:47Z
- **Last updated:** 2026-12-25T06:00:30Z

## Partner evidence

- **Convex, the whole product runs on it:** backend, hosting and every live screen. A house is split into rooms, so two people editing two rooms never collide; each save carries a version, and a stale one is refused. **The same fit engine runs in the browser while you drag and again inside the Convex mutation before anything is saved**, so a forged request can't put a sofa through a wall (`convex/rooms.ts`, `convex/core.ts`, `web/core.js`). Houses, people, links and answers are realtime subscriptions. Shop pages and AI requests are scheduled actions whose results arrive by subscription, and a page being read for one house answers every other house waiting on it (`convex/utils/readings.ts`). Crons clear people who left every 30 seconds and old answers after a day. The rate-limiter component holds 13 limits: each paid service has one per house, one per hour and one per day (`convex/utils/limits.ts`). Every public function is marked look or edit, and 13 refuse a view-only link (`test/access.test.mjs`)
- **Firecrawl, from a shop link to a real object in the room:** one scrape per link, and a page read in the last day is reused at no cost. Plain code, not a model, finds the name, price and size in the page's own words, so the same page text always gives the same answer (`convex/firecrawl.ts`, `convex/page.ts`, `convex/utils/find.ts`, `convex/utils/sizes.ts`). It tells the product from the adverts, a chair from a set of two, and a sale price from a range, and asks when three numbers have no names. On the live site IKEA, Article and Crate & Barrel links were read in 2.4 to 3.8 seconds
- **AssemblyAI, redesign a room by talking:** a Convex action makes a token that opens speech to text only, must be used within a minute and ends after one, so the key never leaves the server. The browser streams the microphone straight to AssemblyAI, a finished sentence sends itself, and the walls change in front of you (`convex/assemblyai.ts`, `convex/voice.ts`, `web/voice.js`)
- **Sentry, errors without the person in them:** each report is rebuilt from a short list of allowed fields, and house links, requests, shop links, ids and email addresses are cut out before it leaves. Testing it live caught the library asking for the visitor's IP address even with `sendDefaultPii` off; that is fixed, and a live report was then accepted with no IP field (`web/errors.js`, `tools/check-live-sentry.mjs`)

## Log

### 2026-12-22 - 07b9167 to 48fcb72

Built the core: a room file format, one deterministic check of what fits (walls, doors, paths, other furniture), a floor plan and 3D editor, and an iPhone RoomPlan scanner app (`web/core.js`, `ios/`).

### 2026-12-22 - 0948f62 to d296d8f

Made our own 3D furniture in code: 35 catalog pieces, plus kitchens, baths and stairs (`web/models/`, `test/models.test.mjs`).

### 2026-12-22 - 0416560 to d8c99e4

Ask: the AI proposes, the fit check decides. Every change it names is checked, and what doesn't fit goes back to it with the reason, three rounds at most (`ask.js`). The chosen model made the right change on 12 of 12 test requests across two versions of the instructions, one of them too slowly for the app, against 10 of 12 for the runner-up, which became the backup (`docs/ai-results.md`).

### 2026-12-22 - 75bb5c6 to 0422aa4

The first screen became a lit two-floor house you can walk through. Pieces move, turn, lock and swap with undo, and a bad spot is refused with the reason (`web/arrange.js`). An opened scan builds itself room by room (`web/build.js`).

### 2026-12-23 - 6b37b18 to 91275e5

Replaced the side panel with one dock at the bottom. An answer from Ask changes the room in front of you, with one undo for all of it (`web/dock.js`, `web/lamp.js`).

### 2026-12-23 - 2404cc4 to 2d120ec

A landing film where the scroll turns a scan into the house, and sound that is recorded or made in code, tested on what reaches the speakers (`web/landing/film.js`, `web/sound.js`).

### 2026-12-24 - 62fd233 to d57bd56

Moved the backend to Convex: houses saved room by room, who else is here, shop links, voice, and scrubbed error reports. A test runs it all on a real local Convex, two windows in one house (`tools/play-convex.mjs`).

### 2026-12-24 - 571b0ae to 87c90df

Ran 20 real shop links chosen before the app had read any. Fixed from it: adverts read as the product, and answers that changed between readings. Plain code replaced the model that picked the lines, and eight repeat readings then all came out right (`convex/utils/find.ts`, `docs/links.md`).

### 2026-12-24 - efe5d68

Put it online: site and backend both on Convex. A chair moved in one live window moved in the other.

### 2026-12-24 - 2c69262 to b5e9053

Speech sends itself when the sentence ends, with a moment to stop it. Up to five lit helpers carry Ask's changes into the room, each named for its piece (`web/hands.js`).

### 2026-12-24 - ba4141b to c093ef9

Reviewed the whole backend and wrote down every shape a browser may send in one file (`convex/utils/shapes.ts`). Three faults found on the way are fixed: oversized houses, failed links filling a house, and slow clearing of large crowds.

### 2026-12-24 - 699763c to df14b54

Read eight new shop links picked in advance: sizes were right on all 6 pages we could check. One price was for a set of two chairs; set prices are now left out, tested on the page's text but not yet on a live reading (`convex/utils/main.ts`, `docs/fresh-links.md`).

### 2026-12-24 - 1be9aef to a141e52

A view-only link beside the edit link. On the live site five forged edits with it were refused, and an edit showed up for the viewer at once (`convex/utils/access.ts`).

### 2026-12-24 - 7be23b8 to d53c45d

A real eleven-room home scanned with Apple RoomPlan opens with its walls, doors and furniture in place. It exposed a hallway losing half its floor and wall cabinets standing on the ground; both are fixed (`test/apple-home.json`).

### 2026-12-24 - 55583e5 to 311ece0

Made Ask's slow answers faster: a slow call gets a second one beside it, and the first answer that passes the checks wins. On the same 12 live requests the slowest went from 49 to 29 seconds, with a median of 9 (`convex/utils/relay.ts`).

### 2026-12-24 - 666ef51 to 2c50819

Type in your own room, with measured doors and ceiling, and no scan. On the live site a shelf taller than the ceiling was refused (`web/start.js`).

### 2026-12-25 - a4225ab

The builder opened the live site on an iPhone 16 Pro and asked by voice for green walls, and the walls turned green (`docs/live-runs.md`).

### 2026-12-25 - 23c0c06 to 87ea073

Checked the overlap maths against an independent polygon library: 20,000 of 20,000 seeded pairs agree (`test/geometry.test.cjs`). axe's automatic checks found no WCAG 2.1 A or AA violation in 28 screen states at desktop and phone size, and keyboard focus now returns after sharing (`tools/check-accessibility.mjs`).

### 2026-12-25 - 370b976 to a9050a3

Links can be replaced. On the live site an open viewer lost access the moment the link was replaced (`tools/check-live-sharing.mjs`). The main flows also pass locally in WebKit, the engine behind Safari, with stand-in partners (`tools/check-webkit.mjs`).

### 2026-12-25 - 0109c9a to fc773e6

GitHub runs the core tests and the iPhone app's simulator tests. 10,000 generated sizes and prices guard the page reader (`.github/workflows/checks.yml`, `test/sizes-generated.test.mjs`).

### 2026-12-25 - 00a0273 to 688a059

The price reader would rather say nothing than guess: negative amounts, mixed currencies, ranges and sets are left blank, and a total says when a price is missing (`convex/utils/prices.ts`).

### 2026-12-25 - 74cd9b2 to 1bf1eae

Spending limits in US dollars, typed or spoken, are enforced; foreign currencies are refused instead of being read as dollars. Edit links can be replaced too: on the live site the old link stopped working, the new one saved a change, and the viewer received it (`tools/check-live-edit-link.mjs`).

### 2026-12-25 - 0874e89 to 2130c84

A ceiling height syncs to everyone, and the live server refused a 2.5 m shelf under a 2.4 m ceiling. A repeatable live test speaks "Make the walls green" in a generated voice, and checks the words, the answer and the green wall saved in Convex (`tools/check-live-voice.mjs`).

## Limits

- Shop pages vary. An earlier set of eight held-out links gave 5 right, 2 that asked for the size and 1 wrong. When unsure, the app asks.
- The iPhone scanner has run in a simulator, not yet on a phone. The sample catalog and its prices are made up; pasted links are real.
- Built from 22 December in a private repo; the public one was made from it on 24 December. Private notes and photos were removed, commit messages reworded and two commits split. Author dates were kept, and `docs/build-journal.md` ties each step to its commits.
