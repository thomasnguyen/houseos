<h1 align="center"><img src="docs/readme/banner.avif" alt="HouseOS. Paste a sofa link. See if it fits, and gets in. Beside the words, an illustration drawn from the sample scan: a drawn phone sweeps the room, points and wire boxes fill it, the floors and walls rise, the lamps come on and the lit house turns. No phone measured these dots." width="880"></h1>

<p align="center">
  <a href="https://buildbreak.sh"><img src="https://img.shields.io/badge/%F0%9F%9B%8B%EF%B8%8F%20Build%20Break-week%202-ffb456?style=for-the-badge&labelColor=12141f" alt="Build Break, week 2"></a>
  <a href="https://www.convex.dev"><img src="https://img.shields.io/badge/Built%20on-Convex-8fb0ff?style=for-the-badge&labelColor=12141f&logo=convex&logoColor=ffffff" alt="Built on Convex"></a>
  <a href="#3-ask-and-only-what-fits-gets-in"><img src="https://img.shields.io/badge/AI%20by-Hedra%2C%20live-ff9ec4?style=for-the-badge&labelColor=12141f" alt="AI by Hedra, live"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-f4ead9?style=for-the-badge&labelColor=12141f" alt="License: MIT"></a>
  <a href="https://determined-okapi-225.convex.site/?showroom"><img src="https://img.shields.io/badge/%E2%96%B6%20Live-determined--okapi--225.convex.site-ff6b5e?style=for-the-badge&labelColor=12141f" alt="Live at determined-okapi-225.convex.site"></a>
</p>
<p align="center">
  <a href="https://www.convex.dev"><img src="docs/readme/logo-convex.svg" alt="Convex" height="52"></a>
  <a href="https://firecrawl.dev"><img src="docs/readme/logo-firecrawl.svg" alt="Firecrawl" height="52"></a>
  <a href="https://www.assemblyai.com"><img src="docs/readme/logo-assemblyai.svg" alt="AssemblyAI" height="52"></a>
</p>
<p align="center">
  <a href="https://www.hedra.com"><img src="docs/readme/logo-hedra.svg" alt="Hedra" height="52"></a>
  <a href="https://sentry.io"><img src="docs/readme/logo-sentry.svg" alt="Sentry" height="52"></a>
  <a href="https://photon.codes"><img src="docs/readme/logo-photon.svg" alt="Photon" height="52"></a>
</p>
<p align="center">
  <a href="https://supermemory.ai"><img src="docs/readme/logo-supermemory.svg" alt="Supermemory" height="52"></a>
  <a href="https://workos.com"><img src="docs/readme/logo-workos.svg" alt="WorkOS" height="52"></a>
  <a href="https://www.revyl.com"><img src="docs/readme/logo-revyl.svg" alt="Revyl" height="52"></a>
</p>
<p align="center">
  <img src="https://img.shields.io/badge/three.js-r160-1c2030?style=for-the-badge&labelColor=12141f&logo=threedotjs&logoColor=ffb456" alt="three.js r160">
  <img src="https://img.shields.io/badge/TypeScript-7-1c2030?style=for-the-badge&labelColor=12141f&logo=typescript&logoColor=8fb0ff" alt="TypeScript 7">
  <img src="https://img.shields.io/badge/Node-22-1c2030?style=for-the-badge&labelColor=12141f&logo=nodedotjs&logoColor=ffb456" alt="Node 22">
  <a href="https://github.com/thomasnguyen/houseos/actions/workflows/checks.yml"><img src="https://github.com/thomasnguyen/houseos/actions/workflows/checks.yml/badge.svg" alt="CI status"></a>
</p>

**Paste a sofa link. See if it fits your home, and through the door.**

The sofa fits the room. It won't fit through the door. Everyone finds that out on delivery day, after weeks of arguing about it with the people they live with. HouseOS settles both before you pay. Paste a link from a furniture shop: it reads the real size from the shop's own page, stands the piece in a lit 3D copy of your home, checks your doors on the way in, and answers in one line: "Fits the kids' room, but not through the door. Its smallest side is 82.9 cm, and the door is 80 cm wide." Send the house to the person you live with and move things together, live. Or ask for a change in words, and watch the room change, because even the AI is only allowed to suggest what fits.

