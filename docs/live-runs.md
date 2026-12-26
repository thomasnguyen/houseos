# Starting the app, and what has run against the real partners

## Start
Two terminals, both in this folder.

```sh
npm run convex   # 1. a local Convex at http://127.0.0.1:3210, no account. Writes its address into .env.local
npm start        # 2. the app at http://localhost:8787. Reads that address from .env.local
```

A key goes into Convex and nowhere else. With `npm run convex` running, this asks for the value, so it stays out of your shell history:

```sh
npx convex env set FIRECRAWL_API_KEY     # or AI_PROXY_TOKEN, ASSEMBLYAI_API_KEY, SENTRY_DSN
```

## The partners
As of 24 December 2026. The tests use stand-ins on this computer, and a stand-in's answer is never a result.

| Partner | State | The one command that proves it | What it costs |
|---|---|---|---|
| Convex | **live, 24 December 2026,** at https://determined-okapi-225.convex.site. A script in Chrome used the three examples, one fresh IKEA link (right: 224.2 × 92.1 × 92.1 cm, $899) and two windows in one house | `npm run test:convex` | nothing |
| Firecrawl | **live, 23 December 2026.** The probe's IKEA sofa came back as on its page: 207 × 85.1 × 94 cm, $799. Twenty shop links after that, one of them with a wrong size: `docs/links.md` | `node tools/probe-partners.mjs firecrawl` | 1 page read: 5 credits |
| The AI behind Ask: GLM-5.3 on Hedra | **live, 26 December 2026.** Ten requests on the live site, all answered by it: see below. Its backup on Cloudflare Workers AI answered 11 on 24 December | `node tools/probe-partners.mjs ask` (added later, not yet run live) | 1 question, 1 to 5 model calls |
| AssemblyAI | **live, 23 December 2026.** A Mac's voice said "make the walls green", and "Make the walls green." came back; the same again through the live site's backend on 24 December. On 24 December, one person said "Make the walls green" into a real microphone on the live site and reported that it was heard right and the walls changed | `node tools/probe-partners.mjs assemblyai` | 1 session of a few seconds |
| Sentry | **live, 23 December 2026, with one fault, since fixed in the code.** It accepted one report, without the house's link in it. But that report asked Sentry to note the visitor's internet address. On 24 December the repair was confirmed from the live site: see below | `node tools/probe-partners.mjs sentry` (needs `npm start` too) | 2 events so far |

**The four probes spend money.** Each says what it will do and waits for you to type `spend`. Without a key it stops before asking anybody. The cap is 5 probes per
partner a day, written down before the call. They go through the app's own functions, so the app's limits count them too. `--convex <address>` picks another deployment.

After the next probe, replace that partner's state with the date and what happened, also when it failed.

**Sentry, 24 December 2026:** `node tools/check-live-sentry.mjs` opened the live page and intercepted a deliberately thrown error before it could reach Sentry. The request had no IP address field and did not ask Sentry to infer one. Run again with `--send`, it let that one made-up error through after the same checks, and Sentry answered 200. We have not looked at what Sentry stores.

- **Firecrawl:** compare the printed size and price with the page itself. The full test of twenty shop links is separate: `docs/links.md`. The probe's sofa is in neither of its sets.
- **AssemblyAI:** a Mac speaks "make the walls green" and the words that came back are printed. One person has since said it into a real microphone on the live site, and reported that it was heard right and the walls changed.
- **Sentry:** the error is thrown in a real page of a new house, and the probe fails if the report holds that house's link, or asks Sentry to note the visitor's internet address.
  It failed on that on 23 December 2026: this version of Sentry's library ignores `sendDefaultPii: false`. `web/errors.js` now says `dataCollection: { userInfo: false }`, which turned the request off when tried
  without sending anything. The report sent on 24 December (above) did not ask for it.

Spent on 23 December 2026: 57 page reads (46 for the probe and the link test, 3 for the film, 8 to check the repair described in `docs/links.md`), 1 speech session of a few seconds (30 seconds written down for it), 1 Sentry event.

**The three example links, live, 24 December 2026.** A script in Chrome pressed each once at https://determined-okapi-225.convex.site: 3 page reads.

