# Hackathon log

- **Project:** HouseOS
- **Event:** Build Break
- **What it does:** Paste a sofa link. See if it fits your house. HouseOS reads a furniture shop's page for the piece's size, stands it in a 3D house at that size, and says whether it fits or what is in the way; everyone on the house's link sees changes live.
- **Live app:** https://determined-okapi-225.convex.site/?showroom
- **Repo:** none
- **Frontend:** Convex static hosting
- **Convex deployment:** https://determined-okapi-225.convex.cloud
- **Components:** @convex-dev/rate-limiter, @convex-dev/static-hosting
- **Partner stack:** convex, firecrawl, assemblyai, sentry
- **Convex features:** schema, tables, indexes, queries, mutations, actions, HTTP actions, crons, scheduled functions, realtime queries, registered components
- **Auth:** none
- **Sharing:** the house link is the key: anyone holding it can view and edit the house. Share it only with people you trust.
- **AI models:** @cf/openai/gpt-oss-120b behind Ask, with @cf/meta/llama-4-scout-17b-16e-instruct as backup, both on Cloudflare Workers AI through our own proxy; assemblyai-stt-3-7-realtime-agent (speech to text)
- **Started:** 2026-12-22T09:48:47Z
- **Last updated:** 2026-12-24T21:57:58Z

## Partner evidence

- **Convex:** saves a house room by room, pushes every change to everyone on its link, shows who is there, and refuses a save that is out of date or doesn't fit. The fit check is `web/core.js`, the same file the browser runs, imported by `convex/core.ts`. Crons clear away people who left; the rate limiter caps every paid call per house and for the whole site (`convex/schema.ts`, `convex/rooms.ts`, `convex/products.ts`, `convex/presence.ts`, `convex/crons.ts`, `convex/convex.config.ts`, `web/live.js`). Deployed on 2026-12-24; on the live site a chair moved in one window moved in the other (`tools/play-convex.mjs` runs the same backend locally).
- **Firecrawl:** reads a shop's page with one scrape call from a scheduled action. Plain code finds the name, price and size in the page's text; what it can't find, the person is asked for (`convex/firecrawl.ts`, `convex/page.ts`, `convex/utils/find.ts`, `convex/utils/sizes.ts`). The three example links are read the same way, once a day at most for the whole site and shared by everyone; a saved reading of 2026-12-23 stands in only when that fails, is over the limit or has no key, and the card then says it is saved (`convex/utils/readings.ts`, `convex/utils/examples.ts`). On 24 December 2026 each of the three was pressed once on the live site: all three were read from the shop's page, in 2 to 4 seconds. The fallback has only been tried locally, against a stand-in. On 2026-12-23, of 8 real shop links chosen beforehand, 5 read right, 2 asked for the size, 1 wrong. An agent checked them, not a person; the fault was fixed afterwards and the held-out set was not run again. After the repair, eight readings of three previously used links had the right size and price; those links were chosen because they had failed or were examples, and the readings were made minutes apart, so this is not a new accuracy score (`docs/links.md`). On 2026-12-24, 8 new links chosen beforehand were read live once: 5 right, 1 wrong, 1 failed because the page no longer exists, 1 answered but unchecked. Sizes were right on all 6 pages an agent could check. After the run the builder, not an independent tester, compared those six with the shops' pages, with the answers in view, and reported that every size and price the app gave matched; the wrong one showed the price of a set of two chairs as the price of one. That was fixed afterwards, tested on made-up pages and not read live again (`docs/fresh-links.md`).
- **AssemblyAI:** speaking to Ask. A Convex action makes a token that must be used within a minute, and the browser streams the microphone to the realtime API (`convex/assemblyai.ts`, `convex/voice.ts`, `web/voice.js`). A computer-spoken phrase came back right; on 2026-12-24, one person said "Make the walls green" into a real microphone on the live site and reported that it was heard right and the walls changed (`docs/live-runs.md`).
- **Sentry:** errors from visitors' browsers, started only when the backend holds `SENTRY_DSN`. Each report is rebuilt from a short list of fields before it leaves (`convex/status.ts`, `web/errors.js`, `tools/vendor.mjs`). On 2026-12-23 it accepted one report without the house's link, but that report asked Sentry to note the visitor's internet address. The fix is on the live site. On 2026-12-24 a test intercepted a report from that page before sending it: it had no IP address field or request to infer one. No report has been sent since to confirm receipt (`tools/check-live-sentry.mjs`, `docs/live-runs.md`).
- **Not a partner, the model behind Ask:** called from a scheduled action. It only suggests; `ask.js` and `web/core.js` throw out what doesn't fit and ask again, three tries at most (`convex/model.ts`, `convex/asks.ts`, `ask.js`). Live on 2026-12-24: 11 requests, all answered (`docs/live-runs.md`).

