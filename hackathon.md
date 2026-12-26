# Hackathon log

- **Project:** HouseOS
- **Event:** Build Break
- **What it does:** The sofa fits the room. It won't fit through the door. Everyone finds that out on delivery day, with two people holding it in the hall. HouseOS tells you before you pay. Paste a link from a furniture shop: it reads the real size, stands the piece in a 3D copy of your home, checks your own doors on the way in, and answers in one line: "Fits the kids' room, but not through the door. Its smallest side is 82.9 cm, and the door is 80 cm wide." Send the house to the person you live with and move things together, live. Or just say "make it cosier for movie nights" and watch the room change, because even the AI is only allowed to suggest what fits.
- **Live app:** https://determined-okapi-225.convex.site/?showroom
- **Repo:** https://github.com/thomasnguyen/houseos
- **Frontend:** Convex static hosting (`@convex-dev/static-hosting`), same address as the live app
- **Convex deployment:** https://determined-okapi-225.convex.cloud
- **Components:** @convex-dev/static-hosting, @convex-dev/rate-limiter, @photon-ai/convex
- **Partner stack:** convex, firecrawl, assemblyai, photon, revyl, sentry
- **Convex features:** schema, indexes, queries, mutations, actions, internal functions, HTTP actions, crons, scheduled functions, realtime subscriptions, components
- **Auth:** none; a house opens with a random edit link or a view-only link
- **AI models:** assemblyai-stt-3-7-realtime-agent (AssemblyAI streaming), gpt-oss-120b with claude-haiku-5-5 as backup (AssemblyAI LLM Gateway)
- **Started:** 2026-12-22T09:48:47Z
- **Last updated:** 2026-12-25T17:47:52Z

## What is new here

A picture of a sofa in your room answers "do I like it?". HouseOS answers "can I have it?", and that takes three things together:

- **The real size, from the shop's own words,** or a question back to you when the page isn't clear.
- **Known doors and the spot:** known doors on the way in, room to open them, and a clear path left to everything else.
- **One set of rules for everybody.** A hand, a shop's link, the person you live with and the AI all get the same answer from the same code, and none of them can talk their way past it.

The door check follows known doors, for a piece carried straight and in one part; you can add one stairway or hallway opening you measured. A missing route is flagged. Beds and rugs are left out, as their packed shape can differ. Stair slopes, landings and corners are not checked.

## Review it in two minutes