| Example | Time | What the card said |
|---|---|---|
| IKEA Kivik | 3.6 s | Fits. 227 × 94.9 cm, 82.9 cm high, $1,299 |
| Article Timber | 2.4 s | Fits. 228.6 × 91.4 cm, 82.6 cm high, $1,299 |
| Crate sectional | 3.8 s | Doesn't fit there: a floor lamp is in the way. 317.5 × 162.6 cm, 63.5 cm high, $3,698 |

Each card said "Read from the shop's page on 24 December". We did not compare these three with the shops' pages again that day.

## Limits on what costs money
Each house has its own limit, and the whole site has two, one for the hour and one for the day, because anyone can make a new house (`convex/utils/limits.ts`).

| | One house, an hour | Whole site, an hour | Whole site, a day | The worst day |
|---|---|---|---|---|
| Firecrawl | 12 links | 40 links | 200 links | 200 page reads, 1,000 credits |
| The AI behind Ask | 20 questions | 80 questions | 400 questions | 2,000 model calls: 5 per question at the very most, usually 1 or 2 |
| AssemblyAI | 20 sessions | 40 sessions | 200 sessions | 200 minutes, 1 per session |

- The hour's limits can be used all at once and then fill up again over an hour, so 60 minutes can hold up to twice the number. A day here is a fixed 24 hours that starts at an hour of its own;
  any 24 hours that lie across two of them can hold up to twice the day's number.
- New houses: 20 at once, then 2 a minute, for the whole site.
- **A determined abuser can still use up an hour's allowance**, with four new houses, and the day's in about five hours. Links, Ask or speaking are then off for everyone until it fills up. Nobody signs in, so we can't tell
  one person from another. The money is capped; being open to all isn't guaranteed.
- A page read in the last 24 hours is given again without a new read. That costs nothing and still works when a limit is reached. The three example links are read
  once a day at most for the whole site, outside the visitors' limits, so they cost three reads a day at the most. Without a key, or when that reading fails, they show
  a saved one, marked as saved (`convex/utils/examples.ts`). On 24 December 2026 each of the three was pressed once on the live site: all three were read from the shop's page, in 2 to 4 seconds. The fallback has only been tried locally, against a stand-in.