## Log

### 2026-12-22 - d296d8f
Started from a first working version in the first commit: a room editor with a
fit check, a scan file format, a makeover planner, and an iPhone scanner that
has never been built or run (`web/core.js`, `server.js`, `ios/`). Then our own
3D models: a catalog of 35 pieces, plus kitchens, baths and stairs
(`web/models/`, `tools/make-models.mjs`). The catalog's names and prices are
made up. No Convex yet.

### 2026-12-22 - aeb6242
The first screen became a lit two-floor house at night that you can walk
through room by room (`web/house.js`, `web/home.js`, `web/theme.js`). Ask moved
to the server, where `web/core.js` checks every change an AI suggests
(`ask.js`, `server.js`). On 12 test requests the chosen model made the right
change each time, one of them too slowly for the app. That mixes two versions
of the instructions, and no person checked it (`docs/ai-results.md`).

### 2026-12-22 - 70b59df
Furniture can be moved, turned, locked, swapped and undone in the house, and a
spot that doesn't work is refused with the reason (`web/arrange.js`). You can
open your own scan file and watch the house build itself from its rooms and
sizes (`web/build.js`, `web/start.js`).

### 2026-12-23 - 91275e5
A new interface: one bar at the bottom, no side panel (`web/dock.js`). Ask now
changes the room in front of you, one piece after another, with one undo for
the whole answer (`web/lamp.js`, `ask.js`). The app is called HouseOS.

### 2026-12-23 - 6b86d8b
Ask got its own mark, a small hanging lamp (`web/lamp.js`). A landing page shows
how a scan becomes the house (`web/landing.html`, `web/landing/`). Its scan is
an illustration drawn from the sample file (`docs/FAKED.md`).

### 2026-12-23 - 7b0b946
The landing page's film now follows the scroll and hands over to the showroom
without a jump, and its light was reworked (`web/landing/film.js`,
`web/landing/light.js`, `web/landing/page.js`).

### 2026-12-24 - f976fc2
Sound: recorded buttons, and furniture and lamps made in code. Nothing sounds
before a tap, and one button turns it off (`web/sound.js`,
`web/landing/foley.js`).

### 2026-12-24 - d57bd56
At this stage, Convex and four other partners were planned. Paste a shop's link and get the piece at
its real size, a yes, or a no with the reason (`web/link.js`,
`convex/products.ts`). Share a house by link and work in it together
(`web/share.js`, `web/live.js`, `convex/rooms.ts`, `convex/presence.ts`). Ask
could run through Convex and Hedra, by typing or by voice (`convex/asks.ts`,
`convex/voice.ts`). Errors are cleaned before they leave the browser
(`web/errors.js`). Tested on a local Convex with stand-ins for the partners: a
live update between two people, two saves at once, a size that isn't on the
page, and a used-up limit (`tools/play-convex.mjs`). Convex features: schema,
indexes, queries, mutations, actions, HTTP actions, crons, scheduled functions,
realtime queries, two registered components.

