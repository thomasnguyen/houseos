# Hackathon log

- **Project:** HouseOS
- **Event:** Build Break
- **What it does:** The sofa fits the room. It won't fit through the door. Everyone finds that out on delivery day, after weeks of arguing about it with the people they live with. HouseOS settles both before you pay. Paste a link from a furniture shop: it reads the real size, stands the piece in a 3D copy of your home, checks your own doors on the way in, and answers in one line: "Fits the kids' room, but not through the door. Its smallest side is 82.9 cm, and the door is 80 cm wide." Send the house to your partner, or to Mom and Dad, and plan it together, live: everyone sees the same room, so nobody has to imagine it, or win the argument. Or just say "make it cosier for movie nights" and watch it change: even the AI may only suggest what fits.
- **Live app:** https://determined-okapi-225.convex.site/?showroom
- **Film:** https://youtu.be/Tj6Vadkkkqc
- **Repo:** https://github.com/thomasnguyen/houseos
- **Frontend:** Convex static hosting (`@convex-dev/static-hosting`), same address
- **Convex deployment:** https://determined-okapi-225.convex.cloud
- **Components:** @convex-dev/static-hosting, @convex-dev/rate-limiter, @photon-ai/convex
- **Partner stack:** convex, firecrawl, hedra, assemblyai, photon, supermemory, workos, sentry, revyl
- **Convex features:** schema, indexes, queries, mutations, actions, internal functions, HTTP actions, crons, scheduled functions, realtime subscriptions, components
- **Auth:** a house opens with a random edit link or a view-only link; signing in with WorkOS AuthKit is optional and keeps your houses
- **AI models:** glm-5.3 (Hedra), gpt-oss-120b as backup (Cloudflare Workers AI), assemblyai-stt-3-7-realtime-agent (AssemblyAI streaming)
- **Started:** 2026-12-22T09:48:47Z
- **Last updated:** 2026-12-26T21:48:00Z

## What is new here

A picture of a sofa in your room answers "do I like it?". HouseOS answers "can I have it?", and that takes three things together:

- **The real size, from the shop's own words,** or a question back to you when the page isn't clear.
- **Known doors and the spot:** known doors on the way in, room to open them, and a clear path left to everything else.
- **One set of rules for everybody.** You, your partner, a shop's link and the AI all get the same answer from the same code, and nobody can talk their way past it. It is the house that says no, not the person you love.

The door check follows known doors, for a piece carried straight and in one part; you can add one stairway or hallway opening you measured. A missing route is flagged. Beds and rugs are left out, as their packed shape can differ. Stair slopes, landings and corners are not checked.

## Review it in two minutes

