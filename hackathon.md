# Hackathon log

- **Project:** HouseOS
- **Event:** Build Break
- **What it does:** Know if furniture fits before you buy it. Paste a shop link and HouseOS reads the size, places the piece in a shared 3D house, and explains whether it fits or what is in the way. If it cannot find a size, it asks you.
- **Live app:** https://determined-okapi-225.convex.site/?showroom
- **Repo:** https://github.com/thomasnguyen/houseos
- **Frontend:** Convex static hosting
- **Convex deployment:** https://determined-okapi-225.convex.cloud
- **Components:** @convex-dev/rate-limiter, @convex-dev/static-hosting
- **Partner stack:** convex, firecrawl, assemblyai, sentry
- **Convex features:** schema, tables, indexes, queries, mutations, actions, HTTP actions, crons, scheduled functions, realtime queries, registered components
- **Auth:** none; a house is opened by a random link, one that can edit or one that can only look
- **AI models:** @cf/openai/gpt-oss-120b behind Ask, with @cf/meta/llama-4-scout-17b-16e-instruct as backup, both on Cloudflare Workers AI through our own proxy; assemblyai-stt-3-7-realtime-agent (speech to text)
- **Started:** 2026-12-22T09:48:47Z
- **Last updated:** 2026-12-25T02:12:48Z

## What we have demonstrated

- **Collaboration:** a chair moved in one live window moved in the other. Saves are versioned; browser and Convex share the fit check (`web/core.js`, `convex/rooms.ts`, `docs/live-runs.md`).
- **Phone test:** the builder reports that another person tried the live app on a phone: pasting a furniture link, moving an item and asking for green walls by voice all worked. We have no direct notes from that person (`docs/live-runs.md`).
- **Real shop pages:** eight new links were selected before the test; an agent checked the shop pages separately before the app read them. Sizes were right on the six pages that could be checked. One of those had a wrong price, one page was gone and one answer could not be checked. The price fix has not been retested end to end (`docs/fresh-links.md`).

## How it works

1. **Start from a house.** Use the sample, enter width, length, ceiling height and one door, or open a scan (`web/start.js`).
2. **Paste a shop link.** The server reads name, price and size; if size is unclear, the app asks (`web/link.js`, `convex/products.ts`).
3. **Get an answer.** One file, `web/core.js`, decides what fits: walls, doorways, a clear way through, other furniture, and the ceiling if it was measured. The browser runs it while you drag; the server runs the same file again before it saves.
4. **Change the room by asking**, typed or spoken. The AI only proposes. Every change it names goes through the same check, and what doesn't fit is sent back to it, three rounds at most (`ask.js`, `convex/asks.ts`).
5. **Share it.** Everyone on the link sees each move, and who is there (`web/live.js`, `web/share.js`).

## Partner evidence

- **Convex:** the backend and the hosting. Rooms have versions; stale saves are refused (`convex/rooms.ts`). Pages subscribe to the house, people, links and answers. Reading a page or asking AI schedules an action; the result arrives through a subscription. Saved prices and sizes use our records; crons clear stale people and answers. Paid services have per-house, hourly and daily limits (`convex/utils/limits.ts`). `test/access.test.mjs` lists every public function and fails when a new one isn't marked for editing or looking; ten refuse the view-only link.
- **Firecrawl:** one scrape call per link, from a scheduled action. Plain code, not a model, picks the name, price and size out of the page's text (`convex/firecrawl.ts`, `convex/page.ts`, `convex/utils/find.ts`, `convex/utils/sizes.ts`). The three example links are read live the same way, once a day for the whole site, in 2 to 4 seconds on 2026-12-24 (`convex/utils/readings.ts`). Results of 16 links chosen beforehand are under Known limits.
- **AssemblyAI:** speaking to Ask. A Convex action makes a token that must be used within a minute, and the browser streams the microphone to the realtime API; the request sends itself when you stop talking (`convex/assemblyai.ts`, `convex/voice.ts`, `web/voice.js`). On 2026-12-24 the builder said "Make the walls green" into a real microphone on the live site and reported that it was heard right and the walls changed (`docs/live-runs.md`).
- **Sentry:** errors from visitors' browsers. Each report is rebuilt from a short list of allowed fields before it leaves, so links, names and requests stay out (`web/errors.js`, `convex/status.ts`). On 2026-12-24 a test error from the live site was accepted; the outgoing request contained no IP field and did not ask Sentry to infer one. We have not checked what Sentry stores (`tools/check-live-sentry.mjs`, `docs/live-runs.md`).
- **Not a partner, the model behind Ask:** when a call is slow a second one starts beside it, then the backup model; the first answer that passes the checks is used and the rest are stopped (`convex/model.ts`, `convex/utils/relay.ts`). Over the same 12 live requests the slowest answer went from 49 to 29 seconds, with a median of 9.

**Tests:** `npm test` covers fit, page reading, access and AI failures. The production separating-axis overlap check agreed with independent polygon clipping on 20,000 seeded pairs; this checks geometry, not real rooms (`test/geometry.test.cjs`). On 24 December `npm run test:convex` checked live updates, stale saves, fit, view-only access and limits on local Convex, with partner stand-ins, including revocation of an existing view subscription (`tools/play-convex.mjs`). WebKit passed local mouse, mocked shop-link and sharing checks at desktop and phone viewport sizes, not on a device (`tools/check-webkit.mjs`). Axe found no automatic WCAG 2.1 A/AA violations in 24 states; keyboard Enter and Escape move and restore focus for Ask, link and Share. Contrast and ARIA need manual review (`docs/accessibility.md`).

## Known limits

