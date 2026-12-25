# HouseOS

**Paste a sofa link. See if it fits your house.**

![The sample house at night. A 3D stand-in for an IKEA sofa stands in the living room. The card says it fits and labels its dimensions and price as a saved reading.](docs/shot.jpg)

*The real page, with a real shop's sofa. Its size and price were read from the shop's page. The 3D shape is our nearest model, stretched to that size.*

HouseOS turns a furniture link into a decision you can actually use: it brings the piece into a shared 3D home at its stated size, checks walls, doors and furniture, and explains what fits or gets in the way. Type or speak a redesign and the same fit rules check the AI’s proposals before they are saved.

**Live app:** [determined-okapi-225.convex.site](https://determined-okapi-225.convex.site/?showroom) · [The film, 59 seconds, no sound needed](docs/demo.mp4) · [Build log](hackathon.md) · [How it changed, in pictures](docs/progress.md) · [What is faked](docs/FAKED.md) · [The link test](docs/links.md)

Built for week 2 of [Build Break](https://buildbreak.sh), on [Convex](https://www.convex.dev), [Firecrawl](https://firecrawl.dev), [AssemblyAI](https://www.assemblyai.com) and [Sentry](https://sentry.io).

## Where it stands

On 24 December 2026:

- **The app is online**, on Convex. A script tried it there in Chrome: the example links, a freshly pasted one, and two windows in one house.
- **Firecrawl has read real shop pages.** On 23 December, of 8 links chosen beforehand: 5 right, 2 asked for the size, 1 wrong. On 24 December, of 8 new ones, the sizes were right on all 6 pages that could be checked; the other two were a deleted page and one we couldn't check. One of the 6 had a wrong price, so our stricter count, which also wants the price, is 5 right, 1 wrong, 1 failed, 1 unchecked. [The tests, and their limits](#the-test-of-real-links).
- **AssemblyAI has turned one computer-spoken test phrase into words.** On 24 December 2026, one person said "Make the walls green" into a real microphone on the live site and reported that it was heard right and the walls changed.
- **Sentry has accepted two test error reports,** the second without the fault of the first (below).
- **Ask answers with a real AI on the live site:** gpt-oss-120b on Cloudflare Workers AI. Of 11 requests on 24 December, 9 changed the room as asked or said plainly why not, and 2 were weak; an agent, not a person, read the answers. [What happened](docs/live-runs.md#ask-on-the-live-site).

## One minute with it

1. **Look.** A sample house is there, lit, with one bar along the bottom. No sign-up.
2. **Press “Try a sofa”**, beside the round lamp, and paste a link to a sofa, a table or a bed from a shop. Pasting it anywhere on the page works too. The app looks for its name, price and size. Three examples from real shops are over the box: two that fit and one that doesn't.
3. **Get an answer.** "Fits", and the piece stands in the room. Or "Doesn't fit", with the reason: "The paper shade floor lamp is in the way." If there is another spot for it in the room, one press tries it there.
4. **Share the house.** One button copies a link. Whoever opens it is in the same house, and a move in one window shows in the other.
5. **Ask for a change:** "Swap the sofa for a smaller one." Most answers take 4 to 25 seconds; the slowest of 11 took 58. With no AI set up, a simple built-in planner answers.

If the page doesn't give a size we can trust, the app asks you for it. You can also type a size without any link.

Your own house works too. Under "Your own house", enter the width, length and ceiling height of an empty rectangular room in metres or feet, or open a scan file. You can add up to two doors; check any other doors, windows and existing furniture yourself. Furniture taller than the entered ceiling is refused. Older measured rooms without a ceiling measurement still do not check height. The scan builds a house from the file’s rooms and sizes.

## What each partner does

| Partner | Its job here | State | Where to look |
| --- | --- | --- | --- |
| Convex | Saves a house room by room, syncs it live, shows who else is there, runs every server job, and checks the fit again before it saves. Two components: the rate limiter, and static hosting to serve the site | Live, 24 December 2026 | [schema.ts](convex/schema.ts), [rooms.ts](convex/rooms.ts), [products.ts](convex/products.ts), [presence.ts](convex/presence.ts), [convex.config.ts](convex/convex.config.ts) |
| Firecrawl | Opens the shop's page and gives us its text. Our code finds the name, price and size in it | Live on 23 December 2026: [20 links from 8 shops](docs/links.md) | [firecrawl.ts](convex/firecrawl.ts), [page.ts](convex/utils/page.ts) |
| AssemblyAI | Turns speech into words in the Ask box. The browser gets a token that must be used within a minute, never the key | Live on 23 December 2026, one computer-spoken phrase; on 24 December, one person reported a real-microphone test worked | [assemblyai.ts](convex/assemblyai.ts), [voice.ts](convex/voice.ts), [web/voice.js](web/voice.js) |
| Sentry | Gets errors from visitors' browsers, each rebuilt first without the house's links, the shop's link or what you asked. The server also reports a partner that fails, with only its name, the kind of trouble and the HTTP status; that part is tested on a local Convex | Live on 23 December 2026, one report. It asked Sentry to note the visitor's internet address; that is switched off, and on 24 December a second report went from the live site without it and was accepted | [web/errors.js](web/errors.js), [report.ts](convex/utils/report.ts) |

Every key is optional. Without one, that feature says it is off and the rest works.

## Why you can trust the answer

**One file decides what fits.** [web/core.js](web/core.js) measures the piece against walls, doorways and other furniture. The browser runs it to answer you. Convex imports the same file and runs it again before it saves. No AI has a say in it.

**A size is copied, never guessed.** Plain code finds the name, price and size in the text of the shop's page ([find.ts](convex/utils/find.ts), [main.ts](convex/utils/main.ts)) and turns the words into numbers ([sizes.ts](convex/utils/sizes.ts)). The same text always gives the same size. A language model says only whether the page sells one piece of furniture, and helps with its kind and colour. Two sizes that disagree, or a range, count as no size. Then you are asked.

**You can see where a size came from.** The card says "The size is from the shop's page" or "You gave the size".

**Ask can't break the room.** The model only suggests. A change that doesn't fit is refused, and the model is told why, up to three tries in all ([ask.js](ask.js)).

**Two people can't undo each other by accident.** Each save names the version it was built on. An old one is refused, and the page brings the two together. If both moved the same piece, theirs shows and yours is one press away ([rooms.ts](convex/rooms.ts), [web/live.js](web/live.js)).

**Paid calls are capped.** One house can read 12 links an hour, and the whole site 200 a day. Ask and speaking have their own limits ([limits.ts](convex/utils/limits.ts)).

## The test of real links

Twenty product links from eight shops were chosen before the app had read one: 12 to develop with and 8 held out. The list has a published fingerprint, and the test refuses to run if the list changes. All were read live through Firecrawl on 23 December 2026.

| Held-out links | Read right | Asked for the size | Failed | Wrong |
| ---: | ---: | ---: | ---: | ---: |
| 8 | 5 | 2 | 0 | 1 |

- **An AI agent checked these, not a person.** It compared each answer with the page's text as Firecrawl returned it. A page Firecrawl misread would pass.
- **The wrong one** was an Amazon sofa. The page gives two sizes that disagree, and the app filled in a depth and a height from the wrong one. Now it fills in neither and asks. The 8 links were not run again, so we claim no better number.
- **The script alone can't see that mistake.** Its own line has no "wrong" in it, because it had no truth for that page. Don't quote that line without this table.
- **Readings used to vary.** Of three fresh readings made for the film, one was right and two asked for the size: a language model chose the lines, and chose differently each time. Now plain code finds them. Eight fresh readings since, of the app's three example links, were all right. That is a check of the repair, not a new score.

**Eight new links, 24 December 2026.** The sizes were right on all 6 pages that could be checked. The other two were a page Target had deleted, where the app said it couldn't read it, and one from CB2 that we couldn't check, because the shop blocked us. All eight were chosen beforehand, with sofas, tables, a desk, chairs and a bed. Of the 6 prices, 4 were right, 1 was not read and 1 was wrong: $1,998 at West Elm buys a set of two chairs, and the app showed it as the price of one. The app now leaves such a price out; that was fixed after the test, on made-up pages, and not read live again. By our rule, where a wrong price makes the whole link wrong, that is 5 right, 1 wrong, 1 failed (Target) and 1 unchecked (CB2). An agent checked the pages before the run. After it, the builder, who is not an independent tester, compared the six with the shops' pages, with the app's answers in view, and reported that every size and price the app gave matched. The West Elm price still counts as wrong, because it is for two.

Every link, the rules and the full tables: [docs/links.md](docs/links.md) and [docs/fresh-links.md](docs/fresh-links.md).

## What is faked

The full list is [docs/FAKED.md](docs/FAKED.md). The three that matter most:

- **The 3D shape is not the product.** It is our nearest model of that type, stretched to the real size. The card says so.
- **The sample house and its catalog are made up**, prices included. The app labels them as samples.
- **The scan on the landing page is an illustration.** The iPhone scanner builds for iOS devices without signing and has run in a simulator. It has never run on a real iPhone or scanned a real room.

## What it can't do yet

- It checks whether a piece fits where it stands. It doesn't know if it gets through the front door or up the stairs.
- It treats every piece as a plain box. An L-shaped sofa takes up the whole rectangle.
- A shop can change its page, or write a size in a way our code doesn't know. Then you type the size. An answer is kept for a day.
- The three example links are read from the shop's page like any other link, once a day at most for the whole site; everyone else that day gets the same reading. If a page can't be read then, the app falls back on a saved reading of 23 December 2026 until 15 January 2027, and the card says that it is saved, not live. On 24 December 2026 each of the three was pressed once on the live site: all three were read from the shop's page, in 2 to 4 seconds. The fallback has only been tried locally, against a stand-in.
- A shop can refuse to be read. None of our 20 links was refused through Firecrawl on 23 December.
- Only prices in US dollars count in a sum. Others are shown.
- There are no accounts. Anyone with an edit link can change the house; a view-only link can only look. An editor can replace either link. For an edit link, first make and open a working replacement, then finish there; until then the old link works and anyone holding it can retrieve the replacement. The current editor can cancel an unfinished replacement. After finishing, the old link stops opening the house, but people may keep what they already saw. Both replacement flows were tested locally and on the live site with anonymous test houses.
- Phone tests: the builder reported the live site worked on an iPhone 16 Pro, including a voice request for green walls. The builder also reports that another person tried a furniture link, moving an item and that voice request on a phone, and all worked. We have no direct notes from that person or phone model, browser, test date or shop link; Android is unconfirmed (`docs/live-runs.md`).

## Run it yourself

You need Node 22.18 or later.

1. `npm install`
2. `npm run convex` starts a local Convex, with no account. Leave it running.
3. In a second terminal: `npm start`, then open http://localhost:8787/?showroom

Step 2 is optional. Without it there are no links, sharing or live sync, and the house works as before. On the bare address, a first visit shows the landing page: a box for a sofa's link, the scan film, then one real sofa followed through the app, step by step, with the partner that does each step.

**Partner keys** live in Convex, never in this repo or a browser. With step 2 running, `npx convex env set FIRECRAWL_API_KEY` asks for the value. The others are `ASSEMBLYAI_API_KEY` and `SENTRY_DSN`. Ask uses `AI_PROXY_URL` and `AI_PROXY_TOKEN`: any address that speaks the OpenAI chat format.

**Ask without Convex.** Put `AI_PROXY_URL` and `AI_PROXY_TOKEN`, or `ANTHROPIC_API_KEY`, in `.env.local`, which git ignores. If both are set, the proxy is used; `AI=claude` switches and `AI=off` turns it off. With neither, a simple built-in planner answers. That local server has no login, so keep it on a private network: whoever reaches it can spend your credit.

**Tests**

| Command | What it checks |
| --- | --- |
| `npm run check` | Formatting of the backend, linting of all our code, types, then `npm test`. GitHub runs this on every push |
| `npm test` | The fit rules, the models, Ask, reading sizes and prices, merging two people's changes, what an error report may hold, and that a view-only link can't change a house, for every function a browser can call |
| `npm run test:convex` | The whole backend on a local Convex, with stand-ins for Firecrawl, the AI, AssemblyAI and Sentry |
| `npm run test:accessibility` | Automated axe checks of five local screens at desktop and phone viewport sizes, with reduced motion on and off; manual checks remain |
| `node tools/play-share.mjs` | Two browser windows in one house, both editing, or one that can only look. Add `--real` for a real local Convex; the partners stay stand-ins |
| `node tools/play-sound.mjs` | Listens to both pages: nothing before a tap, each cue once, muted, hidden and listening are silent |
| `node tools/links-test.mjs` | The link test on a stand-in, to prove the tool. `--live` runs the real one, which costs money |

## Your own catalog, and the iPhone scanner

**Catalog.** Replace `web/catalog.json`. Each item needs `sku`, `name`, `type`, `price`, `w`, `d`, `h` (metres). Optional: `color` (#rrggbb), `tags`, `url` (https) and `model` (a GLB inside `web/`, facing +Z). Types: sofa, armchair, chair, coffee table, dining table, nightstand, desk, shelf, sideboard, bed, lamp, rug, tv, plant. The sample's 35 pieces are at `/catalog-sheet.html`. After changing a shape in `tools/models/pieces.mjs`, run `npm run models`, `node tools/make-cards.mjs` and `node tools/make-landing.mjs pack`.

**Scanner.** It builds with Xcode 27.3 and has run in an iPhone simulator, which has no LiDAR. It has never run on a real device or scanned a real room. A real home of eleven rooms, scanned with Apple RoomPlan and published by Apple as sample data, opens in HouseOS with its walls, doors, windows and pieces in place (`test/apple-home.json`). That scan was not made with our app. It shows that a RoomPlan scan opens correctly, not that our app can scan or join rooms on a phone.

It needs a Mac with Xcode and an iPhone Pro (12 Pro or later) or a LiDAR iPad Pro, on iOS 17 or later. `brew install xcodegen`, then `cd ios && xcodegen && open RoomMakeover.xcodeproj`. Pick your team, change the bundle ID and run it on the device. It offers the live site; for your own computer, enter the address `npm start` prints for the iPhone app. Running `xcodegen` again clears the team and bundle ID you picked.

Its tests need no device: `cd ios && xcodebuild test -project RoomMakeover.xcodeproj -scheme RoomMakeover -destination 'platform=iOS Simulator,name=iPhone 17 Pro'`. With `TEST_RUNNER_HOUSEOS_URL='http://localhost:8787/?showroom'` in front and `npm start` running, they also open a scan in the real page.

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
| [HANDOFF.md](HANDOFF.md), [DESIGN.md](DESIGN.md) | How the parts work, and how it should look. Paths in them, and in code comments, under `docs/design/`, `.design/` and `factory/` are working notes that are not in this repository |

## Licence

Our code is under the [MIT licence](LICENSE). Work by others keeps its own: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