### 2026-12-24 - 38920cb
First live runs, and the sound merged in. Twenty shop links, chosen before the
app had read any (`test/links/links.json`), went through Firecrawl. Reading
adverts as the product turned up in development and was fixed
(`convex/utils/main.ts`). Of the 8 held-out links, 5 were right, 2 asked for
the size and 1 was wrong: an agent's check, not a person's. The fault was fixed
and the set was not run again (`docs/links.md`). AssemblyAI heard one test
phrase right and Sentry took one report (`docs/live-runs.md`). Paid calls got
hourly limits for the whole site (`convex/utils/limits.ts`). Then the demo was
filmed on the running app (`docs/demo.mp4`). Pages don't read the same each
time: of three fresh readings made for the film, one was right and two asked
for the size. Hedra has no key and has not run, and nothing is deployed.

### 2026-12-24 - 3bace49
Found why the same page read differently: a language model chose which lines to
hand over, and chose differently each time. Plain code now finds the name,
price and size in the page's text (`convex/utils/find.ts`,
`convex/utils/main.ts`). Eight fresh readings of the three example links were
right; the held-out result stands and was not run again (`docs/links.md`). The
three example links now show a dated reading of 2026-12-23, kept in
`convex/utils/examples.ts` until 2027-01-15 (`docs/FAKED.md`).

### 2026-12-24 - 87c90df
Put online: the backend on Convex and the site on Convex static hosting
(`tools/make-public.mjs`, `convex/convex.config.ts`). Tried on the live site by
a script in Chrome: the three example links gave two fits and one "Doesn't
fit", a shop link pasted fresh was read through Firecrawl, a chair moved in one
window moved in the other, and AssemblyAI heard the test phrase. Hedra is still
off there, and no phone has been tried.

### 2026-12-24 - efe5d68
Moved here from the private repository the app was built in. The commits and
their dates are the real ones. Private working notes and reference pictures
were left out of every commit, vague messages were rewritten, and the two
largest commits were split by subject: those parts share one time and say so.
Old versions were started again and photographed (`docs/progress.md`).

### 2026-12-24 - 2583fc5
Ask works on the live site. Hedra asks for $20 up front, so the model is the one
our local server already used: gpt-oss-120b on Cloudflare Workers AI, with a
quicker one standing by (`convex/model.ts`, `convex/status.ts`). Of 11 requests on
the live site, all were answered, in 4 to 58 seconds; an agent read them, and
two were weak: one said the catalog had no plant to add, one called a side
table a matching nightstand (`docs/live-runs.md`).

### 2026-12-24 - df14b54
Went through the backend file by file to make it easier to read. What a browser
may send is now written down (`convex/utils/shapes.ts`) and anything else is
refused before our code runs (`test/shapes.test.mjs`); what is stored did not
change. Three faults found on the way were fixed: a house wider than 100 m was
let in, failed links could fill a house for good, and a large crowd that left
was cleared only 500 at a time. Eight new shop links were read live once: 5
right, 1 wrong, 1 failed, 1 unchecked. The wrong one, a price for two chairs
shown as the price of one, was fixed afterwards and not read live again
(`docs/fresh-links.md`).

### 2026-12-24 - 677a3b0
The three example links used to show saved readings. In the code they now take
the same path as a pasted link: one live read a day for each page, shared by
everyone, and two people pressing at once cause one read. The saved reading is
left as a fallback and the card says when it is one (`convex/products.ts`,
`convex/utils/readings.ts`). Put online the same day (c093ef9), where all three
were read live.

### 2026-12-24 - c093ef9
Ask's answer is now carried in by up to five lit arrows at once, each named for
its piece; one goes ahead and shows the room's real sizes while the AI works
(`web/hands.js`). Speech sends itself after a short pause. Five live answers
took 6 to 37 seconds (`test/ask-live.json`). The first version online broke for
a returning visitor whose browser mixed old and new scripts; each script's
address now changes with its content (`tools/make-public.mjs`).
