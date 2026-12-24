# Hackathon log

- **Project:** HouseOS
- **Event:** Build Break
- **What it does:** Paste a sofa link. See if it fits your house. HouseOS reads the size on a shop's page, stands the piece in a 3D house at that size, and says whether it fits or what is in the way. Everyone on its link sees changes live.
- **Live app:** https://determined-okapi-225.convex.site/?showroom
- **Repo:** none
- **Frontend:** Convex static hosting
- **Convex deployment:** https://determined-okapi-225.convex.cloud
- **Components:** @convex-dev/rate-limiter, @convex-dev/static-hosting
- **Partner stack:** convex, firecrawl, assemblyai, sentry
- **Convex features:** schema, tables, indexes, queries, mutations, actions, HTTP actions, crons, scheduled functions, realtime queries, registered components
- **Auth:** none
- **Sharing:** a house has two links. Anyone holding the first can edit the house, so share it only with people you trust. The view-only link shows changes live, and the server refuses the rest (`convex/utils/access.ts`, `test/access.test.mjs`). Tested on a local Convex and tried live with two browsers.
- **AI models:** @cf/openai/gpt-oss-120b behind Ask, with @cf/meta/llama-4-scout-17b-16e-instruct as backup, both on Cloudflare Workers AI through our own proxy; assemblyai-stt-3-7-realtime-agent (speech to text)
- **Started:** 2026-12-22T09:48:47Z
- **Last updated:** 2026-12-24T23:04:26Z

## Partner evidence

- **Convex:** saves a house room by room, pushes every change to everyone on its links, shows who is there, and refuses a save that is out of date or doesn't fit. The fit check is `web/core.js`, the same file the browser runs. Crons clear away people who left; the rate limiter caps every paid call per house and for the whole site (`convex/schema.ts`, `convex/rooms.ts`, `convex/presence.ts`, `convex/crons.ts`, `web/live.js`). Deployed on 2026-12-24; on the live site a chair moved in one window moved in the other.
- **Firecrawl:** reads a shop's page with one scrape call from a scheduled action. Plain code finds the name, price and size in its text and asks the person for what is missing (`convex/firecrawl.ts`, `convex/page.ts`, `convex/utils/find.ts`, `convex/utils/sizes.ts`). The three example links are read the same way, at most once a day for the whole site; a saved reading of 2026-12-23, marked as saved, stands in when that fails, is over the limit or has no key (`convex/utils/readings.ts`, `convex/utils/examples.ts`). On 2026-12-24 each was read once on the live site, in 2 to 4 seconds; the fallback has only been tried locally, against a stand-in. On 2026-12-23, of 8 real shop links chosen beforehand, 5 read right, 2 asked for the size, 1 wrong. An agent checked them, not a person; the fault was fixed afterwards and the held-out set was not run again. After the repair, eight readings of three used links had the right size and price; those links had failed before or were examples, and were read minutes apart, so this is no new accuracy score (`docs/links.md`). On 2026-12-24, 8 new links chosen beforehand were read live once. Sizes were right on all 6 pages that could be checked, by an agent; the other two were a deleted page and one we couldn't check. By our stricter rule, where a wrong price makes the link wrong: 5 right, 1 wrong, 1 failed, 1 unchecked. The builder, not an independent tester, then compared those six with the shops' pages, with the answers in view, and reported that every size and price given matched. The wrong one gave the price of a set of two chairs as the price of one; that was fixed afterwards, tested on made-up pages and not read live again (`docs/fresh-links.md`).
- **AssemblyAI:** speaking to Ask. A Convex action makes a token that must be used within a minute, and the browser streams the microphone to the realtime API (`convex/assemblyai.ts`, `convex/voice.ts`, `web/voice.js`). A computer-spoken phrase came back right; on 2026-12-24, one person said "Make the walls green" into a real microphone on the live site and reported that it was heard right and the walls changed (`docs/live-runs.md`).
- **Sentry:** errors from visitors' browsers, started only when the backend holds `SENTRY_DSN`. Each report is rebuilt from a short list of fields before it leaves (`convex/status.ts`, `web/errors.js`, `tools/vendor.mjs`). The first report, on 2026-12-23, asked Sentry to note the visitor's internet address. That was fixed, and on 2026-12-24 a test error from the live site went out without it and Sentry accepted it (`tools/check-live-sentry.mjs`, `docs/live-runs.md`).
- **Not a partner, the model behind Ask:** called from a scheduled action. It only suggests; our code throws out what doesn't fit and asks again, three tries at most (`convex/model.ts`, `convex/asks.ts`, `ask.js`). Slow calls get a second try early (`convex/utils/relay.ts`; not timed live). Live on 2026-12-24: 11 requests, all answered (`docs/live-runs.md`).

## Log

### 2026-12-22 - d296d8f
The first commit was already a working version: a room editor with a fit check,
a scan file format, a makeover planner, and an iPhone scanner, so far run
only in a simulator (`web/core.js`, `server.js`, `ios/`). Then our own 3D models:
35 pieces, kitchens, baths and stairs (`web/models/`). The catalog's names and
prices are made up. No Convex yet.

### 2026-12-22 - aeb6242
The first screen became a lit two-floor house at night, seen room by room
(`web/house.js`, `web/home.js`). Ask moved
to the server, where `web/core.js` checks every change an AI suggests
(`ask.js`, `server.js`). On 12 test requests the chosen model made the right
change each time, one of them too slowly for the app. That mixes two versions
of the instructions, and no person checked it (`docs/ai-results.md`).