- **What a page read costs: 5 Firecrawl credits**, 1 for the page and 4 because a model also answers questions about it (is this one piece of furniture, what kind, what colour) (https://docs.firecrawl.dev/billing, read on 23 December 2026). Firecrawl's own count on our reads also said 5,
  also when it answered from its own copy. A page the shop blocks costs nothing. So 57 reads came to at most 285 credits.

`npm run test:convex` uses the house's and the hour's limits up and checks that the refused calls send no request to a partner. It does not run into the day's limits.

## Putting a new version online
The live project is `houseos` on Convex. `.env.local` here points at the local one, so publish from a separate copy that is linked to the cloud project:

    npx convex deploy
    node tools/make-public.mjs <new folder> https://determined-okapi-225.convex.site --convex https://determined-okapi-225.convex.cloud
    npx @convex-dev/static-hosting upload --dist <new folder> --prod --no-spa

## Ask on the live site

24 December 2026, the sample house, https://determined-okapi-225.convex.site. Ten requests went straight to the backend and one was typed into the page. An agent read the answers, not a person.

| Room | Request | Seconds | What came back |
| --- | --- | ---: | --- |
| Living room | Swap the sofa for a smaller one | 5 | A slim two-seater, $540 |
| Living room | The same, typed into the page | 12, with the change shown | The same sofa |
| Living room | Make the walls green | 6 | Olive green walls |
| Living room | Make it cosier for movie nights, under $500 | 24 | A side table and a lamp for $195, and the coffee table taken out |
| Living room | Add a plant by the window | 8 | **Weak:** nothing changed. It said the catalog has no other plant |
| Living room | Remove the coffee table | 4 | Removed |
| Main bedroom | Calmer colours in here | 21 | Paler walls and floor, and two lighter pieces, $620 |
| Main bedroom | Add a second nightstand | 38 | **Weak:** a side table, which it wrongly called matching |
| Study | Give me a bigger desk | 58 | A wide desk, $390 |
| Living room | Add a swimming pool | 5 | Refused, with the reason |
| Kitchen | What is the capital of France? | 4 | Refused: it only helps with the room |

## Ask on Hedra

26 December 2026, the sample house, https://determined-okapi-225.convex.site. The ten requests sent straight to the backend on 24 December, sent again the same way with GLM-5.3 on Hedra
answering, on a prepaid wallet we put $20 in. Hedra's own count of calls went up with them. Two requests ran at a time. An agent read the answers, not a person.

| Room | Request | 24 Dec, s | Hedra, s | What came back from Hedra |
| --- | --- | ---: | ---: | --- |
| Living room | Swap the sofa for a smaller one | 5 | 2.1 | A slim two-seater, $540 |
| Living room | Make the walls green | 6 | 2.1 | Sage green walls |
| Living room | Make it cosier for movie nights, under $500 | 24 | 4.8 | A leather club chair and mulberry walls, $420. The app marked it as partly done |
| Living room | Add a plant by the window | 8 | 3.8 | A rubber plant beside the window, $55 |
| Living room | Remove the coffee table | 4 | 1.7 | Removed |
| Main bedroom | Calmer colours in here | 21 | 2.5 | Sage grey walls |
| Main bedroom | Add a second nightstand | 38 | 2.6 | Nothing changed: it said there is one on each side already, and there is |
| Study | Give me a bigger desk | 58 | 5.3 | A wide desk, $390 |
| Living room | Add a swimming pool | 5 | 2.1 | Refused, with the reason |
| Kitchen | What is the capital of France? | 4 | 1.7 | Refused: it only helps with the room |
| **Middle time** | | **7** | **2.3** | |

The first column is from before Ask learned not to wait on one slow call (below), so part of the gain is that. One run each is a small test.

Before it went live, each of the 12 requests in `test/ask-cases.js` was sent to Hedra twice from a script, through the same `ask.js`: 24 of 24 made the right change, in 0.8 to 3.4 seconds, one call each,
at $0.0046 a request. DeepSeek V4.1 Flash on Hedra also got 24 of 24, more slowly (up to 12.6 seconds) and for less ($0.0018).

## Why some answers were slow, and what changed

**Worked out from saved times on 24 December 2026, then timed on the live site the same day (below).**

- **It was one slow call, not several.** All 17 calls to the main model whose times were saved (12 in `test/ask-replies.json`, 5 in `test/ask-live.json`) answered their question in one round. They took 2 to 42 seconds.
- **Not the size of what is sent or shown.** In the trial every prompt was 10,000 to 11,100 characters. The slowest answer, 42 seconds, was 260 characters long; the longest, 657, took 8.
- **The same request can be quick or slow.** "Add a plant by the window" took 42 seconds in the trial and 8 on the live site.
- **Then the backup waited its turn.** It was only asked after 40 seconds. The 58-second answer above looks like that, but nobody wrote down which model gave it.
- **Not known:** whether a slow call stands in a queue or thinks for long. The server's log now says how long each call took and how many tokens it wrote.

Now, after 10 seconds the main model is asked a second time, and after 18 the backup too. The first answer that passes every check is used and the other calls are stopped. The backup follows requests
less well, so its answer waits until 28 seconds to give the main model its chance (`convex/utils/relay.ts`, `test/relay.test.mjs`). The whole question ends at 70 seconds, before the page gives up at 75.

A replay of the saved times through the new code, with no AI asked (`tools/ask-speed.mjs`):

| | Median | 9 in 10 within | Slowest | Over 30 s | From the backup | Calls per question |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Before | 7.9 s | 36.0 s | 68.0 s | 17.6% | 5.9% | 1.06 |
| After, if a second call's time is its own | 7.9 s | 18.3 s | 42.3 s | 2.2% | 3.0% | 1.52 |
| After, if a second call is just as slow | 8.0 s | 29.5 s | 42.4 s | 9.3% | 13.0% | 1.65 |

The first two rows are 5,491 mixes of the saved times, the last 323. In the last one more answers come from the backup, which got 10 of 12 right in the trial where the main model got 12. It costs about half as many calls again.

### Timed on the live site, 24 December 2026

The same 12 requests, six different ones asked twice each about the sample living room, four at a time, just before the change went online and just after:

| | Median | Slowest | Over 30 s | Answered |
| --- | ---: | ---: | ---: | ---: |
| Before | 8.9 s | 49.2 s | 3 of 12 | 12 of 12 |
| After | 9.0 s | 28.8 s | 0 of 12 | 12 of 12 |

The usual answer is no quicker; the slow ones are. Twelve is a small number, and an agent compared the answers, not a person. Two of the 12 waited until the 28-second mark, and at least two calls to the backup answered.

**A fault this showed.** "Add a plant by the window" was refused in 3 of the 4 tries, before and after alike: our instructions said not to add a piece the room already has "unless the person asks for another", and the room
had both plants we sell. The wording was changed in `ask.js`. Then 4 of 4 tries added a plant and 2 of 2 "Add another lamp" added a lamp. Those ten requests, more of them large ones, took 8 to 26 seconds.

## On a real phone, 2026-12-24

The builder opened the live site on an iPhone 16 Pro and asked by voice for green walls. The walls turned green. They reported that everything else they tried worked too. This is the builder's own account: the steps, the browser and the sofa link were not written down. The iPhone scanner is a separate app and was not part of it.

**Another person's phone test, reported by the builder on 24 December 2026.** The builder reported that someone else tried the live app on a real phone and that pasting a furniture link, moving an item, and asking for green walls by voice all worked. This is a secondhand account; we do not have direct notes from the tester, a test date, the phone model, browser, or shop link. It does not establish that the separate iPhone scanner was tested.

## iPhone scanner device build, 24 December 2026

Xcode 27.3 and XcodeGen built the separate iPhone app for a generic iOS device with code signing disabled. The resulting executable is arm64. This was a build only: no phone was connected, the app was not installed, and no room was scanned. The app has otherwise only run in a simulator.

## iPhone simulator tests, 24 December 2026

In a newly created iPhone 17 Pro simulator with iOS 26.5, Xcode 27.3 ran the app against a local web server. Eleven unit checks passed, including exporting a made-up three-room scan and handing it to the web app. Three UI checks passed, including opening the app and its no-LiDAR alert. One additional test that needs real scan files was skipped. The simulator was deleted after the run. These checks do not test a physical iPhone, LiDAR, the production deployment, or a real scan.

## Local WebKit browser check, 24 December 2026

`npm run test:webkit` passed with headless Playwright WebKit 27.2 on this Mac at 1440 × 900 and 390 × 844. At each size it moved an armchair with the mouse, pasted a made-up shop link, kept the resulting piece, replaced a view-only link and entered a room with two doors. It checked the old link no longer opened the house and the new link was view-only. The server and shop were local stand-ins, and outside requests were blocked. No voice or touch input was tested; the phone viewport was desktop automation, not a real iPhone or Safari. To repeat, install the matching Playwright browser with `node node_modules/playwright-core/cli.js install webkit`, then run the command above.

The same day, `node tools/check-live-webkit.mjs` loaded the public frontend in WebKit 27.2 at 390 × 844 and moved an armchair with the mouse without page errors. Its backend discovery responses were replaced with empty objects and other hosts blocked. This exercised the deployed frontend only, not the live backend, partners, touch, Safari or a physical phone.

Also on 24 December, `node tools/play-share.mjs --real --webkit --only 'replace view-only link'` passed at desktop and phone viewport sizes against an anonymous local Convex, with no real partner calls. It used WebKit's emulated tap input at the phone size and a clipboard stand-in. Two editors and an existing viewer exercised cancellation, replacement, revocation and copying the current link. It was not Safari or a physical phone.

## Live view-link replacement and two-door room, 25 December 2026 UTC

The tested update was deployed to the existing Convex site and backend. `node tools/check-live-sharing.mjs --live` used headless Chrome at a 390 × 844 viewport to enter a rectangular room with two doors and share it. An independent browser context opened the view-only link and saw both doors. Replacing the link made that existing viewer receive a revocation notice, an attempt to open the old link found no house, and the replacement opened the same room as view-only. This used desktop browser automation, not a physical phone. It made no Firecrawl, AI or speech calls. It created one anonymous empty test house, which remains because the app has no delete API. The static copy and backend passed local tests before deployment; a copy of the earlier release was prepared for rollback.

## Hosted iOS simulator attempt, 25 December 2026 UTC

The [GitHub-hosted run](https://github.com/thomasnguyen/houseos/actions/runs/51713124705) passed the core job and the iOS unit suite (with the real-scan test skipped), but the iOS UI suite failed: the no-LiDAR alert was not found after tapping Scan on that hosted simulator. The same suite passed locally. The cause is not established. The UI test now waits longer and prints its accessibility hierarchy if the alert still does not appear; it is not skipped. This is simulator evidence, not a real-device scan.

A [later GitHub-hosted run](https://github.com/thomasnguyen/houseos/actions/runs/51715176048) passed both the core and iOS simulator jobs after the longer alert wait was added. The real-scan check remained skipped. A passing rerun does not establish the cause of the earlier failure or prove it cannot recur.

## Edit-link replacement, 25 December 2026 UTC

The edit-link replacement in commit `1bf1eae` was deployed to the production Convex backend and static site. `node tools/check-live-edit-link.mjs --live` created one anonymous measured test house, opened both a view-only and a replacement edit link, and finished the replacement from the new link. The old editor's subscription was revoked, the old link no longer opened the house, the new edit link saved a wall change, and the existing view-only link received it. The production `live.js` fingerprint matched the tested build and `/api/health` returned HTTP 200. The test used a headless browser with a phone-sized viewport, not a physical phone; it made no shop, model, or speech calls. The test house remains because there is no delete API.

Locally, Convex tests covered preparation, cancellation, retrying a lost response, viewer refusal, and revocation of an existing editor subscription. Chromium and WebKit ran the replacement flow at desktop and phone viewport sizes against a local Convex with partner stand-ins. Eight targeted automated accessibility states passed after the share panel's fade was removed; contrast and screen-reader behavior still need manual review. Until the replacement is finished, anyone holding the old edit link can retrieve the replacement.

## Confirmed ceiling height, 25 December 2026 UTC

Commit `0874e89` was deployed to the production backend and site; the `core.js`, `link.js` and `live.js` fingerprints matched the public build, and `/api/health` returned HTTP 200. A direct Convex client created an anonymous test house, saved a 2.4 m ceiling for a room, confirmed the value through its view-only link, and confirmed that saving a 2.5 m shelf was refused for exceeding the ceiling. The test used no shop, AI or speech calls. This was a backend test, not a physical-room or real-phone measurement. The test house remains because there is no delete API.

Locally, desktop and phone-sized Chromium browsers tested entry, validation, unit conversion, sharing and clearing against an anonymous Convex with partner stand-ins; the replacement-preview and undo flow was also checked. WebKit covered entry and sharing against a Convex stand-in. The scan's estimated wall height is not treated as a confirmed ceiling.

## Synthetic speech through the deployed app, 25 December 2026 UTC

`node tools/check-live-voice.mjs --live --spend` generated “Make the walls green” with macOS speech synthesis and supplied the audio to headless Chrome's fake microphone at a 390 × 844 viewport. In the second run, the browser transcribed the words, observed one production `voice:token` call, an AssemblyAI WebSocket, one `asks:start` call and a ready Ask response containing a wall change. The living-room wall changed from `#a8627a` to `#6b8e23`; a separate production Convex query verified that the new wall was saved. No `products:read` call was observed in that run. The first run observed the transcription and visible wall change but did not instrument the model path or check the saved room. Neither run used a person speaking, a physical phone, a phone browser, or a new Firecrawl page read.

Each run reserved one AssemblyAI session of up to one minute and one Ask, with up to five model calls, in the local spend ledger before the microphone was pressed. Two anonymous sample houses may remain because there is no delete API. `--prepare` generates the audio and opens the microphone control without making either paid call. Repeating the live command consumes resources and is limited by the existing daily probe cap; it also creates another house.

## Texting over iMessage, 2026-12-26

One person texted the live backend through Photon's shared iMessage line. The first text got the instructions back. They sent their house's link, and the chat was tied to it. They sent IKEA's KIVIK sofa link, and it answered: "It fits. KIVIK sofa, Grann/Bomstad black (227 × 95 × 83 cm) can take the place of your sofa in the living room. It goes through the door into the entry hall, the tightest I know of, with 12 cm to spare if carried straight." Photon counted 3 messages received, 5 sent and none failed. The shared line only takes people we have added, so a visitor can't text it.

## Supermemory through the deployed app, 2026-12-26

Commit `0240ec6` was deployed to the production backend and site. A headless Chrome opened the live showroom and asked "We have a cat, so no glass tables. Add a floor lamp." Ask added an arc floor lamp for $145. The card "What Ask remembers" then listed two memories: "The user's household avoids glass tables because they have a cat." and "The household has a cat." Clearing them left the card empty, with "Cleared. Ask starts afresh."

## Signing in with WorkOS through the deployed app, 2026-12-26

On the live site one person opened My houses, signed in through WorkOS AuthKit, pressed Keep this house, and the house appeared in their list.
