# Hackathon log

- **Project:** HouseOS
- **Event:** Build Break
- **What it does:** Shopping photos cannot tell you whether a sofa will block your doorway. Paste a shop link and HouseOS checks its size against a shared 3D room, explaining what fits or gets in the way; if the size is unclear, it asks you. Typed or spoken AI redesigns must pass the same fit rules before they are saved.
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
- **Last updated:** 2026-12-25T04:09:55Z

## What we have demonstrated

- **Collaboration:** a chair moved in one live window moved in the other. Saves are versioned; browser and Convex share the fit check (`web/core.js`, `convex/rooms.ts`, `docs/live-runs.md`).
- **Phone tests:** the builder reports another person tried the live app on a phone: pasting a furniture link, moving an item and asking for green walls by voice all worked. We have no direct notes, phone model, browser, test date or shop link; Android is unconfirmed. The builder also reported a successful iPhone 16 Pro voice test (`docs/live-runs.md`).
- **Real shop pages:** eight new links were selected before the test; an agent checked the shop pages separately before the app read them. Sizes were right on the six pages that could be checked. One of those had a wrong price, one page was gone and one answer could not be checked. The price fix has not been retested end to end (`docs/fresh-links.md`).

## Why HouseOS stands out

**4 partner integrations · 20,000 geometry cases · 10,000 parser cases · 28 accessibility states · live shared 3D.**

**A complete spatial decision engine.** HouseOS connects a retailer URL, an explainable fit result, a live shared 3D room, and a typed or voice-guided redesign in one deployed experience.

**A shop link becomes a spatial decision.** HouseOS brings real product dimensions into a shared 3D home, checks walls, doors, furniture and known ceiling height, and gives a concrete reason when a piece fails. When the page is ambiguous, it asks for the missing measurements.

**AI suggestions have a physical guardrail.** A person can type or speak a redesign. The model proposes the changes; the same deterministic fit engine checks them in the browser and on Convex before they are saved. Its overlap calculation agreed with an independent geometry oracle on 20,000 seeded pairs.

**Collaboration is built into the house.** Rooms sync live with versioned saves. People can share an edit or view-only link, see who is present, and replace a view-only link if they need to stop future access. The two-door and link-replacement flows have also been exercised on the deployed site.

**Four partners do real work.** Convex syncs and checks, Firecrawl reads shop pages, AssemblyAI handles speech, and Sentry receives scrubbed errors. Live results and stand-ins are distinguished below.

## How it works

1. **Start from a house.** Use the sample, enter width, length, ceiling height and up to two doors, or open a scan (`web/start.js`).
2. **Paste a shop link.** The server reads name, price and size; if size is unclear, the app asks (`web/link.js`, `convex/products.ts`).
3. **Get an answer.** `web/core.js` checks walls, doors, paths, furniture and confirmed ceiling height. People can enter a scanned room's ceiling; it syncs. The browser checks while you drag; the server checks before saving.
4. **Change the room by asking**, typed or spoken. The AI only proposes. Every change it names goes through the same check, and what doesn't fit is sent back to it, three rounds at most. Recognized US-dollar limits are enforced; common foreign currencies are refused (`ask.js`, `convex/asks.ts`).
5. **Share it.** Everyone on the link sees each move, and who is there (`web/live.js`, `web/share.js`).

## Partner evidence

- **Convex:** the backend and the hosting. Rooms have versions; stale saves are refused (`convex/rooms.ts`). Pages subscribe to the house, people, links and answers. Reading a page or asking AI schedules an action; the result arrives through a subscription. Saved prices and sizes use our records; crons clear stale people and answers. Paid services have per-house, hourly and daily limits (`convex/utils/limits.ts`). `test/access.test.mjs` checks every public function; 13 refuse the view-only link.
- **Firecrawl:** one scrape call per link, from a scheduled action. Plain code, not a model, picks the name, price and size out of the page's text (`convex/firecrawl.ts`, `convex/page.ts`, `convex/utils/find.ts`, `convex/utils/sizes.ts`). The three example links are read live the same way, once a day for the whole site, in 2 to 4 seconds on 2026-12-24 (`convex/utils/readings.ts`). Results of 16 links chosen beforehand are under Known limits.
- **AssemblyAI:** speaking to Ask. A Convex action makes a token that must be used within a minute, and the browser streams the microphone to the realtime API; the request sends itself when you stop talking (`convex/assemblyai.ts`, `convex/voice.ts`, `web/voice.js`). On 2026-12-24 the builder said "Make the walls green" into a real microphone on the live site and reported that it was heard right and the walls changed (`docs/live-runs.md`).
- **Sentry:** errors from visitors' browsers. Each report is rebuilt from a short list of allowed fields before it leaves, so links, names and requests stay out (`web/errors.js`, `convex/status.ts`). On 2026-12-24 a test error from the live site was accepted; the outgoing request contained no IP field and did not ask Sentry to infer one. We have not checked what Sentry stores (`tools/check-live-sentry.mjs`, `docs/live-runs.md`).
- **Not a partner, the model behind Ask:** when a call is slow a second one starts beside it, then the backup model; the first answer that passes the checks is used and the rest are stopped (`convex/model.ts`, `convex/utils/relay.ts`). Over the same 12 live requests the slowest answer went from 49 to 29 seconds, with a median of 9.