### 2026-12-22 - 70b59df
Furniture can be moved, turned, locked, swapped and undone, and a spot that
doesn't work is refused with the reason (`web/arrange.js`). You can open your
own scan file and watch the house build itself (`web/build.js`).

### 2026-12-23 - 91275e5
A new interface: one bar at the bottom, no side panel (`web/dock.js`). Ask
changes the room in front of you, with one undo for the whole answer
(`web/lamp.js`). The app is called HouseOS.

### 2026-12-23 - 6b86d8b
Ask got its own mark, a small hanging lamp (`web/lamp.js`). A landing page shows
how a scan becomes the house (`web/landing.html`, `web/landing/`). Its scan is
an illustration drawn from the sample file (`docs/FAKED.md`).

### 2026-12-23 - 7b0b946
The landing page's film follows the scroll and hands over to the showroom
without a jump (`web/landing/film.js`, `web/landing/page.js`).

### 2026-12-24 - f976fc2
Sound: recorded buttons, and furniture and lamps made in code. Nothing sounds
before a tap, and one button turns it off (`web/sound.js`,
`web/landing/foley.js`).

### 2026-12-24 - d57bd56
Convex and four other partners were planned at this stage. Paste a shop's link
and get the piece at its real size, a yes, or a no with the reason
(`web/link.js`, `convex/products.ts`). Share a house by link and work in it
together (`web/share.js`, `web/live.js`, `convex/rooms.ts`,
`convex/presence.ts`). Ask could run through Convex and Hedra, by typing or by
voice (`convex/asks.ts`, `convex/voice.ts`). Errors are cleaned before they
leave the browser (`web/errors.js`). Tested on a local Convex with stand-ins for
the partners (`tools/play-convex.mjs`).

### 2026-12-24 - 38920cb
First live runs, and the sound merged in. Twenty shop links, chosen before the
app had read any (`test/links/links.json`), went through Firecrawl. Reading
adverts as the product turned up in development and was fixed. Of the 8 held-out
links, 5 were right, 2 asked for the size and 1 was wrong: an agent's check, not
a person's. The fault was fixed and the set was not run again (`docs/links.md`).
AssemblyAI heard one test phrase right and Sentry took one report
(`docs/live-runs.md`). Paid calls got hourly limits for the whole site
(`convex/utils/limits.ts`). Then the demo was filmed on the running app
(`docs/demo.mp4`). Pages don't read the same each time: of three fresh readings
made for the film, one was right and two asked for the size. Hedra has no key
and has not run, and nothing is deployed.

### 2026-12-24 - 3bace49
The same page read differently because a language model chose the lines. Plain
code now finds them (`convex/utils/find.ts`,
`convex/utils/main.ts`). Eight fresh readings of the three example links were
right; the held-out result stands and was not run again (`docs/links.md`). The
three example links now show a dated reading of 2026-12-23, kept in
`convex/utils/examples.ts` until 2027-01-15 (`docs/FAKED.md`).

### 2026-12-24 - 87c90df
Put online: the backend on Convex and the site on Convex static hosting
(`tools/make-public.mjs`, `convex/convex.config.ts`). A script in Chrome tried
the live site: the three example links gave two fits and one "Doesn't fit", a new
shop link was read through Firecrawl, a chair moved in one window moved in the
other, and AssemblyAI heard the test phrase. Hedra is still
off there, and no phone has been tried.

### 2026-12-24 - efe5d68
Moved here from the private repository it was built in. Commits and dates are
real. Private working notes and reference pictures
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
The backend was made easier to read. What a browser may send is written down
(`convex/utils/shapes.ts`) and anything else is refused. Three faults found on the way were fixed: a house wider than 100 m
was let in, failed links could fill a house for good, and a large crowd that
left was cleared only 500 at a time. Eight new shop links were read live once.
Sizes were right on all 6 pages that could be checked; the other two were a
deleted page and one we couldn't check. By our stricter rule, price included: 5
right, 1 wrong, 1 failed, 1 unchecked. The wrong one, a price for two chairs
shown as the price of one, was fixed afterwards and not read live again
(`docs/fresh-links.md`).

### 2026-12-24 - 677a3b0
The three example links used to show saved readings. Now they take the same path
as a pasted link: one live read a day for each page, shared by everyone. The
saved reading is left as a fallback and the card says when it is one
(`convex/products.ts`, `convex/utils/readings.ts`). Put online the same day
(c093ef9), where all three were read live.

### 2026-12-24 - c093ef9
Ask's answer is carried in by up to five lit arrows, each named for its piece
(`web/hands.js`). Speech
sends itself after a short pause. Five live answers took 6 to 37 seconds. It
first broke for a returning visitor whose browser mixed old and new scripts;
that is fixed (`tools/make-public.mjs`).

### 2026-12-24 - a141e52
Share now offers two links: "Can edit" and "Can only look". A viewer's page puts
away what would change the house, and the server refuses it too, whatever the
page sends (`convex/utils/access.ts`, `web/share.js`). One test lists every
function a browser can call and fails when a new one isn't marked as looking or
editing (`test/access.test.mjs`). Tested with two windows on a local Convex, then
live: five forged calls were refused, and an edit showed up for the viewer.

### 2026-12-24 - 3f64a5a
Three friends of the builder, not independent testers, tried it, one on a phone.
One saw a sofa's price and width match the shop's page and changed a wall by
voice. The other two want their own home in it (`docs/testers.md`).
