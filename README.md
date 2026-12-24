# HouseOS

**Paste a sofa link. See if it fits your house.**

![The sample house at night, cut open. A long table from a shop's page stands in the kitchen in outline, and the doorway it would block glows red. The card says: Doesn't fit. It blocks the door to the living room.](docs/design/pictures/build-break-1440-door.jpg)

*A picture from our own test. The shop, the table and its price are made up. The room, the size check and the reason are the app's own.*

Shops tell you a sofa is 228 cm wide. They can't tell you it blocks your kitchen door. HouseOS puts the piece in a 3D house at its real size, says yes or no, and shows you what is in the way.

**Live app:** TODO: address, once it is deployed · [Build log](hackathon.md) · [What is faked](docs/FAKED.md) · [The link test](docs/links.md)

Built for week 2 of [Build Break](https://buildbreak.sh), on [Convex](https://www.convex.dev), [Firecrawl](https://firecrawl.dev), [AssemblyAI](https://www.assemblyai.com), [Sentry](https://sentry.io) and [Hedra](https://www.hedra.com).

## Where it stands

- The app runs on one computer, against a local Convex. It is not deployed yet.
- **No partner service has been called with a real key.** Firecrawl, AssemblyAI, Sentry and Hedra are wired, not yet run against the live service. Our tests use stand-ins and say so.
- How often it reads a shop's page right is **not yet measured**. [The test is ready](#the-test-of-real-links).

## One minute with it

1. **Look.** A sample house is there, lit, with one box at the top. No sign-up.
2. **Paste a link** to a sofa, a table or a bed from a shop. The app looks for its name, price and size.
3. **Get an answer.** "Fits", and the piece stands in the room. Or "Doesn't fit", with the reason: "It blocks the door to the living room."
4. **Share the house.** One button copies a link. Whoever opens it is in the same house, and a move in one window shows in the other.
5. **Ask for a change**, by typing or by voice: "Swap the sofa for a smaller one."

If the page doesn't give a size we can trust, the app asks you for it. You can also type a size without any link.

Your own house works too. Open a scan file from "Your own scan". The house builds itself from the file's rooms and sizes.

## What each partner does

| Partner | Its job here | State | Where to look |
| --- | --- | --- | --- |
| Convex | Saves a house room by room, syncs it live, shows who else is there, runs every server job, and checks the fit again before it saves. Two components: the rate limiter, and static hosting to serve the site | Runs on a local Convex. Not deployed | [schema.ts](convex/schema.ts), [rooms.ts](convex/rooms.ts), [products.ts](convex/products.ts), [presence.ts](convex/presence.ts), [convex.config.ts](convex/convex.config.ts) |
| Firecrawl | Opens the shop's page and copies out the lines with its name, price and size | Wired, not yet run against the live service | [firecrawl.ts](convex/firecrawl.ts), [page.ts](convex/page.ts) |
| AssemblyAI | Turns speech into words in the Ask box. The browser gets a token that must be used within a minute, never the key | Wired, not yet run against the live service | [assemblyai.ts](convex/assemblyai.ts), [voice.ts](convex/voice.ts), [web/voice.js](web/voice.js) |
| Sentry | Gets errors from visitors' browsers. Each report is rebuilt first, without the house link, the shop's link or what you asked | Wired, not yet run against the live service | [web/errors.js](web/errors.js), [status.ts](convex/status.ts) |
| Hedra | Runs the language model behind Ask | Wired, not yet run against the live service | [hedra.ts](convex/hedra.ts), [ask.js](ask.js) |

Every key is optional. Without one, that feature says it is off and the rest works.

## Why you can trust the answer

**One file decides what fits.** [web/core.js](web/core.js) measures the piece against walls, doorways and other furniture. The browser runs it to answer you. Convex imports the same file and runs it again before it saves. No AI has a say in it.

**A size is copied, never guessed.** A language model picks lines out of the shop's page. Then plain code looks for each line on the page, word for word, and drops what isn't there ([quotes.ts](convex/utils/quotes.ts)). More plain code turns the words into numbers ([sizes.ts](convex/utils/sizes.ts)). Two sizes that disagree, or a range, count as no size. Then you are asked.

**You can see where a size came from.** The card says "The size is from the shop's page" or "You gave the size".

**Ask can't break the room.** The model only suggests. A change that doesn't fit is refused, and the model is told why, up to three tries in all ([ask.js](ask.js)).

**Two people can't undo each other by accident.** Each save names the version it was built on. An old one is refused, and the page brings the two together. If both moved the same piece, theirs shows and yours is one press away ([rooms.ts](convex/rooms.ts), [web/live.js](web/live.js)).

**Paid calls are capped.** One house can read 12 links an hour, and the whole site 200 a day. Ask and speaking have their own limits ([limits.ts](convex/utils/limits.ts)).

## The test of real links

**Not yet measured.** The app has not read any of these pages.

Twenty product links from eight shops were chosen before the app had read one: 12 to develop with and 8 held out. The list has a published fingerprint, and the test refuses to run if the list changes.

- **8 of the 20 have a truth to check against.** An agent read those pages in a browser. No person has checked them. All 8 come from two shops, IKEA and Article.
- **The other 12 are unknown.** Those six shops refuse automated visits, and we didn't work around that. An answer for one of them will count as "unchecked", never as right.
- **Only 5 of the 8 give all three sizes.** For the other 3, the right answer is to ask.

| | Links | Truth known | Read right | Asked for a size | Failed | Wrong | Unchecked |
| --- | ---: | ---: | --- | --- | --- | --- | --- |
| Held out | 8 | 2 | TODO | TODO | TODO | TODO | TODO |
| Development | 12 | 6 | TODO | TODO | TODO | TODO | TODO |

Every link, the rules and the full table with its failures: [docs/links.md](docs/links.md).

## What is faked

The full list is [docs/FAKED.md](docs/FAKED.md). The three that matter most:

- **The 3D shape is not the product.** It is our nearest model of that type, stretched to the real size. The card says so.
- **The sample house and its catalog are made up**, prices included. The app labels them as samples.
- **The scan on the landing page is an illustration.** The iPhone scanner is written but has never been built or run.

## What it can't do yet

- It checks whether a piece fits where it stands. It doesn't know if it gets through the front door or up the stairs.
- It treats every piece as a plain box. An L-shaped sofa takes up the whole rectangle.
- Many shops may refuse to be read. Then you type the size.
- Only prices in US dollars count in a sum. Others are shown.
- There are no accounts. Anyone with a house's link can change the house.
- Not yet tried: a real shop's page, a real voice, and this version on a real phone.

## Run it yourself

You need Node 22.9 or later.

1. `npm install`
2. `npm run convex` starts a local Convex, with no account. Leave it running.
3. In a second terminal: `npm start`, then open http://localhost:8787/?showroom

Step 2 is optional. Without it there are no links, sharing or live sync, and the house works as before. On the bare address, a first visit shows the landing page.

**Partner keys** live in Convex, never in this repo or a browser. With step 2 running, `npx convex env set FIRECRAWL_API_KEY` asks for the value. The others are `HEDRA_API_KEY`, `ASSEMBLYAI_API_KEY` and `SENTRY_DSN`.

**Ask without Convex.** Put `AI_PROXY_URL` and `AI_PROXY_TOKEN`, or `ANTHROPIC_API_KEY`, in `.env.local`, which git ignores. If both are set, the proxy is used; `AI=claude` switches and `AI=off` turns it off. With neither, a simple built-in planner answers. That local server has no login, so keep it on a private network: whoever reaches it can spend your credit.

**Tests**

| Command | What it checks |
| --- | --- |
| `npm test` | The fit rules, the models, Ask, reading sizes and prices, merging two people's changes, and what an error report may hold |
| `npm run test:convex` | The whole backend on a local Convex, with stand-ins for Firecrawl, Hedra and AssemblyAI |
| `node tools/play-share.mjs` | Two browser windows in one house. Add `--real` for a real local Convex; the partners stay stand-ins |
| `node tools/play-sound.mjs` | Listens to both pages: nothing before a tap, each cue once, muted, hidden and listening are silent |
| `node tools/links-test.mjs` | The link test on a stand-in, to prove the tool. `--live` runs the real one |

## Your own catalog, and the iPhone scanner

**Catalog.** Replace `web/catalog.json`. Each item needs `sku`, `name`, `type`, `price`, `w`, `d`, `h` (metres). Optional: `color` (#rrggbb), `tags`, `url` (https) and `model` (a GLB inside `web/`, facing +Z). Types: sofa, armchair, chair, coffee table, dining table, nightstand, desk, shelf, sideboard, bed, lamp, rug, tv, plant. The sample's 35 pieces are at `/catalog-sheet.html`. After changing a shape in `tools/models/pieces.mjs`, run `npm run models`, `node tools/make-cards.mjs` and `node tools/make-landing.mjs pack`.

**Scanner.** Written, never built or run. It needs a Mac with Xcode and a LiDAR iPhone or iPad on iOS 17 or later. `brew install xcodegen`, then `cd ios && xcodegen && open RoomMakeover.xcodeproj`. Pick your team, change the bundle ID, run it on the device, and enter the address `npm start` prints for the iPhone app.

## Find your way around

| Path | Job |
| --- | --- |
| [web/core.js](web/core.js) | Rooms, scans, and the one check of what fits |
| [convex/](convex) | The backend. Each file starts by saying what it does |
| [web/link.js](web/link.js), [web/live.js](web/live.js), [web/share.js](web/share.js) | The pasted link and its answer, the live house, the share button and who is here |
| [web/house.js](web/house.js), [web/theme.js](web/theme.js) | The 3D house at night, and its colours and light |
| [web/arrange.js](web/arrange.js), [web/dock.js](web/dock.js), [web/lamp.js](web/lamp.js) | Moving pieces, the bar at the bottom, and Ask |
| [web/sound.js](web/sound.js), [web/landing/foley.js](web/landing/foley.js) | The sound: the engine, the showroom's cues and the button, and the landing film's. The button recordings are MIT (`THIRD-PARTY-NOTICES.md`) |
| [web/landing.html](web/landing.html), [web/workbench.html](web/workbench.html) | The landing page, and the older one-room editor |
| [server.js](server.js), [ask.js](ask.js) | The local web server, and the rules for an answer from Ask |
| [tools/](tools) | Tests that play the app, and the tools that made the models and pictures |
| [HANDOFF.md](HANDOFF.md), [DESIGN.md](DESIGN.md) | How the parts work, and how it should look |