**Tests:** `npm test` covers fit, page reading, access and AI failures, including 10,000 synthetic size and price cases; not a shop accuracy score. 20,000 synthetic overlap pairs matched polygon clipping, not real rooms (`test/geometry.test.cjs`). Local Convex checks saves, fit, access, limits and link replacement with stand-ins (`tools/play-convex.mjs`). Local desktop and phone-sized browsers checked ceiling entry and sync. On the live backend, a view link received a saved ceiling and a taller shelf was refused; no partner calls. A live house also confirmed edit-link replacement. WebKit passed simulated desktop/phone checks; a live chair move used no backend. Neither was a device test (`docs/live-runs.md`). Axe found no automatic WCAG 2.1 A/AA violations in 28 states; contrast and ARIA need manual review (`docs/accessibility.md`). A [GitHub-hosted run](https://github.com/thomasnguyen/houseos/actions/runs/51728260913) passed core and iOS simulator checks without partner calls.

## Known limits

- **Link reading is imperfect; the samples are small.** On 23 December, 8 held-out links: 5 right, 2 asked for size, 1 wrong. On 24 December, 8 new ones: sizes right on 6 checkable pages, one page gone, one unchecked; one price was for two chairs, not one. An agent checked pages; the builder rechecked with answers visible, but the two-chair price is wrong. Fixes followed; neither set was rerun. 13 old responses were replayed; six later retailer views matched dimensions, two prices differed. Two old responses also passed through the local app; neither comparison was blind. No Firecrawl retest (`docs/links.md`, `docs/fresh-links.md`).
- **Price safety.** Detected ambiguous sale prices are withheld; totals flag unconfirmed or non-USD prices. Stand-in checks passed; no live Firecrawl retest. Typed items have no price (`docs/fresh-links.md`).
- **An example link can show a saved reading** of 2026-12-23 when its page can't be read. The card says so. That has only been tried locally.
- **Fit is worked out from boxes.** The nearest 3D model is stretched to size. The app doesn't know the front door or stairs. A typed room has no windows or furniture; a scan's ceiling isn't checked unless someone enters its measured height.
- **Ask can be slow or weak.** Before the change above, 11 live requests took 4 to 58 seconds and two answers were weak, as read by an agent (`docs/live-runs.md`).
- **No accounts.** Anyone with an edit link can change the house. Editors can replace links; during edit-link replacement, old holders can get the new link until it is finished. People may keep what they saw.
- **The separate iPhone scanner** builds unsigned for iOS devices, but has only run in a simulator. Hosted iOS checks passed after an earlier no-LiDAR alert failure; cause unknown. Real-scan test skipped. An Apple-scanned home opens correctly. The landing film is an illustration; built-in catalog products and prices are made up. Shop links use page data or your input (`docs/FAKED.md`).

## Log

Dates are UTC. The public repo was created on 24 December from a private repo. Author dates were retained, private notes and photos removed, messages rewritten, and two commits split. The full [build journal](docs/build-journal.md) preserves the detailed milestones.

### 2026-12-22 - d296d8f, aeb6242
Before Convex, the project had a 3D room editor, fit rules, a scan format, a makeover planner, and an iPhone scanner (`web/core.js`, `server.js`, `ios/`). Ask moved to the server. The model made the right change on 12 test requests, one slowly; two instruction versions were mixed and no person checked it (`docs/ai-results.md`).

### 2026-12-23 - 91275e5, 7b0b946
The room controls moved into a bottom bar, with undo for an entire AI answer. A landing film leads into the showroom; sound waits for a tap (`web/dock.js`, `web/lamp.js`, `web/landing/film.js`).

### 2026-12-24 - d57bd56, 38920cb, 87c90df
Added Convex sharing, Firecrawl shop links, AssemblyAI voice and Sentry, first tested locally with partner stand-ins. In live tests, ads were mistaken for the product and a Sentry report requested the visitor's IP; both were fixed. Three fresh shop readings later varied: one was right and two asked for size. Plain code replaced the model's line selection; eight repeat readings of three used links were right, not a new accuracy score (`docs/links.md`, `docs/live-runs.md`).

### 2026-12-24 - efe5d68, a141e52, d53c45d, 666ef51
Deployed the site and backend on Convex. A chair moved between two live windows. View-only links refused five forged calls and received an edit. An Apple RoomPlan home revealed a hallway and cabinet bug, now fixed. Entering an empty measured room and refusing a shelf taller than its ceiling was tried on the live site (`docs/live-runs.md`).

### 2026-12-25 - sharing and two doors
Added view-link replacement and two-door measured rooms. Local Convex tests check old subscriptions are revoked and both entered doors block furniture; Chrome and WebKit tests cover the UI. Deployed to Convex, then an anonymous live test saved two doors, revoked an existing viewer and opened the replacement link. It used no shop, AI or speech calls; the test house remains (`tools/check-live-sharing.mjs`, `docs/live-runs.md`).
