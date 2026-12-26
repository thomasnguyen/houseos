# Detailed build journal

Dates are UTC. The public repo was created on 24 December from a private repo.
Author dates were retained, private notes and photos removed, messages rewritten,
and two commits split (`docs/progress.md`).

### 2026-12-22 - d296d8f
The early commits already held a working version, before any Convex: a room editor
with a fit check, a scan file format, a makeover planner and an iPhone scanner
(`web/core.js`, `server.js`, `ios/`). By this commit it had our own 3D models: 35 pieces,
kitchens, baths and stairs (`web/models/`).

### 2026-12-22 - aeb6242
The first screen became a lit house; Ask moved to the server. The model made
the right change on 12 test requests, one slowly; two instruction versions were
mixed and no person checked it (`docs/ai-results.md`).

### 2026-12-22 - 70b59df
Furniture can be moved, turned, locked and swapped, with undo, and a bad spot is
refused with the reason (`web/arrange.js`). An opened scan builds itself room by
room (`web/build.js`).

### 2026-12-23 - 91275e5
A new interface: one bar at the bottom, no side panel (`web/dock.js`). Ask
changes the room in front of you, with one undo for the whole answer
(`web/lamp.js`).

### 2026-12-23 - 7b0b946
The landing film follows the scroll into the showroom; sound waits for a tap
(`web/landing/film.js`, `web/sound.js`).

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

### 2026-12-26 - Hedra, after all
Ask moved to GLM-5.3 on Hedra (`convex/hedra.ts`). It was planned on 23 December and
dropped then for its price: a prepaid wallet of $20. The model on Cloudflare stays
as the backup, at another company, so one being down no longer stops Ask. The same
ten live requests went from a middle time of 7 seconds to 2.3 (`docs/live-runs.md`).