1. Open the [kids' room](https://determined-okapi-225.convex.site/?focus=room:Kids%27%20room), press **Try a sofa**, pick **IKEA Kivik**, then **Find a place for it**. There is room for it, and the door is marked in red. Press **Check a stairway or hallway opening** and enter 75 cm wide by 200 cm high: the measured opening is too small, too.
2. Press **Share this house** and open the link on your phone. Move a chair on one screen and watch the other.
3. Press **Ask** and type or say "Make the walls green".
4. Now try to break it: drag a sofa into a doorway. It is refused, and told why.

Short on time? Read three files: `convex/rooms.ts` (no save gets past the fit check), `convex/utils/limits.ts` (every paid call is limited three ways) and `convex/utils/access.ts` (what a link may do).

## Proof, not promises

| Claim | Measured |
| --- | --- |
| Rectangle overlap | 20,000 synthetic rectangle pairs agree with an independent polygon library (`test/geometry.test.cjs`) |
| Door orientation rule | 3,000 synthetic boxes and openings agree with a separate 90-degree orientation calculation (`test/core.test.js`); this is not a delivery test |
| A view-only link can't change anything | 13 of 13 functions refuse it, and so did the live site, five times out of five (`test/access.test.mjs`) |
| Paid service limits | 15 limits checked with stand-ins; requests beyond the limits do not reach a partner (`tools/play-convex.mjs`) |
| Automated accessibility | axe found no WCAG 2.2 A or AA violation in 54 screen states, down to 320 px wide; manual review remains (`tools/check-accessibility.mjs`) |
| On an iPhone simulator in the cloud | The live site opened in Safari, a room opened and a sofa got its answer: four checks of four, by an agent that sees only the screen (`verify/iphone.mts`) |
| Keyboard alone | Link pasted, answer read, sofa kept and undone, with a visible focus and a name at every stop (`tools/check-keyboard.mjs`) |

## One sofa, six partners

Each partner has a job of its own on the way from a link to an answer.

1. **Firecrawl reads the shop.** One scrape turns a product page into a real object in the room. Plain code, not a model, then finds the name, price and size in the page's own words, so the same page always gives the same answer. It tells the product from the adverts, a chair from a set of two, a sale price from a range, and it asks instead of guessing. IKEA, Article and Crate & Barrel links were read live in 2.4 to 3.8 seconds (`convex/firecrawl.ts`, `convex/utils/page.ts`, `convex/utils/sizes.ts`)
2. **Convex decides, and everyone sees it.** Backend, hosting and every live screen. **The same fit engine runs in the browser while you drag and again inside the Convex mutation before anything is saved**, so a forged request can't put a sofa through a wall (`convex/rooms.ts`, `convex/utils/core.ts`, `web/core.js`). A house is split into rooms, so two people in two rooms never collide, and every save carries a version, so a stale one is refused. Scrapes and AI calls are scheduled actions whose answers arrive by subscription, and one page being read answers every house waiting for it (`convex/utils/readings.ts`). Crons clear away people who left. The rate-limiter component holds 15 limits: per house, per hour and per day for each paid service (`convex/utils/limits.ts`)
3. **AssemblyAI hears it and thinks about it.** Ask's model runs on its LLM Gateway, called from a scheduled Convex action; every change it proposes must pass the fit check, and a second model steps in when the first is slow or busy (`convex/model.ts`). Talk, the words appear, the sentence sends itself, the walls change in front of you. The browser streams straight to AssemblyAI with a token that opens speech to text only, must be used within a minute and dies after one. The key never leaves Convex (`convex/assemblyai.ts`, `convex/voice.ts`, `web/voice.js`)
4. **Photon brings it to your messages.** You are in the shop's app, not in ours. Text HouseOS your house's link once, then any shop's link, and it writes back whether the piece fits and goes through the doors. Its Convex component checks each delivery's signature; our mutation reads the page and runs the same fit engine. Replace the house's link and the chat loses its access (`convex/chats.ts`, `convex/photon.ts`, `convex/utils/texting.ts`). Played on a real local Convex with signed messages; no real phone yet
5. **Revyl holds the phone.** It opens the live site on a cloud iPhone simulator and tries a sofa from plain sentences, with no selectors to break (`verify/iphone.mts`)
6. **Sentry hears what broke, not who it broke for.** Browser errors are rebuilt from a short list of allowed fields, with links, requests, ids and emails cut out. We caught the library asking for visitors' IP addresses and shut that off. A partner that fails on the server is reported by name, kind of trouble and HTTP status, and nothing else (`web/errors.js`, `convex/utils/report.ts`)

## Log

### 2026-12-22 - 07b9167 to 48fcb72: one judge of what fits

One deterministic check for walls, doors, paths and other furniture, with a floor plan and a 3D editor on top (`web/core.js`).

### 2026-12-22 - 0948f62 to d296d8f: 35 pieces of furniture, made in code

A whole catalog modelled by script (`web/models/`, `test/models.test.mjs`).

### 2026-12-22 - 0416560 to d8c99e4: the AI proposes, the maths decides

Every change the AI names goes through the fit check. What doesn't fit goes back to it with the reason, three rounds at most (`ask.js`). The model we chose made the right change on 12 of 12 test requests; the runner-up, at 10 of 12, became the backup (`docs/ai-results.md`).

### 2026-12-22 to 23 - 75bb5c6 to 2d120ec: a house you want to be in

A lit two-floor home you walk through. Pick up, turn, lock, swap and undo anything. Every refusal says why (`web/arrange.js`). A landing film where your scroll turns a scan into the house (`web/landing/film.js`).

### 2026-12-24 - 62fd233 to d57bd56: everything moves to Convex

Rooms, people, links, voice and error reports, all live. One test plays the whole backend on a real local Convex with two people in one house (`tools/play-convex.mjs`).

### 2026-12-24 - 571b0ae to df14b54: tested on shops, not on demos

20 real shop links, picked before the app had read any. Of the eight held out, 5 were right, 2 asked for the size and 1 was wrong. We replaced the model that picked the lines with plain code, then picked eight new links: sizes were right on all 6 pages we could check (`docs/links.md`, `docs/fresh-links.md`).

### 2026-12-24 - efe5d68: live

Site and backend both on Convex. A chair moved in one window moved in the other. The public repo was opened from our private one with its author dates; what changed on the way is written down (`docs/build-journal.md`).

### 2026-12-24 - 2c69262 to c093ef9: a hard look at ourselves

We reviewed the whole backend, put every shape a browser may send in one file, and fixed three faults, each with a test (`convex/utils/shapes.ts`).

### 2026-12-24 - 1be9aef to a141e52: share it without giving it away

A view-only link beside the edit link. Five forged edits on the live site: five refused (`convex/utils/access.ts`).

### 2026-12-24 - 7be23b8 to d53c45d: a real home, not a sample

A real eleven-room home, scanned with Apple RoomPlan and published by Apple, opens with its walls, doors and furniture in place (`test/apple-home.json`). No scan? Type in your room, its doors and its ceiling (`web/start.js`).

### 2026-12-24 - 55583e5 to 311ece0: the slowest answer, from 49 to 29 seconds

A slow AI call gets a second one beside it, with preference for the main model until its waiting window expires. Median 9 seconds on the same 12 live requests (`convex/utils/relay.ts`, `test/relay.test.mjs`).

### 2026-12-25 - 370b976 to 1bf1eae: take a link back

Replace a link and whoever had it is out at once, even with the house open in front of them (`tools/check-live-sharing.mjs`). The same flows pass in WebKit, the engine behind Safari (`tools/check-webkit.mjs`).

### 2026-12-25 - 00a0273 to 688a059: silence beats a wrong price

Mixed currencies, ranges and sets are left blank, never guessed. 10,000 generated sizes and prices guard it (`convex/utils/prices.ts`, `test/prices-generated.test.mjs`).

### 2026-12-25 - 0874e89 to 2130c84: the live site, tested by talking to it

A script says "Make the walls green" to the live site and checks the words, the answer and the green wall saved in Convex (`tools/check-live-voice.mjs`). The builder did the same by voice on an iPhone 16 Pro, and the walls turned green (`docs/live-runs.md`).

### 2026-12-25 - f5e0ba3: it fits the room, but can you get it in?

HouseOS follows known doors from outside, or from the stairs, to the room and marks a door that is too narrow. A measured stairway or hallway opening can be checked too, in cm or inches; legs that come off are not considered (`web/core.js`, `web/link.js`, `tools/play-share.mjs`).

### 2026-12-25 - usable without a mouse

Page regions for screen readers, a focus ring that was missing on two boxes, WCAG 2.2 rules at three widths, and the whole sofa journey played with a keyboard alone (`tools/check-keyboard.mjs`).

### 2026-12-25 - ask by text message

A chat tied to a house by its link, answers in words from the same fit check, and a flood of messages that goes unanswered (`convex/chats.ts`, `test/texting.test.mjs`). Ask moved to AssemblyAI's LLM Gateway, so one partner hears and thinks; the answer times above are from before the move (`convex/model.ts`).
