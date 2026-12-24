# Hackathon log

- **Project:** HouseOS
- **Event:** Build Break
- **What it does:** Paste a sofa link. See if it fits your house. HouseOS reads a furniture shop's page for the piece's size, stands it in a 3D house at that size, and says whether it fits or what is in the way; everyone on the house's link sees changes live.
- **Live app:** not deployed
- **Repo:** none
- **Frontend:** not deployed
- **Convex deployment:** not deployed
- **Components:** @convex-dev/rate-limiter, @convex-dev/static-hosting
- **Partner stack:** convex, firecrawl, assemblyai, sentry, hedra
- **Convex features:** schema, tables, indexes, queries, mutations, actions, HTTP actions, crons, scheduled functions, realtime queries, registered components
- **Auth:** none
- **AI models:** glm-5.3 (through Hedra, behind Ask); assemblyai-stt-3-7-realtime-agent (speech to text); without Convex, the local server's Ask can use @cf/openai/gpt-oss-120b, @cf/meta/llama-4-scout-17b-16e-instruct or claude-opus-5-6
- **Started:** 2026-12-22T09:48:47Z
- **Last updated:** 2026-12-24T01:26:30Z

## Partner evidence

- **Convex:** saves a house room by room, pushes every change to everyone on its link, shows who is there, and refuses a save that is out of date or doesn't fit. The fit check is `web/core.js`, the same file the browser runs, imported by `convex/core.ts`. Crons clear away people who left; the rate limiter caps every paid call per house and for the whole site (`convex/schema.ts`, `convex/rooms.ts`, `convex/products.ts`, `convex/presence.ts`, `convex/crons.ts`, `convex/convex.config.ts`, `web/live.js`). Run on a local Convex; not deployed (`tools/play-convex.mjs`).
- **Firecrawl:** reads a shop's page with one scrape call from a scheduled action. A size or price counts only if its words stand on the page; otherwise the person is asked (`convex/firecrawl.ts`, `convex/page.ts`, `convex/utils/quotes.ts`, `convex/utils/sizes.ts`). Wired, not yet run against the live service.
- **AssemblyAI:** speaking to Ask. A Convex action makes a token that must be used within a minute, and the browser streams the microphone to the realtime API (`convex/assemblyai.ts`, `convex/voice.ts`, `web/voice.js`). Wired, not yet run against the live service.
- **Sentry:** errors from visitors' browsers, started only when the backend holds `SENTRY_DSN`. Each report is rebuilt from a short list of fields before it leaves (`convex/status.ts`, `web/errors.js`, `tools/vendor.mjs`). Wired, not yet run against the live service.
- **Hedra:** the language model behind Ask, called from a scheduled action. It only suggests; `ask.js` and `web/core.js` throw out what doesn't fit and ask again, three tries at most (`convex/hedra.ts`, `convex/asks.ts`, `ask.js`). Wired, not yet run against the live service.

## Log

### 2026-12-22 - 3ba7eeb
Started from a first working version in the first commit: a room editor with a
fit check, a scan file format, a makeover planner, and an iPhone scanner that
has never been built or run (`web/core.js`, `server.js`, `ios/`). Then our own
3D models: a catalog of 35 pieces, plus kitchens, baths and stairs
(`web/models/`, `tools/make-models.mjs`). The catalog's names and prices are
made up. No Convex yet.

### 2026-12-22 - 4565dc9
The first screen became a lit two-floor house at night that you can walk
through room by room (`web/house.js`, `web/home.js`, `web/theme.js`). Ask moved
to the server, where `web/core.js` checks every change an AI suggests
(`ask.js`, `server.js`). On 12 test requests the chosen model made the right
change each time, one of them too slowly for the app. That mixes two versions
of the instructions, and no person checked it (`docs/ai-results.md`).

### 2026-12-22 - 0146b93
Furniture can be moved, turned, locked, swapped and undone in the house, and a
spot that doesn't work is refused with the reason (`web/arrange.js`). You can
open your own scan file and watch the house build itself from its rooms and
sizes (`web/build.js`, `web/start.js`).

### 2026-12-23 - 9590db2
A new interface: one bar at the bottom, no side panel (`web/dock.js`). Ask now
changes the room in front of you, one piece after another, with one undo for
the whole answer (`web/lamp.js`, `ask.js`). The app is called HouseOS.

### 2026-12-23 - 2329bb9
Ask got its own mark, a small hanging lamp (`web/lamp.js`). A landing page shows
how a scan becomes the house (`web/landing.html`, `web/landing/`). Its scan is
an illustration drawn from the sample file, and the page says so.

### 2026-12-23 - c300cc5
The landing page's film now follows the scroll and hands over to the showroom
without a jump, and its light was reworked (`web/landing/film.js`,
`web/landing/light.js`, `web/landing/page.js`).

### 2026-12-24 - working tree
Convex and the four other partners, not committed yet. Paste a
shop's link and get the piece at its real size, a yes, or a no with the reason
(`web/link.js`, `convex/products.ts`). Share a house by link and work in it
together (`web/share.js`, `web/live.js`, `convex/rooms.ts`,
`convex/presence.ts`). Ask can run through Convex and Hedra, by typing or by
voice (`convex/asks.ts`, `convex/voice.ts`). Errors are cleaned before they
leave the browser (`web/errors.js`).
Tested on a local Convex with stand-ins for Firecrawl, Hedra and AssemblyAI: a
live update between two people, two saves at once, a size that isn't on the
page, and a used-up limit (`tools/play-convex.mjs`). No partner has been called
with a real key, and nothing is deployed.
Twenty real product links were chosen before the app had read any
(`test/links/links.json`). Eight have a truth an agent read from the page, and
twelve are unknown because those shops refuse automated visits. Not yet
measured (`docs/links.md`). Convex features: schema, indexes, queries,
mutations, actions, HTTP action, crons, scheduled functions, realtime queries,
two registered components.