1. Open the [kids' room](https://determined-okapi-225.convex.site/?focus=room:Kids%27%20room), press **Try a sofa**, pick **IKEA Kivik**, then **Find a place for it**. There is room for it, and the door is marked in red.
2. Press **Share this house** and open the link on your phone. Move a chair on one screen and watch the other.
3. Press **Ask** and type or say "Make the walls green".
4. Now try to break it: drag a sofa into a doorway. It is refused, and told why.

Short on time? Read `convex/rooms.ts`, `convex/utils/limits.ts` and `convex/utils/access.ts`.

## Proof, not promises

| Claim | Measured |
| --- | --- |
| Rectangle overlap | 20,000 synthetic rectangle pairs agree with an independent polygon library (`test/geometry.test.cjs`) |
| Door orientation rule | 3,000 synthetic boxes and openings agree with a separate 90-degree orientation calculation (`test/core.test.js`); this is not a delivery test |
| A view-only link can't change anything | 16 of 16 functions refuse it, and so did the live site, five times out of five (`test/access.test.mjs`) |
| Paid service limits | 18 limits checked; requests beyond the limits do not reach a partner (`tools/play-convex.mjs`) |
| Automated accessibility | axe found no WCAG 2.2 A or AA violation in 66 screen states, down to 320 px wide; manual review remains (`tools/check-accessibility.mjs`) |
| Cloud iPhone simulator | Live site opened, a room opened, a sofa answered: four checks of four (`verify/iphone.mts`) |
| Keyboard alone | Link pasted, answer read, sofa kept and undone, with a visible focus and a name at every stop (`tools/check-keyboard.mjs`) |

## One sofa: eight partners in the app, one that tests it

1. **Firecrawl reads the shop.** One scrape turns a product page into a real object in the room. Plain code, not a model, then finds the name, price and size in the page's own words, so the same page always gives the same answer. It asks instead of guessing. IKEA, Article and Crate & Barrel links were read live in 2.4 to 3.8 seconds (`convex/firecrawl.ts`, `convex/utils/page.ts`, `convex/utils/sizes.ts`)
2. **Convex decides, and everyone sees it.** Backend, hosting and every live screen. **The same fit engine runs in the browser while you drag and again inside the Convex mutation before anything is saved**, so a forged request can't put a sofa through a wall (`convex/rooms.ts`, `convex/utils/core.ts`, `web/core.js`). Every save carries a version, so a stale one is refused. Scrapes and AI calls are scheduled actions whose answers arrive by subscription, and one page being read answers every house waiting for it (`convex/utils/readings.ts`). Crons clear away people who left. The rate-limiter component holds 18 limits: per house, per hour and per day for each paid service (`convex/utils/limits.ts`)
3. **Hedra plans the change.** GLM-5.3 on Hedra turns "make it cosier" into moves, swaps and colours; the fit engine checks each one and sends refusals back with the reason. 24 of 24 test tries were right. Its backup is at another company, so Ask outlives an outage or empty wallet (`convex/hedra.ts`, `convex/model.ts`)
4. **AssemblyAI lets you just say it.** The browser streams straight to AssemblyAI with a token that opens speech to text only, must be used within a minute and dies after one. The key never leaves Convex (`convex/assemblyai.ts`, `convex/voice.ts`, `web/voice.js`).
5. **Photon brings it to your messages.** Text HouseOS your house's link once, then any shop's link, and it writes back whether the piece fits and goes through the doors. Its Convex component checks each delivery's signature; our mutation reads the page and runs the same fit engine. Replace the house's link and the chat loses its access (`convex/chats.ts`, `convex/photon.ts`). Live: on 26 December one person texted an IKEA sofa by iMessage and got its answer
6. **Sentry hears what broke, not who it broke for.** Browser errors are rebuilt from a short list of allowed fields, with links, requests, ids and emails cut out. We caught the library asking for visitors' IP addresses and shut that off. A partner that fails on the server is reported by name, kind of trouble and HTTP status, and nothing else (`web/errors.js`, `convex/utils/report.ts`)
7. **Supermemory remembers the household.** Tell Ask "we have a cat" and the next request knows it. Each house has its own namespace; see what is remembered, or clear it all. Ask never fails without it (`convex/memory.ts`, `convex/supermemory.ts`)
8. **WorkOS brings your houses back.** Sign in on another device and the houses you kept are there. Convex checks the token itself; an account opens nothing you had no edit link for (`convex/accounts.ts`, `convex/workos.ts`)
9. **Revyl, our phone test.** Not part of the app: it opens the live site on a cloud iPhone simulator and tries a sofa from plain sentences (`verify.config.ts`, `verify/iphone.mts`)

## Log

### 2026-12-22 - 07b9167 to 48fcb72: one judge of what fits

One deterministic check for walls, doors, paths and other furniture, with a floor plan and a 3D editor on top (`web/core.js`).

### 2026-12-22 - 0416560 to d8c99e4: the AI proposes, the maths decides

Every change the AI names goes through the fit check. What doesn't fit goes back to it with the reason, three rounds at most (`ask.js`). The first model we chose got 12 of 12 test requests right (`docs/ai-results.md`).

### 2026-12-22 to 23 - 75bb5c6 to 2d120ec: a house you want to be in

A lit two-floor home you walk through. Pick up, turn, lock, swap and undo anything. Every refusal says why (`web/arrange.js`). A landing film where your scroll turns a scan into the house (`web/landing/film.js`).

### 2026-12-24 - 62fd233 to d57bd56: everything moves to Convex

Two people can now plan one home from two places. Rooms, people, links and voice are all live; one test plays it with two people on a real local Convex (`tools/play-convex.mjs`).

### 2026-12-24 - 571b0ae to df14b54: tested on shops, not on demos

20 real shop links, picked before the app had read any. Of the eight held out, 5 were right, 2 asked for the size and 1 was wrong. We replaced the model that picked the lines with plain code, then picked eight new links: sizes were right on all 6 pages we could check (`docs/links.md`, `docs/fresh-links.md`).

### 2026-12-24 - efe5d68: live

Site and backend both on Convex. A chair moved in one window moved in the other. The public repo was opened from our private one with its author dates; what changed on the way is written down (`docs/build-journal.md`).

### 2026-12-24 - 1be9aef to a141e52: share it without giving it away

Let the family look before you let them move the sofa: a view-only link beside the edit link. Five forged edits on the live site: five refused (`convex/utils/access.ts`).

### 2026-12-24 - 7be23b8 to d53c45d: a real home, not a sample

A real eleven-room home, scanned with Apple RoomPlan and published by Apple, opens with its walls, doors and furniture in place (`test/apple-home.json`). No scan? Type in your room, its doors and its ceiling (`web/start.js`).

### 2026-12-24 - 55583e5 to 311ece0: the slowest answer, from 49 to 29 seconds

A slow AI call gets a second one beside it. Median 9 seconds on the same 12 live requests (`convex/utils/relay.ts`, `test/relay.test.mjs`).

### 2026-12-25 - 370b976 to 1bf1eae: take a link back

Replace a link and whoever had it is out at once, even with the house open in front of them (`tools/check-live-sharing.mjs`). The same flows pass in WebKit, the engine behind Safari (`tools/check-webkit.mjs`).

### 2026-12-25 - 00a0273 to 688a059: silence beats a wrong price

Mixed currencies, ranges and sets are left blank, never guessed. 10,000 generated sizes and prices guard it (`convex/utils/prices.ts`, `test/prices-generated.test.mjs`).

### 2026-12-25 - 0874e89 to 2130c84: the live site, tested by talking to it

A script says "Make the walls green" to the live site and checks the words, the answer and the green wall saved in Convex (`tools/check-live-voice.mjs`). The builder did the same by voice on an iPhone 16 Pro, and the walls turned green (`docs/live-runs.md`).

### 2026-12-25 - f5e0ba3: it fits the room, but can you get it in?

HouseOS follows known doors from outside, or from the stairs, to the room and marks a door that is too narrow. A measured stairway or hallway opening can be checked too, in cm or inches; legs that come off are not considered (`web/core.js`, `web/link.js`, `tools/play-share.mjs`).

### 2026-12-25 - usable without a mouse

WCAG 2.2 rules at three widths, and the whole sofa journey played with a keyboard alone (`tools/check-keyboard.mjs`).

### 2026-12-25 - ask by text message

In the shop, unsure? Text the link and your house answers, from the same fit check (`convex/chats.ts`, `test/texting.test.mjs`).

### 2026-12-26 - it remembers, and so does your account

Tell it about the cat once. Memory anyone in the house can see and clear, and My houses on any device; forged sign-ins are refused (`tools/play-partners.mjs`, `test/partners.test.mjs`).

### 2026-12-26 - Ask, from 7 seconds to 2.3

Ask moved to Hedra. Ten requests on the live site, twice: middle time 7 s on 24 December, 2.3 s now; the slowest, 58 s to 5.3 (`docs/live-runs.md`).