Built for week 2 of [Build Break](https://buildbreak.sh), on [Convex](https://www.convex.dev), [Firecrawl](https://firecrawl.dev), [AssemblyAI](https://www.assemblyai.com), [Hedra](https://www.hedra.com), [Sentry](https://sentry.io), [Photon](https://photon.codes), [Supermemory](https://supermemory.ai), [WorkOS](https://workos.com) and [Revyl](https://www.revyl.com) ([how it was built](#how-it-was-built)). Reviewing it? [Two minutes with it](#try-it-in-two-minutes), then [the proof](#proof-not-promises), [what is faked](docs/FAKED.md) and [what it can't do yet](#what-it-cant-do-yet).

> **The AI in HouseOS runs on [Hedra](https://www.hedra.com), live, on a wallet we paid for ourselves: the full $20.** Type or say "give the living room a makeover" and GLM-5.3 on Hedra plans the whole room. In our ten live requests it took 1.7 to 5.3 seconds and about half a cent each. Our fit check then tests every change before it gets in. See [the code](convex/hedra.ts) and [the live runs](docs/live-runs.md#ask-on-hedra).

**[Open the app](https://determined-okapi-225.convex.site/?showroom)** · **[Watch the film, 69 seconds](https://youtu.be/Hmp9KuSNq0o)** · [Build log](hackathon.md) · [The test of real links](docs/links.md) · [What has run against the real partners](docs/live-runs.md) · [How it changed, in pictures](docs/progress.md)

![The kids' room with the KIVIK sofa standing in it and the door marked red, 80 cm door. The card says: Fits the kids' room, but not through the door. Its smallest side is 82.9 cm, and the door to the kids' room is 80 cm wide. Then the loop shows how it got there: IKEA's KIVIK link is pasted and read, KIVIK sofa, 227 × 94.9 cm, 82.9 cm high, $1,299, and Find a place for it stands the sofa in the room. The reading is the saved one of 23 December 2026; the fit and the door are checked as it plays.](docs/readme/door.avif)

*The reading of the IKEA page was made through Firecrawl on 23 December 2026 and is replayed here, as the app itself does when a page can't be read that day. The fit, the path and the door are worked out by the app's own rules as the loop plays. The 3D shape is our nearest model, stretched to that size.*

### Try it in two minutes

1. [Open the kids' room](https://determined-okapi-225.convex.site/?focus=room:Kids%27%20room), press **Try a sofa**, pick **IKEA Kivik**, then **Find a place for it**. There is room for it, and the door is marked in red.
2. Press **Share this house** and open the link on your phone. Move a chair on one screen and watch the other.
3. Press **Ask** and type, or say, "Make the walls green". Hedra answers, usually in 2 to 5 seconds.
4. Now try to break it: drag the sofa into a doorway. It is refused, and told why.

No sign-up needed. The sample house, its catalog and its prices are made up, and the app says so. The three example links are real pages of real shops; they are read live at most once a day for the whole site, and otherwise shown from a saved reading that the card dates.

## Why HouseOS exists

1. **The shop tells you to measure, because it knows this goes wrong.** IKEA Japan's answer to "Can I check in advance whether a sofa will fit into my home?" is: "Before buying a sofa, check the package dimensions and the route into your home. Large packages, such as those for sofas, may not fit through the route to your room." ([IKEA customer service](https://www.ikea.com/jp/en/customer-service/knowledge/articles/1f2d4be4-2828-4661-b096-703dd8575ege.html)). Sofology's "Will it fit?" guide asks you to "map out the path from the van to your room, noting every doorway, hallway and tight corner", measure stairs at their narrowest point and lifts inside and at the door, and says that when a sofa "is a tighter squeeze than expected" on delivery day the team arranges a second attempt ([Sofology](https://www.sofology.co.uk/will-it-fit)). The measuring is the buyer's job, with a tape, on the day they are most excited about the sofa.
2. **A piece that comes back is expensive for everyone.** Retailers expected 15.8% of 2025 sales in the United States to be returned, $849.9 billion, and 19.3% of online sales ([NRF and Happy Returns, 2025 Retail Returns Landscape](https://nrf.com/media-center/press-releases/consumers-expected-to-return-nearly-850-billion-in-merchandise-in-2025), from surveys of 2,006 consumers and 358 e-commerce professionals). That report does not say how many of those are a sofa that didn't fit, and we found no independent count of that, so we don't claim one.

What HouseOS does with this:

- **Measure once, in the shop's own words.** The size is copied from the product page, never guessed. If the page is unclear, you are asked, and the card says which it was.
- **Check known doors and the spot.** Known doors on the way in, room to open them, and a clear path left to everything else in the room.
- **One set of rules for everybody.** Your hand, a shop's link, the person you live with and the AI all get the same answer from the same code, and none of them can talk their way past it.

## Features

| | |
|---|---|
| **The door** | Paste a link and the piece stands in the room at its real size. If it won't get in, the door that stops it is marked red, with the two numbers that decide it. |
| **One judge of what fits** | One file measures every piece against walls, doorways, paths and other furniture. The browser runs it as you drag; Convex runs it again before it saves. |
| **Live, together** | One link puts two people in the same house. A move in one window shows in the other, and nobody's save can silently undo another's. |
| **Ask** | "Make it cosier for movie nights, under $500." Hedra's AI proposes; the same rules decide. Lit helpers carry each change into the room. |

### 1. Paste a link

- **The shop's page, read for real.** [Firecrawl](convex/firecrawl.ts) opens the product page and hands back its text. Plain code finds the name, the price and the size in that text ([find.ts](convex/utils/find.ts), [sizes.ts](convex/utils/sizes.ts)), so the same page always gives the same size. A language model says only whether the page sells one piece of furniture, and helps with its kind and colour. Two sizes that disagree, a range, or a price for a set of two count as unknown: then you are asked, and the card says "You gave the size".
- **Tested on shops, not on demos.** Twenty product links from eight shops were chosen before the app had read one, 12 to build with and 8 held out, and read live on 23 December 2026. Of the 8 held out, 5 were read right, 2 asked for the size, 1 was wrong (an Amazon page with two sizes that disagree, which the app now treats as unknown). Eight new links on 24 December: the size was right on all 6 pages that could be checked, and one price was wrong, a West Elm price for two chairs shown as the price of one, which the app now leaves blank. By our stricter rule, which also wants the price, that is 5 right, 1 wrong, 1 failed and 1 unchecked. An AI agent checked the readings against the page text, not a person. Every link and every rule: [docs/links.md](docs/links.md) and [docs/fresh-links.md](docs/fresh-links.md).
- **Through the door.** The app follows the doors from outside, or from the stairs, to the room, takes the easiest way in, and marks the door that is too narrow. It checks the piece in one part, carried straight. Stairs, corners and legs that come off are not checked, and the card says so.
- **Three example links** from real shops sit over the box: two that fit and one that doesn't.

### 2. Move things, and be told why not

Pick a piece up, turn it, lock it, swap it, undo it. Every refusal says why: "That's through the wall", "The coffee table is in the way", "That blocks the door". Tap a piece and **Things that fit here** tries every catalog piece of the same kind at that spot, with the room's sum updating as you try them. The catalog and its prices are samples, and the panel says so.

<table>
<tr>
<td width="50%"><img src="docs/readme/refused.avif" alt="The armchair is dragged at the coffee table. It stops short with a red mark, and the line says: The coffee table is in the way. Let go, it springs back to the last spot that fit; undo puts it home."></td>
<td width="50%"><img src="docs/readme/swap.avif" alt="A tap on the sofa opens Things that fit here, 4 of 4 sofas. Trying the low lounge sofa in plum lands it in the room with its price, then the slim two-seater; the room's sum in the bar follows each swap. Sample catalog, prices made up."></td>
</tr>
</table>

### 3. Ask, and only what fits gets in

Press the lamp and type, or speak. The request, the room and its pieces go to the model, which answers with changes, never with the room itself. Each change goes through the same fit rules as a drag; one that doesn't fit is refused, the model is told why, and it may try again, three rounds at most ([ask.js](ask.js)). Lit helpers then carry the changes into the room, each named for the piece it brings. They are the page's own drawing of the answer, not separate AIs.

- **The model** is GLM-5.3 on [Hedra](convex/hedra.ts), live since 26 December 2026 on a prepaid wallet we put $20 in. It made the right change on 24 of 24 tries of our 12 test requests. The same ten requests on the live site took a middle time of 7 seconds on 24 December, on gpt-oss-120b, and 2.3 on Hedra; the slowest went from 58 to 5.3 ([what happened](docs/live-runs.md#ask-on-hedra)). An agent, not a person, read the answers. When Hedra is slow, down or out of credit, gpt-oss-120b on Cloudflare Workers AI answers instead, or on AssemblyAI's LLM Gateway if that key is set.
- **Speaking** goes through [AssemblyAI](convex/assemblyai.ts): the browser streams straight to it with a token that opens speech to text only and must be used within a minute. The key never leaves Convex. One person said "Make the walls green" into a real microphone on the live site on 24 December 2026 and reported that it was heard right and the walls changed.
- **With no AI set up,** a simple built-in planner answers.

![In the living room, the lamp is pressed and Give the living room a makeover is typed. The card says Changing the living room, 0 of 6. Lit helpers named Armchair, Sofa, Sideboard, Rug and Lamp carry the pieces in and set them down, the walls turn rose, and the card totals the request at $1,460 over the sample prices, with Show before and Undo all. The reply is the one the live site gave on 24 December 2026, replayed; its 36-second wait is cut.](docs/readme/ask.avif)

*The reply is a real one, given by the live site to this request on 24 December 2026 and kept in `test/ask-live.json`. It is replayed here, not asked again, and the wait is cut from 36 seconds to about one. The helpers are drawn by the page as the answer is set down.*

### 4. Together, live

One button copies a link. Whoever opens it is in the same house, and a move in one window shows in the other. There are no accounts: an edit link can change the house and a view-only link can only look, and the editor can replace either. Each save names the version it was built on, so an old one is refused and the page brings the two together; if both moved the same piece, theirs shows and yours is one press away. Visitors are given names and colours by the server.

<table>
<tr>
<td width="66%"><img src="docs/readme/together.avif" alt="The living room on a shared link, Shared, 3 others here. Juniper, Indigo and Saffron, three other pages of the app driven by a script, hold the armchair, the sofa and the plant, then set them down twice each; each piece carries the name of whoever holds it, and the camera turns slowly."></td>
<td width="34%"><img src="docs/readme/phone.avif" alt="The same shared house on a phone: Shared, 2 others here, and Juniper and Indigo, two script-driven pages, hold the armchair and the sofa and set them down; the phone shows each move as it is saved."></td>
</tr>
</table>

*The other visitors are real pages of the app played by a script, with nobody at them. The Convex in these two loops is the local stand-in that runs the same fit check before it saves; the live site was not loaded to film them.*

### 5. Your own home

Under **Your own house**, enter the width, length and ceiling height of an empty rectangular room, in metres or feet, with up to two doors; or open a scan file. A real home of eleven rooms, scanned with Apple's RoomPlan and published by Apple as sample data, opens with its walls, doors, windows and pieces in place (`test/apple-home.json`). That scan was not made with our app.

![Apple's RoomPlan sample home opening in HouseOS from its scan file: the house menu, then Your own house and Open a scan file; the floors are drawn as a plan, the walls rise, 88 pieces move in and every room gets a ceiling light.](docs/readme/yourhome.avif)

*Apple's sample home, eleven rooms scanned with RoomPlan and published by Apple as sample data, opening from `test/apple-home.json`. The file picker was answered by the filming script. The scan has no lamps, so the app gives each room a ceiling light.*

## Proof, not promises

| Claim | Measured |
| --- | --- |
| Rectangle overlap | 20,000 synthetic rectangle pairs agree with an independent polygon library (`test/geometry.test.cjs`) |
| Door orientation rule | 3,000 synthetic boxes and openings agree with a separate 90-degree orientation calculation (`test/core.test.js`); this is not a delivery test |
| A view-only link can't change anything | 16 of 16 functions refuse it, and so did the live site, five times out of five (`test/access.test.mjs`) |
| Paid service limits | 18 limits checked; requests beyond the limits do not reach a partner (`tools/play-convex.mjs`) |
| Automated accessibility | axe found no WCAG 2.2 A or AA violation in 66 screen states, down to 320 px wide; manual review remains (`tools/check-accessibility.mjs`) |

**One file decides what fits.** [web/core.js](web/core.js) measures the piece against walls, doorways, paths and other furniture. The browser runs it to answer you. Convex imports the same file and runs it again before it saves ([rooms.ts](convex/rooms.ts)), so a forged request can't put a sofa through a wall. No AI has a say in it.

**Paid calls are capped.** One house can read 12 links an hour, and the whole site 200 a day. Ask and speaking have their own limits ([limits.ts](convex/utils/limits.ts)). Every shape a browser may send is checked in one file ([shapes.ts](convex/utils/shapes.ts)).

**Errors are reported, not people.** Browser errors go to Sentry rebuilt from a short list of allowed fields, with the house's links, the shop's link and what you asked cut out. We caught the library asking for visitors' IP addresses and switched that off. A partner that fails on the server is reported by its name, the kind of trouble and the HTTP status, nothing else ([web/errors.js](web/errors.js), [report.ts](convex/utils/report.ts)).

## How it was built

Plain JavaScript and [three.js](https://threejs.org) in the browser, with no build step; the backend is TypeScript on [Convex](https://www.convex.dev), which also serves the site. The whole thing was built between 22 and 26 December 2026; the [build log](hackathon.md) has each step with its commits.

| Partner | Its job here | State | Where to look |
| --- | --- | --- | --- |
| Convex | Saves a house room by room, syncs it live, shows who else is there, runs every server job, and checks the fit again before it saves. Three components: the rate limiter, Photon, and static hosting to serve the site | Live, 24 December 2026 | [schema.ts](convex/schema.ts), [rooms.ts](convex/rooms.ts), [products.ts](convex/products.ts), [presence.ts](convex/presence.ts), [convex.config.ts](convex/convex.config.ts) |
| Firecrawl | Opens the shop's page and gives us its text. Our code finds the name, price and size in it | Live on 23 December 2026: [20 links from 8 shops](docs/links.md), and 8 more on 24 December | [firecrawl.ts](convex/firecrawl.ts), [page.ts](convex/utils/page.ts) |
| Hedra | Runs GLM-5.3, the model that plans the changes in Ask. It proposes, and our fit check decides | Live on 26 December 2026, on $20 we paid ourselves: ten requests on the live site, answered in 1.7 to 5.3 seconds | [hedra.ts](convex/hedra.ts), [model.ts](convex/model.ts) |
| AssemblyAI | Turns speech into words in the Ask box. The browser gets a token that must be used within a minute, never the key | Live on 23 December 2026, one computer-spoken phrase; on 24 December, one person reported a real-microphone test worked | [assemblyai.ts](convex/assemblyai.ts), [voice.ts](convex/voice.ts), [web/voice.js](web/voice.js) |
| Sentry | Gets errors from visitors' browsers and failed partners from the server, each rebuilt first without anything personal | Live on 23 December 2026, one report. It asked Sentry to note the visitor's internet address; that is switched off, and on 24 December a second report went from the live site without it and was accepted | [web/errors.js](web/errors.js), [report.ts](convex/utils/report.ts) |
| Photon | Carries text messages. Send HouseOS your house's link once, then any shop's link, and it writes back whether the piece fits | Live on 26 December 2026: one person texted a house's link and an IKEA sofa's over iMessage, and was told that it fits and goes through the doors | [photon.ts](convex/photon.ts), [chats.ts](convex/chats.ts), [texting.ts](convex/utils/texting.ts) |
| Supermemory | Keeps what a household asked for and hands the next Ask what it learned, like "we have a cat". Each house has its own namespace, and anyone who can edit the house can see it or clear it | Live on 26 December 2026: a cat was remembered, shown and cleared on the live site | [supermemory.ts](convex/supermemory.ts), [memory.ts](convex/memory.ts) |
| WorkOS | Optional sign-in with AuthKit, so the houses you keep are there on another device. Convex checks the token itself and stores no name or email | Live on 26 December 2026 | [workos.ts](convex/workos.ts), [accounts.ts](convex/accounts.ts), [web/account.js](web/account.js) |
| Revyl | Opens the live site on an iOS simulator in the cloud and tries a sofa, from plain sentences and the screen alone | Live, 25 December 2026: one run, four checks passed | [verify/iphone.mts](verify/iphone.mts) |

Every key is optional. Without one, that feature says it is off and the rest works.

**What is faked.** The full list is [docs/FAKED.md](docs/FAKED.md). The three that matter most: the 3D shape is not the product but our nearest model of that type, stretched to the real size, and the card says so; the sample house and its catalog are made up, prices included, and are labelled as samples; the scan on the landing page is an illustration.

**Tests.**

| Command | What it checks |
| --- | --- |
| `npm run check` | Formatting of the backend, linting of all our code, types, then `npm test`. GitHub runs this on every push |
| `npm test` | The fit rules, the models, Ask, reading sizes and prices, merging two people's changes, what an error report may hold, and that a view-only link can't change a house, for every function a browser can call |
| `npm run test:convex` | The whole backend on a local Convex, with stand-ins for Firecrawl, the AI, AssemblyAI and Sentry |
| `npm run test:accessibility` | Automated axe checks of nine local screens at three widths, with reduced motion on and off; manual checks remain |
| `npm run test:keyboard` | The main journey with a keyboard alone: paste a link, read the answer, keep the sofa, undo it |
| `node tools/play-share.mjs` | Two browser windows in one house, both editing, or one that can only look. Add `--real` for a real local Convex; the partners stay stand-ins |
| `node tools/play-sound.mjs` | Listens to both pages: nothing before a tap, each cue once, muted, hidden and listening are silent |
| `node tools/links-test.mjs` | The link test on a stand-in, to prove the tool. `--live` runs the real one, which costs money |

## What it can't do yet

- It checks known doors for the piece in one part, carried straight. Beds and rugs are not checked because their packed shape can differ. The card flags missing or partial routes. You can enter a stairway or hallway opening's width and height for a separate straight-opening check; stair slopes, landings, corners and lifts are not checked.
- It treats every piece as a plain box. An L-shaped sofa takes up the whole rectangle.
- A shop can change its page, or write a size in a way our code doesn't know. Then you type the size. An answer is kept for a day. A shop can also refuse to be read; none of our 20 links was refused through Firecrawl on 23 December 2026.
- The three example links are read from the shop's page like any other link, once a day at most for the whole site; everyone else that day gets the same reading. If a page can't be read then, the app falls back on a saved reading of 23 December 2026 until 15 January 2027, and the card says that it is saved, not live. On 24 December 2026 each of the three was pressed once on the live site: all three were read from the shop's page, in 2 to 4 seconds. The fallback has only been tried locally, against a stand-in.
- Readings used to vary: of three fresh readings made for the earlier film, one was right and two asked for the size, because a language model chose the lines and chose differently each time. Now plain code finds them. Eight fresh readings since, of the app's three example links, were all right.
- Only prices in US dollars count in a sum. Others are shown. A price for a set is left blank.
- Ask is slow sometimes. Most answers take 4 to 25 seconds; the slowest of 11 on 24 December took 58. A slow call now gets a second one beside it with preference for the main model until its waiting window expires; on the same 12 live requests the median was 9 seconds and the slowest went from 49 to 29 ([relay.ts](convex/utils/relay.ts)).
- There are no accounts. Anyone with an edit link can change the house; a view-only link can only look. An editor can replace either link. For an edit link, first make and open a working replacement, then finish there; until then the old link works and anyone holding it can retrieve the replacement. The current editor can cancel an unfinished replacement. After finishing, the old link stops opening the house, but people may keep what they already saw. Both replacement flows were tested locally and on the live site with anonymous test houses.
- Phone tests: the builder reported the live site worked on an iPhone 16 Pro, including a voice request for green walls, and reports that another person tried a furniture link, moving an item and that voice request on a phone, and all worked. We have no direct notes from that person, or the phone model, browser, date or shop link. Android is unconfirmed ([docs/live-runs.md](docs/live-runs.md)).
- Older measured rooms without a ceiling measurement still do not check height. Furniture taller than an entered ceiling is refused.
- The iPhone scanner is not released. The scan in the landing page and in these loops is a sample.

## Run it locally

You need Node 22.18 or later.

```bash
npm install
npm run convex     # a local Convex, no account; leave it running
npm start          # in a second terminal, then open http://localhost:8787/?showroom
```

The second step is optional. Without it there are no links, sharing or live sync, and the house works as before. On the bare address, a first visit shows the landing page: a box for a sofa's link, the scan film, then one real sofa followed through the app, step by step, with the partner that does each step.

**Partner keys** live in Convex, never in this repo or a browser. With the local Convex running, `npx convex env set FIRECRAWL_API_KEY` asks for the value. The others are `ASSEMBLYAI_API_KEY` for speech, `SENTRY_DSN`, for Ask `HEDRA_API_KEY`, with `AI_PROXY_URL` and `AI_PROXY_TOKEN` or `ASSEMBLYAI_LLM_KEY` as its backup, and for texting `PHOTON_PROJECT_ID`, `PHOTON_API_KEY`, `PHOTON_WEBHOOK_SECRET` and `PHOTON_TELEGRAM_BOT`.

**Ask without Convex.** Put `AI_PROXY_URL` and `AI_PROXY_TOKEN`, or `ANTHROPIC_API_KEY`, in `.env.local`, which git ignores. If both are set, the proxy is used; `AI=claude` switches and `AI=off` turns it off. With neither, a simple built-in planner answers. That local server has no login, so keep it on a private network: whoever reaches it can spend your credit.

```bash
npm run check      # format, lint, types and tests
```

## Your own catalog, and the iPhone scanner

**Catalog.** Replace `web/catalog.json`. Each item needs `sku`, `name`, `type`, `price`, `w`, `d`, `h` (metres). Optional: `color` (#rrggbb), `tags`, `url` (https) and `model` (a GLB inside `web/`, facing +Z). Types: sofa, armchair, chair, coffee table, dining table, nightstand, desk, shelf, sideboard, bed, lamp, rug, tv, plant. The sample's 35 pieces are at `/catalog-sheet.html`. After changing a shape in `tools/models/pieces.mjs`, run `npm run models`, `node tools/make-cards.mjs` and `node tools/make-landing.mjs pack`.

**Scanner.** It builds with Xcode 27.3 and has run in an iPhone simulator, which has no LiDAR.  It needs a Mac with Xcode and an iPhone Pro (12 Pro or later) or a LiDAR iPad Pro, on iOS 17 or later. `brew install xcodegen`, then `cd ios && xcodegen && open RoomMakeover.xcodeproj`. Pick your team, change the bundle ID and run it on the device. It offers the live site; for your own computer, enter the address `npm start` prints for the iPhone app. Running `xcodegen` again clears the team and bundle ID you picked.

Its tests need no device: `cd ios && xcodebuild test -project RoomMakeover.xcodeproj -scheme RoomMakeover -destination 'platform=iOS Simulator,name=iPhone 17 Pro'`. With `TEST_RUNNER_HOUSEOS_URL='http://localhost:8787/?showroom'` in front and `npm start` running, they also open a scan in the real page.

## Project map

| Path | Job |
| --- | --- |
| [web/core.js](web/core.js) | Rooms, scans, and the one check of what fits |
| [convex/](convex) | The backend. Each file starts by saying what it does |
| [web/link.js](web/link.js), [web/live.js](web/live.js), [web/share.js](web/share.js) | The pasted link and its answer, the live house, the share button and who is here |
| [web/house.js](web/house.js), [web/theme.js](web/theme.js) | The 3D house at night, and its colours and light |
| [web/arrange.js](web/arrange.js), [web/dock.js](web/dock.js), [web/lamp.js](web/lamp.js), [web/hands.js](web/hands.js) | Moving pieces, the bar at the bottom, Ask, and the helpers that carry its answer in |
| [web/sound.js](web/sound.js), [web/landing/foley.js](web/landing/foley.js) | The sound: the engine, the showroom's cues and the button, and the landing film's. The button recordings are MIT (`THIRD-PARTY-NOTICES.md`) |
| [web/landing.html](web/landing.html), [web/workbench.html](web/workbench.html) | The landing page, and the older one-room editor |
| [server.js](server.js), [ask.js](ask.js) | The local web server, and the rules for an answer from Ask |
| [tools/](tools) | Tests that play the app, and the tools that made the models and pictures |
| [docs/readme/](docs/readme) | The loops on this page, filmed from the app on this computer with stand-ins for the partners |
| [HANDOFF.md](HANDOFF.md), [DESIGN.md](DESIGN.md) | How the parts work, and how it should look. Paths in them, and in code comments, under `docs/design/`, `.design/` and `factory/` are working notes that are not in this repository |

## Licence

Our code is under the [MIT licence](LICENSE). Work by others keeps its own: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