- **Link reading is imperfect; the samples are small.** On 23 December, 8 held-out links: 5 right, 2 asked for size, 1 wrong. On 24 December, 8 new ones: sizes right on 6 checkable pages, one page gone, one unchecked; one price was for two chairs, not one. An agent checked pages; the builder (not independent) rechecked with answers visible, reported numbers matched, but the two-chair price is wrong. Both faults were fixed afterwards; neither set was rerun, and three short real-page excerpts now pass locally, including the set-price case; no Firecrawl retest (`docs/links.md`, `docs/fresh-links.md`).
- **An example link can show a saved reading** of 2026-12-23 when its page can't be read. The card says so. That has only been tried locally.
- **Fit is worked out from boxes.** A piece is drawn as our nearest 3D model at the real size. The app doesn't know the front door or the stairs. A typed-in room has no windows or furniture, and a scanned room's ceiling height isn't checked.
- **Ask can be slow or weak.** Before the change above, 11 live requests took 4 to 58 seconds and two answers were weak, as read by an agent (`docs/live-runs.md`).
- **No accounts.** Anyone with the edit link can change the house; that link cannot be revoked. Any editor can replace the view-only link (local tests, not deployed); old viewers keep what they saw.
- **The separate iPhone scanner** builds unsigned for iOS devices, but has only run in a simulator. Eleven unit and three UI checks passed, including scan handoff; the real-scan test was skipped. An Apple-scanned home opens correctly. The landing film is an illustration; built-in catalog products and prices are made up. Shop links use page data or your input (`docs/FAKED.md`).
- **Phone evidence is reported.** The builder also reported a successful iPhone 16 Pro voice test. For the other test, we have no direct notes, phone model, browser, test date or shop link; Android is unconfirmed (`docs/live-runs.md`).

## Log

Dates are UTC. The public repo was created on 24 December and moved from a
private repo; dates were retained, private notes and photos removed, messages
rewritten and two commits split. Timestamps are not independent proof
(`docs/progress.md`).

### 2026-12-22 - d296d8f
The early commits already held a working version, before any Convex: a room editor
with a fit check, a scan file format, a makeover planner and an iPhone scanner
(`web/core.js`, `server.js`, `ios/`). By this commit it had our own 3D models: 35 pieces,
kitchens, baths and stairs (`web/models/`).

### 2026-12-22 - aeb6242
The first screen became a lit two-floor house at night (`web/house.js`). Ask
moved to the server. The chosen model made the right change on all 12 test
requests, one too slowly for the app; that mixes two versions of the
instructions, and no person checked it (`docs/ai-results.md`).

### 2026-12-22 - 70b59df
Furniture can be moved, turned, locked and swapped, with undo, and a bad spot is
refused with the reason (`web/arrange.js`). An opened scan builds itself room by
room (`web/build.js`).

### 2026-12-23 - 91275e5
A new interface: one bar at the bottom, no side panel (`web/dock.js`). Ask
changes the room in front of you, with one undo for the whole answer
(`web/lamp.js`).

### 2026-12-23 - 7b0b946
A landing page whose film follows the scroll and leads into the showroom without
a jump (`web/landing/film.js`, `web/landing/page.js`). Sound came next, silent
until a tap (`web/sound.js`).

### 2026-12-24 - d57bd56
Convex and the partners: shop links, shared houses, Ask by typing or voice, and
cleaned error reports, tested on a local Convex with stand-ins for the partners
(`tools/play-convex.mjs`). Hedra was planned too, and dropped before it ever ran
because it asks for $20 up front.

### 2026-12-24 - 38920cb
First live runs. Twenty shop links, chosen before the app had read any, went
through Firecrawl (`test/links/links.json`). Reading adverts as the product
turned up and was fixed. Sentry's first report asked it to note the visitor's
internet address; that was fixed too (`docs/live-runs.md`).

### 2026-12-24 - 87c90df
The same page could read differently each time: of three fresh readings, one was
right and two asked for the size. A language model had been choosing the lines.
Plain code now does (`convex/utils/find.ts`), and eight repeat readings of three
used links were right, which is no new accuracy score.

### 2026-12-24 - efe5d68
Put online, backend and site both on Convex (`tools/make-public.mjs`). A chair
moved in one window moved in the other.

### 2026-12-24 - b5e9053
Ask's answer is carried in by up to five lit arrows, each named for its piece
(`web/hands.js`). A returning browser mixed old and new scripts; a later fix
gave each script an address based on its content (`63834b7`).

### 2026-12-24 - c093ef9
The backend was made easier to read, and what a browser may send is written down
in one place (`convex/utils/shapes.ts`). Three faults found on the way were
fixed: a house wider than 100 m was let in, failed links could fill a house for
good, and a large crowd that left was cleared only 500 at a time.

### 2026-12-24 - a141e52
A view-only link beside the one that edits (`convex/utils/access.ts`). On the
live site five forged calls with it were refused, and an edit showed up for the
viewer.

### 2026-12-24 - d53c45d
A real eleven-room RoomPlan home, published by Apple, opens with its walls, doors
and furniture in place (`test/apple-home.json`). It exposed a hallway losing half
its floor and cabinets standing on the ground; both are fixed.

### 2026-12-24 - 55583e5
Ask stopped waiting 40 seconds on one slow call. Timing it live also showed "Add
a plant" being refused in 3 of 4 tries because of our own instructions; after the
fix 4 of 4 worked (`docs/live-runs.md`).

### 2026-12-24 - 666ef51
Type in your own room, with no scan. Tried on the live site at desktop and phone
sizes: the room came out as typed, the fit check
refused a shelf taller than the ceiling, and the shared link opened the same room.
