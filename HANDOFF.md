# HouseOS (the house makeover app): handoff notes

Hackathon app. Scan a whole house with LiDAR, view it as floor plans and stacked 3D, ask Claude for a makeover, get a shopping list. The spec is `PRD.md`; read it first.

## Run and test

- `npm start`, then http://localhost:8787. Run `npm install` once for three.js. It reads `AI_PROXY_URL` and `AI_PROXY_TOKEN` from `.env.local`; `ANTHROPIC_API_KEY` uses Claude instead. With neither, makeovers use the built-in planner. `AI=proxy|claude|off` forces one.
- `npm test` tests the logic, the models and Ask AI, with no network. Run it after every change to `web/core.js` or `ask.js`.
- `docs/ai-results.md` mixes two versions of the AI's instructions. A clean rerun of all 12 costs the owner money: ask first.
- `tools/shoot.mjs` turns the AI off so pictures cost nothing. Add `--ai` to film a real request.
- Browser tests need Python Playwright, Google Chrome and a local copy of three:
  `npm i --prefix /tmp/t three@0.160.0`, then `python3 test/ui.py /tmp/t/node_modules /tmp/t` and `python3 test/claude.py /tmp/t/node_modules /tmp/t`.
  Both scripts point at `/usr/bin/google-chrome`; change `executable_path` on a Mac. Run `ui.py` first, since `claude.py` uses its screenshot.
- iPhone app: `cd ios && xcodegen && open RoomMakeover.xcodeproj`. Scanning needs a real LiDAR device; the tests run in a simulator (README, "Scanner").

`tools/five-runs.mjs` goes through the whole app five times from a fresh start (`docs/runs.md`). Free unless you pass `--ai`.

## How it fits together

- `web/core.js`: all logic, no DOM. Shared by the browser (`window.Core`) and Node.
- `web/view3d.js`: Three.js cutaway view. three comes from `node_modules` through `server.js`. Draws one room today.
- `web/index.html`, `web/home.js`: the showroom, the first page. It answers a request itself (section "The lamp").
- `web/house.js`, `web/theme.js`: the showroom's 3D (`DESIGN.md` section 4). It draws only while something moves, then settles and stops. Useful addresses: `/?still`, `/?focus=room:Kitchen`, `/?az=130`, `/?floors=all`, `/?open=1500`, `/?debug` (prints shader errors, which are off otherwise).
- `web/dock.js`: what floats over the house (section "HouseOS" below). `web/start.js`: which house is in view (the menu behind the ⌃⌄ in the dock), the start step, dropping a file, refusals, and which house is in view. Each house has its own view and canvas; the one out of sight sleeps (`sleep()`, `wake()` in `house.js`). `readScan()` in `core.js` decides what a file is and writes every message.
- `web/build.js`: the build sequence, on one clock (`buildTimes()` in `core.js`). Time it with `(await import('./build.js')).benchBuild(window.__house)`; it was about 3 ms a frame at 2880x1800 on 22 December.
- `web/showroom.json`: the pieces, wall colours and lamps `furnish()` in `core.js` adds to the sample scan.
- `web/workbench.html`, `web/app.js`: the workbench, which was the first page before. No build step or framework in either.
- The house in view is the house. `?house=sample` opens the dressed two-floor showroom in the workbench (saved as `room-makeover-sample`), `?house=mine` the opened scan (`room-makeover-v2`, which the showroom reads and writes too). `house-in-view` remembers which. The workbench's edits to the sample don't show in the showroom; its edits to your own scan do. With no `?house=` and nothing saved, the workbench opens the plain three-floor scan.
- **The wait before the build sequence:** the page makes a second view for the opened house: its own WebGL context, its geometry, and its shaders handed to the browser. That holds the page for one stretch: about 50 ms once the browser has those shaders, about 380 ms the first time. It is mostly shaders. The visitor sees no frozen frame: the lamps go out (340 ms), then the old picture fades into an empty night (220 ms), a fade the browser runs by itself, and only then does the stretch start. The night stays empty for about half a second under "Reading the scan", then the pile of slabs fades in (220 ms). Filmed in headless Chrome on this Mac, 22 December, with no shader cached. A drag or Skip in that stretch is answered up to 0.4 s late. Not checked on a phone, where the night will be longer.
- **Limits on a scan** (`MOST` in `core.js`): 40 rooms, 12 floors, 600 pieces, 100 m across, 200 of any one thing in a room (walls, corners, doors), 20 MB. Over 20 MB says how big the file is; over the rest says "This scan is too big to draw."
- **The AI instructions changed:** `makeoverPrompt` now tells the AI that catalog pieces already in the room count towards the budget, what they cost, and how much is left to add. The check afterwards always counted them; the AI wasn't told. The built-in planner counts them too, and when they alone are over the budget it adds nothing and says so. **The new sentence has not been tried with the real AI.**
- **Storage may be blocked or full.** Every read and write of `localStorage` and `sessionStorage` is guarded: the page works and doesn't remember. An opened scan then lasts until the page closes, and the page says so. It can't be handed to the workbench either; the page does not say that.
- Each house's view has its own arranger (`view.arranger`), so what is selected and the steps to undo stay with their house. `view.hold` moves a held piece; `view.steer` is the build taking the camera. `node tools/play-arrange.mjs --only built` plays arranging in houses built from a scan.
- **Arranging a piece** (spec: `docs/design/05-arrange.md`) happens in the showroom, at room level. `core.js` decides (`slide`, `land`, `turnPiece`, `fits`, `swapPiece`, `makeHistory`), `web/arrange.js` holds what is selected, tried and undoable and fills the bar on the piece and the "Things that fit here" card, `web/house.js` draws it (`lift`, `hold`, `drop`, `turn`, `swap`). `node tools/play-arrange.mjs` plays it all at both sizes (about 85 s, or half with `--only sample` or `--only built`); `--bench` adds frame times, `__house.bench({ drag: true })` moves one piece a frame.
- Since the first round (these differ from the numbers in the 05 spec): in a swap the old piece stays solid until the new one has faded in over it, so the spot is never empty and the footprint light stays on; the shadow under a held piece is drawn by the footprint sheet itself (`up` in its shader); `Core.fits` lists only what `swapPiece` accepts there and counts the rest in `cut`; a piece still loading when the visitor moves on is dropped; the catalog pictures get a plain fill light so their colours are true, and the "yours" card is drawn in the room's own material.
- A TV moves with the sideboard it stands on, and a table lamp or laptop with its table: `Core.group`. Tapping such a lamp picks the piece under it. A swapped-in piece remembers the one you owned in `item.mine`.
- Not built: levels in the address and Back, moving a piece to another room, keeping an arrangement across a reload.
- `tools/first-visit.mjs` times the first picture, for a first and a later visit, and checks that a room on another floor is one click away.
- Left undone in the showroom: the side rail at the top of the stairs is closed all the way, so nobody could step off (its last 0.8 m should be open; that is a fix to the `stairs-top` model), and the TV's moving picture was cut because it kept the living room from settling.
- `.design/variants/direction/A/house-kit.js` has two lines swallowed by a comment, so it never adds the floor slab. `web/house.js` does.
- `server.js`: static files plus `/api/ask`, `/api/makeover` and `/api/estimate`, which build the prompt on the server and call the AI: the proxy when it's set, or Claude. The only file that reads the keys.
- `ask.js`: Ask AI for one room. The prompt, applying and checking each change, and up to two retries. No network code, so tests play saved replies.
- `ios/`: SwiftUI shell around the web app, plus the RoomPlan scanner. The page posts `"scan"` to `webkit.messageHandlers.roomScanner`; the app replies with `window.receiveScan(json)`, in the showroom (`web/start.js`) and the workbench (`web/app.js`). A published page without it gets the scan through its file field. The last scan is kept in the app, without photos; photos go only to a server on the local network.

## HouseOS: the interface over the house (brief 14-ui)

Spec: `docs/design/14-ui.md`; rules: `DESIGN.md` sections 1 to 9. The name is `Core.NAME`; only the two pages' `<title>` repeat it.

**What is there.** No side rail. The house fills the window. Over it: the name (goes to the whole house); the dock (floor stack, path, which
house, the lamp, "Try a sofa" for a shop's link, undo and redo, the list); every room as a chip, one row a floor; one card at the right (new pieces, things that fit, or the start step),
a sheet under 1024 px; and a bar on the picked piece with Turn, Lock, Swap.

- `web/dock.js` draws the dock, chips, new-pieces list and menu, and places the bar. `home.js` calls `paint()` (words) and `lay()` (measuring) from `draw()`;
  `arrange.js` fills the bar and the catalog; `start.js` the start card and the menu.
- The bar follows in the house's own frames: `api.onDraw?.()` at the end of `placeLabels()`, the only line added to `house.js`. No loop, timer or observer of our own runs at rest.
- `Core.barSpot` places the bar, `Core.rowsShown` picks the rows of chips. Both have tests.
- The camera keeps clear what `inset()` in `dock.js` says: 50 px at the top, `B` (chips and dock) below, the card at the right. `B` is held through the start step and the build.

**Measured on 22 December, this Mac, 2880x1800, Chrome:**

| What | Figure |
|---|---|
| The house alone (WebGL), a frame: orbiting the room / dragging a piece / orbiting the house | 3.63 / 4.29 / 2.74 ms |
| 18 room travels on the real 120 Hz screen: frames later than 12.5 ms, travel and settling together | 0 of 2,800; main 2 of 2,798. As first built, 26 |
| First visit / later visit, house on screen | 1137 / 185 ms |

**Whole frames with the interface**, sofa picked, bar and card open, camera turning. **This clock is Chrome with no screen to wait for** (`--only none --bench`),
so the shares below are not dropped frames; the line above is a screen's clock.

| | Median | 95th percentile | Over 8.3 ms |
|---|---|---|---|
| As it is (only the dock, the card, the phone's pill and the room tags blur) | 4.00 ms | 8.60 ms | 7.9% |
| Chips and bar blurred too, as first built | 3.90 ms | 9.80 ms | 17.4% |
| No blur at all | 3.80 ms | 5.00 ms | 0.3% |

Side by side with main, 14 turns each: 10.1% over against main's 9.6%, median 4.00 both. Single turns ran from 2% to 18%, so that is no measurable difference.
The blur that is left is why the share is not near zero. Not measured on a real phone.

**The sheet and the dock, share of the window (emulated):** the lists and the catalogs 42.0% at most at 390x844, 360x740 and 768x1024 (the old panel's limit, asserted).
At 375x667 they take 46.2%: less would cut the catalog's cards. The start step is not held to it: 45.6% at 390x844, 50.8% at 360x740, because it shows three ways in.

**Text contrast**, measured against the brightest pixels behind it in every room and floor of the sample house (`?floors=all`) at the five widths: 4.69:1 or better.

**The second list of fixes (critics, 22 December).** Items 1 to 4 and 21 are done, and so are 5 to 20; none is left open. Item 5 is a note, below.

**Different from the spec, and why**

- **No blur on the chips and the bar.** Given up in the spec's order, because frames came late while the picture settled. Their fills are more solid instead
  (chips 84 and 74 percent, bar 92), and a floor's name has a dark plate, not a shadow: a shadow alone could not be read over a lit floor.
- **With no 3D, a route is gone:** main offered a text field and "Your own scan" there. Now there is only "Open the plan view", as section 7h asks. The name is not a button there.
- On a short phone the catalog's pictures are flatter.
- **More than three floors:** to a finger the stack opens a list of all floors; with a mouse each slab answers only on its own step. The stack never grows taller than three or four slabs did.
  On phones of 370 px and less it shows only for such a house.
- **Long names:** a floor's name takes two lines beside its chips (column 100 px, not 92). When the last step of the path would be cut, the floor step goes. A step before the last is cut only past 220 px (180 on a phone).
- **The house menu counts floors and rooms** from the house, and no longer says a scan is "as it was measured", which stopped being true after a swap.
- **During the build** the camera already keeps the finished page's room free, so it moves once. The card's place stays empty until the end.
- **A row for two of the same piece** goes to the next one with each click, also after the first was let go.
- **A phone on its side** (600 to 1023 px wide, up to 560 high): one row of chips, the dock one row, the card at the right. As a sheet it hid the house. At house level that row holds the floors' names.
- **Menus are 98.5 percent solid**, not 95: they sit in the dock, which has a blur of its own, so they cannot blur what is behind them.
- **On a phone** the floors' names share one column as wide as the longest (up to 110 px). A fixed piece shows its name and sentence in the bar, not a lone ✕.
- **The start step with your own scan in view** goes back to that scan, not to the sample house. A staged phone scan keeps its "Sample" tag in the dock.
- "Yours" (it was "Already here") counts your pieces and adds "· n added" for lights we put in.
- The camera's free rectangle makes the house about 23% smaller in the frame than before this brief. That is what the chosen picture shows.

**Not checked:** a real phone (all phone figures and pictures are emulated), Safari and Firefox, a screen reader. On a 667 px wide phone on its side a long room name is cut in the path (its chip shows it whole).

**Tools.** `tools/play-dock.mjs` (new, about 45 s) plays what the critics found: every sheet opened three times, the 1024 crossing, a really refused swap (your own sofa, put back after the new one
was moved), one camera move in a build, every floor and room of a five-floor house, the keyboard, the page with no 3D. `play-arrange.mjs` asserts 42% for the catalog again, and its `--bench` gives the shares above.
`tools/shots.json`: `sizes` takes one shot at several sizes, named like `docs/design/pictures/14-b-*` (those are JPEG now, 7.9 MB); `shoot.mjs --size 390x844` limits them; `no3d` is a browser that cannot draw the house.
`test/long-house.json` is a made-up house of five floors, one with eleven rooms, with long names.

## The lamp: money made quiet, and Ask AI in the room (brief 07)

Spec: `docs/design/07-ask.md`. It replaces sections 4.5, 4.6 and 7g of `14-ui.md`. Built pictures: `docs/design/pictures/07-b-*`, named like the designer's `07-*`.

**What is there.** (A) No figure at house and floor level, only "List". In a room the dock shows that room's own sum of new pieces with "Sample prices" under it; the house's
sum is only in the list, which the visitor opens. (B) A lamp at the centre of the dock (a paper lantern then, a pendant over the word "Ask" since brief 16). It opens a line in the place of the room chips. (C) A request is answered in the room:
its lamps drop and breathe, Stop, the changes land one at a time with their reasons, an answer card with Show before and Undo all, and a sentence for every failure. The showroom
no longer sends anyone to the workbench with a request.

- `web/lamp.js` (new): the lamp, the line and every state of a request (rest, ask, working, ready, landing, answered, fail).
- `web/core.js`: `mentions` (which room a sentence is about), `defaultRoom` (the one for a sentence that names none), `limitIn`, `takeAnswer` (reads the server's answer and trusts none of it), `landChanges`, `sums`, `planAnswer` and `planTries` (the built-in
  planner and the examples it can do). `holds()` also remembers wall and floor, so one undo restores them.
- `web/arrange.js`: a room is held still while its request is out; one request is one step of undo.
- **Every step passes `check()` before anything is drawn, in two places.** `ask.js` tries each change on the room as the ones before it left it, and turns down a change that does not fit, in words, while the
  rest goes on. The page checks again after every step (`takeAnswer`). One step that fails there, or steps out of order, refuses the **whole answer**: "The AI's answer could not be used." and nothing moves.
- **Sums.** "This request" is the room's new pieces after minus before, so a sofa swapped twice counts once, one that comes and goes counts for nothing, and the rows add up to it. It can be below zero.
- **Rugs, and pieces that overlap already.** `check()` refuses a rug that lies more than 10 cm over another rug (dragging by hand too). In a room where two pieces overlap already, any of them may move, turn or be
  swapped to a state where they overlap no more than they did; deeper is refused. A turn finds the nearest such place within 0.5 m, a swap within 0.4 m, and when there is none it says so. A rug stopped by a rug, or a piece that overlapped
  before you took it, says why at any distance, and when you let go it returns to exactly where it was. All other arranging rules are as on main: the 700 random steps in `npm test` give the same counts there (292 moved, 95 turned,
  114 swapped, 717 refused, 18 sent back). A drag that moves nothing now repeats its reason when you let go.
- **Two of the same, only in an AI answer.** `ask.js` leaves out an added piece when the same catalog piece is there already and more than a third of the smaller one's short side lies inside it: a rug on the same rug, a lamp in a lamp. Side by side is
  fine, a few centimetres apart too. The saved "movie nights" answer lands its sofa ($980) and its lamp ($70, 0.43 m from one like it, so the room has three) and lists the rug under "Not done".
- **When the reply on the card is not the AI's own.** `ask.js` always takes the signs < and > out of the AI's reply, leaves out sentences that speak of money, and cuts it at 320 characters. **As soon as the server turns down one of its changes** (locked, does not fit, over the
  amount, not a piece we have), the whole reply is replaced by ours: "2 changes were made, but not everything could be done." or "Nothing has changed.", then the first reason. The AI wrote its reply before anything was checked, so it would tell of
  a rug that is not there. Ours is not written as "I", and the card does not say whose words they are. What the AI itself says it cannot do replaces nothing. The reasons beside each change, and under "Not done" for what the AI says it cannot do, are the AI's, with sentences
  about money left out; with nothing left, a plain sentence of ours stands there.
- **The AI's instructions changed.** When catalog pieces stand in the room, one line follows the money line, for example: "Already in the room from the catalog: 2 of LP-112 (Paper shade floor lamp); RG-121 (Wool rug, berry). Don't add
  one of these again on your own." Until 24 December it ended "unless the person asks for another", and the live AI took "Add a plant" for a repeat and refused it (`docs/live-runs.md`). The rooms in the saved conversations hold no catalog pieces, so their prompts are the same as before.
- **The built-in planner** (`planAnswer`, what the public link runs with AI off) does only what the words name: swap, add or remove a kind of piece, smaller, bigger or cheaper, within an amount. It needs a verb it knows: swap, replace,
  exchange, change, switch (one thing *for* another); remove, get rid of, take out, take away, throw out; add, put, place; get, buy, want, need, would like (*a* piece, not *the* piece). Without a verb it takes "a new rug", "another lamp", "more plants", "a smaller sofa" and "something
  smaller than this sofa". Anything else, "I like the sofa" and "put the sofa there" among them, changes nothing and gets one sentence about what it can do.
  It calls a piece the cheapest, smallest or biggest only when that is so of its whole kind in the catalog; otherwise it gives size and price. "There is no free spot for a sofa" is said only after every sofa was tried at 5 cm steps
  in four directions and along the walls, which can hold the page for about half a second (0.7 s at most in the rooms tried). A piece you own has no price, so "cheaper" is refused for it, unless you give an amount: then that is the limit. A rug it adds lies clear of other rugs.
  The card starts with who did it. The examples shown with AI off come from `planTries`, which tries each one in that room first. The workbench's makeover still uses the older `basicPlan`: the same 45 plans as main's.
- `/api/health` also gives `backup` (does a second model stand by?), so the line says "A slow answer is handed to a faster backup model." only where that is true.

**Lines touched in `web/house.js`** (79 added, 14 removed; `git diff` shows them): `styleOf` (a wall colour on its way to a new one); `resize`, `frame`, `refit` and `resting` do not count the
breathing lamps as movement; `tween` takes `breath`; `stockKey` looks for the piece's own id first; one new block before `PIECE` with what a request needs (`prepare`, `become`, `breathe`, `glow`,
`calm`, spare lights so a new lamp needs no new shaders while pieces land, floors in another finish); `turn`, `slide` and `swap` can play side by side; `swap` gives and takes lights when old and
new differ in number. With `?bare` and no request, six views (house, floor, two rooms, turned, phone) are the same as main pixel for pixel.

**Measured on 22 December, this Mac, headless Chrome, 2880x1800**

| What, and by which clock | Figure |
|---|---|
| Frames drawn at rest: house and room, line closed, open, closed again, and answered, at 1440x900 and 390x844 | 0; no animation frame asked for, no timer, no animation running |
| The house alone, a frame while orbiting a room (`bench()`, batches): this / main, by turns | 3.53 and 3.54 / 3.51 and 3.50 ms |
| Turning the room, whole frames, Chrome with no screen to wait for, 3 s each, three times by turns: main | median 4.0 each time, 95th 7.9, 7.3, 7.5 ms, 3.3, 0.8, 1.2% over 8.3 ms |
| The same, this branch, line closed | median 4.1, 4.0, 4.0, 95th 7.2, 7.5, 7.7 ms, 0.9, 1.6, 1.6% over 8.3 ms |
| The same, line open | median 4.1, 4.0, 4.0, 95th 7.3, 7.5, 7.4 ms, 1.6, 0.7, 1.7% over 8.3 ms |
| **The critic's own figures**, same clock and size, their script: this / main / line open | median 4.9 / 4.9 / 4.1, 95th 10.2 / 10.0 / 8.7 ms, 14.6 / 15.5 / 7.5% over 8.3 ms |
| While a request works | the house draws every frame (1,030 of 1,030 in 2 s), because its lamps breathe. It stops when the request ends: 0 in the 2 s after Stop |
| Sofa picked, bar and card open, same clock (`play-arrange --only none --bench`) | median 4.00, 95th 8.30 ms, 4.9% over 8.3 ms |
| The wait (lamps breathing), whole frames, same clock | median 4.20, 95th 8.40 ms, 5.7% over 8.3 ms of 3,172 |
| A whole request on a 60 Hz clock, three times, about 590 frames each | one late frame (33 ms) each time, when the answer arrives |
| Changes landing, house frames that each wait for the GPU (reads slow: main's own orbit is 8.9 ms this way) | median 5.60, 95th 11.50 ms, 23.4% over 8.3 ms (main's orbit: 79.5%), slowest 68.8 |
| First / later visit, house on screen: this / main, one after the other | 1125 / 200 against 1115 / 182 ms |

Rounds two and three changed nothing in `web/house.js`. After the second, only the turning, the wait's frame count, the visits and the zeros at rest were measured again; after the third, only the visits (1125 / 199 ms).

Landing has no fair figure without a screen's clock: Chrome then queues frames faster than the GPU draws them and shows stalls of 400 ms that the 60 Hz clock does not have. No 120 Hz screen was used,
and no real phone.

**The two real requests the brief asks for.** Not made: they need the owner's leave. When it is given, from the repo root:

    node tools/film-ask.mjs --real .env.local --out /tmp/film-real

It sends **exactly two requests** to our server (one swap, one change of the whole living room, at 1440x900); a second one from the same page is stopped in the tool. For each, the server asks the models
at most four times (three answers, and one more if the first model fails), so **eight model calls at the very most, two if all goes well**. It writes a film strip and a picture of each, and `films.json` with
the answers, the times, which model spoke, and whether one undo put the room back exactly. Its `--real` path was tried against a local stand-in for the proxy: two calls, both films. Without `--real` it plays saved replies, free.

**Chosen where the spec was silent, contradicted itself, or did not work on screen**

- **A room makeovers skip, named alone,** turns Send off even when you stand in another room (the spec's table over its variant).
- **A press outside that closes the line does only that**; on empty ground it does not also leave the room.
- **Landing, or "nothing changed", lets go of the piece you had picked.** Stop and a failure give it back.
- **No ✕ on the answer card while changes land.** Leaving the room then finishes them at once; if the models are not loaded yet, the answer waits and the line says the room is ready.
- **More than five changes:** each step gets between 760 and 1,000 ms, not a flat 1,000.
- **Under 1024 px** "Before. Nothing is undone." is in the line, because the sheet covers the hint. "Another room" puts the rooms on rows of their own under 720 px, and on a phone "Working on the living room…" has
  its own row: in the drawn place it was three lines and stuck out.
- **A phone on its side:** the sums scroll with the list. With them fixed under it there was no height left for the changes.
- **One sentence more:** "A new piece did not load. Check the connection and send it again. Nothing has changed."
- **Changes without a swap** open with "One at a time, and the lamps come back up last." A room with no movable piece says "Tap Ask and say what you would like in this room."
- **Rows for a piece taken out, a wall or a floor are not buttons.** There is nothing to go to.
- **Another house, or the start step, stops the request.** While an answer waits for its room, undo is off for that room only.
- **The tally pressed while an answer shows** puts the answer away and shows the room's list.
- **Colours ease over 600 ms.** The spec points to a row for that in `DESIGN.md` which does not exist.
- **The planner is not the one in section 7.14**, which laid the whole room out again. Its by-line stands above the request, not under the changes.
- **The page gives up at 75 s, not 80:** the number the line says and the server's own limit. A quick "timeout" says "did not answer in time". Each failure names its own cause: the server had a problem, the answer could not be read, the
  server can't be reached (only this one speaks of the internet connection), the server got no answer from the AI.
- **The line holds more than it shows:** it fades where there is more and an arrow goes there. Wheel, drag and the arrow keys do too; from the list of rooms ↑ goes to the rooms, and Tab goes through them to Send. The field's description says so to a screen reader.
- **A request that names no room is sent, not asked about.** `defaultRoom(house, floor)` in `core.js` chooses: the living room, else the largest room a makeover can change; of the floor in view if it has one. The line says "In the living room" and has
  "Another room", which opens "Which room?" with the rooms; Send works all the while. The choice lasts until the words are cleared or the line is closed. Several rooms named: the first is changed, and the line says to ask again for the next, as before.
  A room makeovers skip, or one the house lacks, still stops the request when the words name it, and the line says so. Standing in one is no obstacle: the request goes to the living room, or the largest. The room's name on the line is a button too: it opens the other rooms, also from inside a room.
- **Spoken words are sent by themselves** 1.2 s after AssemblyAI says the sentence is over, 3.5 s when it ends in a comma or a word like "and". New words start the wait again. Hold, typing, Escape, the microphone or leaving the page stop it; pressing the microphone while it still listens sends at once. An um, silence, the minute's end and a lost connection send nothing.
- **While it waits** one hand from the lamp rests on each piece that went with the request, then in the middle of the room (`scout` in `web/hands.js`). It shows what was sent, not how far the answer is.
- **✕ or Escape on the answer card** puts the answer on the line by the lamp, with What changed, Show before and Undo all, at every width. The next Escape closes the line, the one after leaves the room.
- **Under 1024 px** the hint over the chips names the lamp from the first visit until it is used, at every level.
- **"Not keeping changes"** shows only where the browser blocks storage. Arrangements are lost on a reload in every browser, as before (`docs/FAKED.md`).
- `DESIGN.md` has the spec's edits and no others (its motion rows split over that table's three columns). Left as they were, though no longer true: section 8 still says "composer" and "hand-over", and section 5 still has rows for "the examples" and "the total".

**Looked at, because the spec had not drawn it:** pieces added, wall and floor colours landing, the planner's answer, lamps breathing in the living room and in the study with its single lamp (a gentle change, it does not read as a
fault), a 140-character reason (two lines on a desktop, five on a phone, nothing cut), a phone on its side, the start step with the lamp hidden. A piece taken out was seen only inside swaps and undo.

**Known, not fixed**

- **After Undo all, a request that brought a lamp leaves a spare light, its shaders and the new models in memory.** "Do it again" and the next request use them. Taking the light out makes every material build its shaders again, a pause of its
  own, so it stays; a later request makes more lights only when it needs more than are spare.
- The planner knows only the English words in `core.js`, and puts an added piece by rules of thumb: free, reachable, a small piece not between the sofa and the TV (a second sofa it does put there).
- Two rooms with the same name: the one in view is meant; from the whole house, the first.

**Not verified:** a real answer in the showroom; a real phone; a real phone keyboard (the line and dock rise above it when `visualViewport` is made to shrink, which is all headless Chrome can show); Safari, Firefox, a screen reader.

**Tools.** `tools/play-ask.mjs` (60 runs, about 2 minutes, `--only <word>`): mouse, finger and keyboard, undo exact by the room's data, Stop, every failure sentence, which room is meant, every example offered with AI off, a line with more than it shows,
44 px to a finger, money by level, nothing running at rest.
`tools/ask-stub.mjs` answers a page's requests from `test/ask-replies.json` through today's `ask.js`; everything shown from it is a saved reply. `tools/film.mjs` films the frames the browser itself shows: screenshots taken while
things move lost half of the line on a phone's page, which no frame on the screen did. `shoot.mjs` knows `ask`, `send`, `answered`, `touch`, `blocked`. `five-runs.mjs` asks in the room now and undoes it; with AI off it asks what the planner can do, and once what it can't.

## The landing page (brief 15-landing)

Spec: `docs/design/15-landing.md`. The page is `web/landing.html`; its scripts, pictures, clips and packed models are in `web/landing/`.

**What is there.** The first screen is a 13.7 s film drawn live in three.js: a phone sweeps the living room, the sweep becomes dots, edges and boxes, those become the house, and the lamps
come on, the scanned room last. Then the house can be turned, and a room tapped. Below: how a scan works, three recordings of the showroom, and the way in.

- **The film** is one table of times (`T`) and one function `at(t)` in `film.js`. `landing.html?t=3300` holds it at a moment, `?end` shows it at rest.
- **The front door** is the inline script at the top of `web/index.html`. A person on the bare address goes to the landing page. A query, a hash, a link from inside the site or a driven browser
  gets the showroom as before. `/?showroom` always opens it.
- **`house.js`** has one new word, `hush()`, which only the landing page calls. **`server.js`** knows `.mp4` and answers byte ranges.
- **After any change to a model in `web/models`, run `node tools/make-landing.mjs pack`.** `npm test` fails if the pack is stale; without it the page fetches the models one by one.

**Tools.** `tools/make-landing.mjs` makes everything that is a picture (`pack`, `stills`, `share`, `clips`, `strip`, `pages`, `watch`, `bench`; several at once with commas).
`tools/play-landing.mjs` plays the page as a visitor, 55 checks in 33 s, also from a plain file server over a copy of `web/`. `test/landing.test.mjs` checks the numbers in the words against the sample scan.

**Measured on 23 December, this Mac, Chrome without a window.** Every frame of the film is timed to a pixel read back, 1,080 frames a run.

| Pixels | Median | 95th percentile | Worst | Over 8.3 ms |
|---|---|---|---|---|
| 2880x1800, five runs | 2.9 to 3.0 ms | 4.5 to 5.0 ms | 13.2 to 14.9 ms | 0.09 to 1.2% |
| 1440x900, five runs | 1.3 to 1.8 ms | 2.7 to 3.3 ms | 11.7 to 12.8 ms | 0.09% in the last four |
| 780x1688 (a phone's size, not a phone), two runs | 1.3 ms | 2.8 ms | 11.7 to 12.0 ms | 0.09% in the last |

So the film is not free of late frames at 2880x1800: up to 13 in 1,080. At rest, and scrolled away: 0 frames drawn and 0 asked for. Played in real time it showed 819 frames in 13.69 s (60 a second).

| On a slowed line, our server, nothing compressed | 9 Mbit/s, 60 ms | 4 Mbit/s, 150 ms |
|---|---|---|
| Words painted | 120 ms | 216 ms |
| three.js first asked for | 555 ms | 1,244 ms |
| The film starts | 5.7 s (the designer's: 9.2 s) | 12.6 s |
| Loaded by then | 5,678 KB in 26 requests | the same |

A still visit (less motion, saving data, no WebGL): 6 requests, 649 to 691 KB at 1440x900, 461 to 464 KB at 390x844, no three.js.
Largest files: `house.pack` 3,764 KB (the 31 models are 7.7 MB loose), clips 255 to 507 KB each, fetched only in view. All of `web/landing/` with the page: 8.6 MB.
The showroom's own first visit, with the front door in place: 1,104 ms, later 195 ms (brief 14 measured 1,137 and 185).

**Different from the spec, and why**

The spec says to port the page and film as they are; the task asked for the film to be made better beat for beat. The strips are side by side in `docs/design/pictures/`: `15-film-strip-*` (designer), `15-build-strip-*` (built).

- **The sweep.** Dots now spread out from the phone as its screen comes on, before it turns. The scan runs a little ahead of the phone, less and less, so the last corner is found as it stops. The turn has a longer ease out.
- **The phone** has a black edge, four corner marks and a line that fills, and a darker picture. Before, it read as a blue card. Its picture is drawn with the frame it belongs to; it was one frame late.
- **The pull-back.** The upper floor is hidden until the camera leaves the room, then comes down into place. Before, its shadow lay in the room with nothing to explain it. The camera ends on a slow last turn that stops with the light.
- **The lamps** overshoot a little and settle, with more time between them. The film is 13.7 s because of this.
- **The models come as one compressed file** with a ring of progress round the play button. That is the 9.2 s to 5.7 s above. It also means the page fetches something the showroom does not, so the
  showroom's own model files are fetched afterwards, at rest, and only with a mouse. On a phone the showroom loads its models itself.
- **"Ask for a change"**, not "ask the lamp", in the opening words and step 3: it is the button's own word since brief 16.
- **Neither optional picture is used** (the hand, the LiDAR dot), by the orchestrator's ruling, and the page does not look for them. The share picture does use Astra's `share-plate.jpg`, with our house over it.
- With less motion a step shows its clip's last frame, not its first. Under 1024 px a stronger shade lies under the film's controls. Sizes no longer break over two lines. The two facts are equal columns.
- `bench` times single frames, not batches of 40: a batch hides a slow frame.

**Faults in the staged page, fixed here:** scrolling out and back quickly, or resizing quickly, left the house blank or unfinished; a comment had swallowed the line that sets the film's first frame;
the tablet's scan picture was cropped, so its numbers pointed at the wrong things.

**The three recordings** were made again after brief 16 and show the pendant and "Ask". When the showroom's look changes: `node tools/make-landing.mjs clips` (70 s, `CLIPS=/tmp/x` to try it elsewhere), then
`strip,pages`, and look at them. If the house itself changes, `stills,share` too. The film was timed before brief 16 was merged; that merge touched neither `house.js` nor the film.

**A fault in the showroom, fixed here (`web/lamp.js`).** Under 1024 px, with the list or the things that fit open, a tap on Ask lit the dock and showed nothing. The same tap did nothing while a request was out.
Now Ask closes that sheet and shows the line; a picked piece stays picked, and an answer that came in under the list is shown, not thrown away. Eight new runs in `tools/play-ask.mjs` (`--only "Ask over"`) play it at
390 and 768; all eight fail on the old code.

**`tools/shoot.mjs` takes 9.8 minutes for all 271 shots; `factory/checks.json` gave it 12 at the time.** The landing shots had taken it to 12.9, and the factory's stop looked like a browser crash. It now takes five stills at a time, not three,
and says so in `faults.json` when it is stopped from outside. More shots need a higher `timeoutMin`.

**If the played tools time out, look at whether the Mac is asleep.** On battery with the screen off it wakes for under a minute at a time, and `caffeinate -d` does not wake it. `caffeinate -diu -t 2400` beside them does.

**Not checked:** a real phone, Safari, Firefox, a screen reader, a link-preview service. `og:image` is relative here; `tools/make-public.mjs` writes the full address (brief 17).
Phones on their side and windows wider than 1920 px were not drawn or checked.


## The landing page, second pass: the scroll bar runs the film (brief 17-landing-2)

Spec: `docs/design/17-landing-2.md`. Read the section above first: the film, the packed models and the front door are brief 15's and still work as it says. Where the two differ, this one is right.

**What is new.** Scroll down from the resting house and its lamps go out one by one. After a moment of night the phone is there, and the scroll bar runs the scan: seven short chapters, forwards or backwards, ending with the lamps.
The headline is moon blue while the house is dark and turns cream as the lamps come on. "Open the showroom", or a tap on a room, glides the house to where the showroom keeps it, and the showroom opens on that very picture.

- **The track.** `html.scrub` makes `#take` 400svh tall (340svh under 1024 px) with the stage stuck to the window. The class is set only when the film can run. Without it (less motion, saving data, no WebGL, a failed load, no script,
  a computer whose first film ran slower than 45 ms a frame) the page has brief 15's still plate in `#scan` instead. `?noscrub` shows that page with the film. `__scrub.at(0.4)` puts the track at a place.
- **The film chases the scroll bar, on the clock** (page.js): a 110 ms ease, forwards at most 3 times real speed, up to 6 times when it is more than 1.5 s behind, backwards at most 5 times. It stops drawing when it arrives.
- **Two sides of a cut.** Up to 0.10 of the track is the resting house going dark; after it is the scan. `cross()` changes sides behind a night that falls and lifts.
- **`film.rest()` keeps the film's things and hides them**, so scrolling can wake it. `film.end()` still removes them.
- **The hand-off.** `leave()` in page.js uses the showroom's own camera moves (`focusHouse`, `focusRoom`), waits for the house to rest, and puts a JPEG of it in `sessionStorage['houseos:handoff']` with the time, the address and the window's size.
  A script in `index.html` shows it if all three fit and it is under 10 s old, and removes the key either way. `home.js` then skips the opening and fades the picture once its own house is drawn. With no key, nothing in the showroom changes.
  In the middle of the film, with less motion or from further down the page, it is a plain link.
- **`SHOWROOM()` in page.js repeats the space the dock takes (`inset()` in dock.js).** Change one, change both: `npm test` compares them and `play-landing` compares the two cameras.
- **`web/house.js` was not touched.**
- **Five small textures** in `web/landing/tex/` (93 KB) light the film: grain, haze, two for the phone, moonlight through a window. The film does not wait for them; anything late is drawn in code. `make-landing.mjs tex` copies them from
  `.design/variants/17/astra/`.

**Publishing.** `node tools/make-public.mjs <folder> [address]` makes the public copy: `web/` and the three three.js files. It writes the full address of the share picture into both pages, because link previews need one.
`web/` itself keeps the relative address, so a local run never points at the public site. Default address: https://determined-okapi-225.convex.site. It uploads nothing.

**Tools.** `make-landing.mjs` has new jobs: `tex`, `scroll` (the track under a fast wheel and a thumb), `leave`. `tools/play-landing.mjs` now makes 89 checks; `--only hand` plays the hand-off. `shots.json` knows `"nojs"`.
Pictures: `docs/design/pictures/17-build-*`.

**Measured on 23 December, this Mac, Chrome without a window**, each frame timed to a pixel read back.

| Pixels | Frames | Median | 95th percentile | Over 8.3 ms |
|---|---|---|---|---|
| 2880x1800, the film (`bench`) | 1,080 | 2.9 ms | 4.9 ms | 2, worst 12.6 ms |
| 2880x1800, at 1, 3 and 6 times forwards, 3 and 5 times backwards | 5,943 | 3.0 to 3.7 ms | 5.4 to 6.1 ms | 1, worst 11.8 ms |
| 1440x900, the film | 1,080 | 1.4 ms | 3.2 ms | 0, worst 6.3 ms |
| 780x1688 (a phone's size, not a phone) | 1,080 | 1.4 ms | 2.8 ms | 0, worst 5.9 ms |

The late frame in the second row, and in four more runs, is the film's very first, drawn after the graphics card has been idle, while the picture is still black. At rest, held half way down, and scrolled away: 0 frames drawn, 0 asked for.
Real scrolling (slow, a flick, back, keys, touch at 390x844): every frame on the screen's beat, 16.7 ms, worst 16.8.

| Brief 15 and this page, taking turns on a slowed line | 9 Mbit/s, 60 ms | 4 Mbit/s, 150 ms |
|---|---|---|
| Words painted, 15 | 104 to 116 ms | 220 ms |
| Words painted, now | 112 to 124 ms | 256 ms |
| The film starts, 15 | 5.75 s | 12.6 s |
| The film starts, now | 5.90 s | 12.9 s |

Weight: before the words, the page itself, 38 KB (was 27). Before the film, 5,802 KB in 31 requests (was 5,678 in 26). `web/landing/` with the page, 8.76 MB (was 8.64). A still visit: 7 requests, 685 to 727 KB at 1440x900, 496 to 500 KB at 390x844.
The showroom's own first visit: 1,102 ms, later 174 ms (1,110 and 187 before, measured the same hour).

**Different from the spec, and why**

- **The speed limit rises to 6 times.** At 3, someone who flicked to the end had scrolled past before the lamps came on.
- **A slow computer is one over 45 ms a frame, not 24.** A phone saving power shows 30 frames a second and would have lost the track.
- **The showroom's numbers** in the spec were a guess at the bottom edge (96 and 118). They are 180 for the house, 224 on a tablet, 214 on a phone, read from the dock.
- **A tapped room is travelled to before the page changes**; the spec sent the whole house's picture to a room's page.
- **Leaving in the middle of the film** lets night fall for 200 ms first. A plain link cut hard.
- **The grain** came so faint that it could not be seen; the tool makes it stronger and halves its size.
- **On phones the headline rises 10 px as it fades, not 36**: it ran into the top line.

**Brief 15's small faults, fixed:** the caption no longer hangs on "Loading the house" when a script fails; buttons are at least 44 px on phones; missing furniture files give the still, not an empty house; a fast flick past the film draws
nothing off screen; no sideways scroll at 320.

**Checks that changed.** None was dropped. (1) "Nothing moves by itself" now ignores animations tied to the scroll bar, which the browser calls running though they stand still. (2) "The film left nothing in the scene" is asked after
`film.end()`; at rest it now asks that nothing of the film is visible. (3) The wheel, drag and stopping checks run word for word on `?noscrub`, with new ones for the track beside them. (4) The shot `landing-scan` shows the track; its old picture is `landing-plate`.

**Not checked:** a real phone, Safari, Firefox, a 120 Hz screen, a screen reader, a link-preview service.

**`tools/shoot.mjs` now takes 302 shots in 11.2 minutes** (it was 271 in 9.8); `factory/checks.json` gives it 20.

## The landing page, third pass: light, and six small faults (brief 18-landing-light)

Read the section above first: the track, the cut and the hand-off work as it says, except where this one differs. There was no separate spec; the pictures decided. `web/house.js` was not touched, and no three.js file was added to the public copy.

**The light** is in `web/landing/light.js` (new, 19 KB). It makes four things; `film.js` places them and says when.

- **`makePhone`**: a rounded metal body with true edges, lit by one made-up studio (`studio()` in the shader: a cool window on the left, a warm lamp on the right). The glass reflects that window, so it slides over the screen as the phone turns.
  Behind the phone is one quad with its shadow and the light of its screen; the floor and the nearest dots catch the same light (`uSpot`, `uHand`).
- **`makeMoon`**: a shaft of moonlight from the scanned window (10 steps a pixel), where it lands on the floor, and 420 specks of dust in it.
- **`makeStrikes`**: a core, a streak, a halo and lit air round each bulb for about a second. The lamp itself goes past full and settles on exactly its resting level.
- **`makeGrain`**: fine film grain, gone before the film ends.

There is no bloom pass of ours: values over 1 bloom in the finish `house.js` already has. **At rest all of it is hidden, and the house is main's, pixel for pixel**: 0 of 15,552,000 values differ at 2880x1800, 0 of 3,949,920 at 780x1688.
Dots now have depth (near ones large and soft, far ones dim). `--flash` on the stage (0 to 1, 0 at rest) warms the headline and the page as each lamp strikes. The page's own grain is baked on the night colour (`tex/grain-night.png`), because soft light on near-black does nothing.

**The six faults**

1. **A flick.** On touch screens the track has eight scroll-snap stops (`.stop` in `landing.html`), so a flick lands on a chapter. They must stay close together: Chrome ignores `scroll-snap-stop` in this mode and only pulls to a stop within about a third of the window. From the foot down the page is free.
   "Scan again" at the foot runs the scan at its own speed; a finger, key or wheel takes over.
2. **A jump** is a cut (`leap()` in page.js): over 3.9 s ahead or 5.2 s behind, night falls and the film goes on just before the new place, or as the lamps come on. Top speed is 3 again, not 6.
3. **The upper floor** is laid where it belongs once the camera is far enough back. It is whole and clear of the button at 1024, 1440 and 1920; before, it dropped in from above the frame.
4. **Phones:** the scan starts 26% down the window, not 43%. The step number shares the heading's line. A resize in mid film also no longer turns the house.
5. **The hand-off** is skipped when `localStorage['house-in-view']` is `mine`: that visitor gets a plain link.
6. **The hand-off picture** goes by itself if a script fails, or after 9 s. `home.js` stops that timer.

**Tools.** `make-landing.mjs light` makes the two close strips, and with `BEFORE=http://localhost:<port>` (another copy of the site, running) the side by side. `play-landing.mjs` makes 101 checks. The shots `landing-again` and `landing-strike` are new. Pictures: `docs/design/pictures/18-build-*`.

**Measured on 23 December, this Mac, Chrome without a window**, taking turns with brief 17's page.

| | Brief 17 | Now |
|---|---|---|
| 2880x1800, the film, median and 95th percentile of 1,080 frames | 2.9 and 5.1 ms | 3.4 and 5.5 ms |
| the same, frames over 8.3 ms, a run | 1 to 3 | 1 to 5; worst 11.6 to 14.5 ms |
| 2880x1800, at 1, 3 and 6 times forwards, 3 and 5 backwards | 1 over of 5,943 | 1 over of 6,195, medians 3.4 |
| 1440x900 | median 1.4, worst 6.3 ms | median 1.5, worst 7.0 ms |
| 780x1688 (a phone's size, not a phone) | median 1.4, worst 5.9 ms | median 1.6, worst 6.8 ms |
| Draw calls in the film | 231 | 234 |
| Frames drawn at rest, held, scrolled away | 0 | 0 |
| Words, 9 and 4 Mbit/s | 120 to 124, 240 ms | 116 to 124, 252 ms |
| The film starts, 9 and 4 Mbit/s | 5.90, 12.86 s | 5.86, 12.80 s |
| Before the film | 5,765 KB in 31 requests | 5,721 KB in 29 |
| The page itself, before the words | 38 KB | 41 KB |
| `web/landing/` with the page | 8.76 MB | 8.72 MB |
| The showroom's first and later visit | 1,123 and 201 ms | 1,110 and 182 ms |

The late frames are the film's first ones, while the graphics card wakes up and the lit still is fading over them. When it was fully asleep, up to 12 of the first 15 frames took 8 to 13 ms; brief 17's page was less exposed to this because each frame cost half a millisecond less.
Grain, moonlight and the phone's own camera therefore start a quarter of a second in or later. From there on no frame went over. The full shoot takes 308 shots in 11.1 minutes.

**One check changed:** "never faster than six times" on a full jump now asks for a cut, with the lamps under twice their speed; a nearby place is run to under 3.4 times with no cut. Nothing was dropped.

**Not checked:** a real phone (flicks were made by Chrome's own touch input), Safari, Firefox, a 120 Hz screen, a screen reader.

## Sound, and a narrower moonbeam (brief 19-sound)

Everything about the sound is in `docs/design/19-sound.md`: each cue with its trigger, level and length, the default and why, what it costs. The WAVs are in `docs/design/sound/`.

- **`web/sound.js`** holds the engine, the showroom's cues and the button. **`web/landing/foley.js`** is the film's sound; `page.js` tells it where the film is in `tick()`, and `leap()`, `cross()` and `leave()` call its `cut()`.
- **To add a cue:** a line in `CUES`, and `cue('name', what)` where it happens (`arrange.js`, `lamp.js` and `home.js` have `cue`). Without `sound.js` a call does nothing. Then `node tools/make-sound.mjs` and `node tools/play-sound.mjs`.
- **The times in `CUES` repeat house.js's** (0.12 s to the floor, 0.156 for a swap, 0.5 for a turn). Change a move there, change its sound here.
- **`film.marks()`** (film.js) lists when each thing in the film happens. A new part of the film is silent until it is in there and in `foley.js`.
- **A button gets its recording by what it is** (`PRESS` in home.js): `aria-expanded` opens or closes, `aria-pressed` toggles, `.x` closes, anything else is a tap.
- `server.js` knows `.m4a`. `make-public.mjs` needed nothing: it copies all of `web/`, and `play-sound` checks that the new files are in the copy and sound from a plain file server.

**The moonlight** (`light.js`, `beam()`) is one narrow beam from the lower half of the window to its patch on the floor, with a faint second one, and 250 specks of dust inside it. It was a broad smoky shape that stood behind the phone at 390.
Pictures: `docs/design/pictures/19-moonlight-before-after.jpg`. At rest the house is still main's: 0 values differ at 2880x1800 and at 780x1688.

**The words on the landing page, two decisions of the owner's (23 December)**

- **The line under the film is gone** ("Drawn live from our sample scan…"). The line by the button and "What you will need" say what is true of the scanner. The film's label and bar moved down into its place, and under 1024 px the film has that height. A visitor who gets a still still reads that it is a picture. No shipped picture or clip had the line in it; the pictures of briefs 15 to 18 in `docs/design/pictures/` do, as a record.
- **iPhone LiDAR is on the first screen:** a small line over the headline (`.brow`, lit as the headline is), the first sentence, two of the film's labels, the title, the previews of both pages and the share picture (`make-landing.mjs share`). "How a scan works" and the first chapter say "A camera sees a picture; LiDAR measures the room, with light of its own."
  Not "to about a centimetre", because Apple publishes no such figure. Not "even in the dark" either: Apple asks for 50 lux or more for RoomPlan, which our scanner uses and which needs the camera too (WWDC22 session 10127, WWDC23 session 10192).

**Checks changed.** `npm test` and `play-landing` asked for the line under the film. They now ask that it is gone, and that "The iPhone scanner is written and has not been released." is in the window, whole and uncovered, at the first paint at 360, 390, 768 and 1440, with the LiDAR line on one row, the new sentence and the button.
`npm test` also refuses "scanned with an iPhone", a centimetre and "in the dark". The Tab key makes 13 stops, not 12, and "Sound" must be the third. Nothing else changed.

## The landing page, fourth pass: a sofa's link, and who does the work (24 December)

**From top to bottom.** The first screen has the headline "Paste a sofa link. See if it fits your house.", the box, the three examples and the partners' names; the film still plays beside them. Then the scan the scroll bar runs, "Follow one sofa", the three recordings, what a scan is, the way in, and "Built with".

- **Why the story comes after the film.** The idea and the way in are on the first screen, so nobody has to scroll for them. The film ends on the lit house, and the story puts a sofa in it. "How a scan works" moved down to stand beside "Yours starts with a scan". The partners' names on the first screen jump past the film.
- **The link goes in the address:** `./?showroom&link=<the address, encoded>`. The box is a plain form and the examples are plain links, so both work without a script (the form then writes `?showroom=&link=...`). With one, `page.js` checks the address by the same rule as `link.js`, and `leave()` brings the lit house along.
- **The showroom's side** is `link` in `home.js` and `link.js`: see "A shop's link in the dock" below.
- **The pictures** are `web/landing/img/sofa-*.jpg`, made by `node tools/make-landing.mjs sofa` (10 s) from the readings kept in `convex/utils/examples.ts`. Make them again when the showroom's look, the sample house or those readings change.
- **Partners** are plain names in our own type, not logos. `npm test` holds their links, the reading, the two answers and the examples to the real files, and refuses a partner we do not use.
- **Tools.** `play-landing.mjs` has two new parts, `--only link` and `--only follow`. `shots.json` has `landing-sofa-1` to `-5`, `landing-sofa-no` and `landing-built`.

## A shop's link in the dock

It was a headline, a field and three examples over the top of the house. Now `web/link.js` has a button beside the lamp (`#linkbtn`) and a line (`#linkline`) that opens in the place of the rooms, with Ask's own CSS (`.lampline`).
`DESIGN.md` section 9 has the rules.

- **One line at a time.** `link.js` closes the lamp's line through `other()`, and `lamp.js` closes the link's the same way, also when an answer that waited comes up. While a request is out the link's line does not open: it says to wait.
- **Both lines take a press on empty ground for themselves** (`spent()`): it closes the line and does not leave the room.
- **Pasted anywhere:** a whole `http(s)` address, pasted while no field is in use, opens the line and is sent. Words, an address inside a sentence and a link to this app itself are left alone.
- **`?showroom&link=<address>`** opens the line with that address in it once the house is drawn and the server has answered. It is read by itself only when the page before was one of ours (`document.referrer`): each new read costs money. From anywhere else, and
  with a browser that tells no referrer, it waits in the field for a press. `home.js` takes `link` out of the address first, so a reload reads nothing. A bad address is ignored.
- **`localStorage['showroom-linked']`** is set the first time the line opens. Until then the quiet line over the rooms, at house level, says what a link is for.
- **The two-row dock** (under 1024 px) has the list on the first row, because the link's button took its place. The lamp is centred by itself there, not by its neighbours. On a phone "Sample prices" may take two lines, and while a piece is picked the floor stack goes, so the path keeps its room.
- **The lamp's hover label is gone:** the button stands there. The key, `/`, is in the lamp's `title`.
- **The camera's frame is the same with a server and without**, so the house no longer moves after the landing page hands over.
- `docs/demo.mp4`, `docs/shot.jpg` and the words in `docs/demo-script.md` still show the field at the top.

`tools/play-share.mjs` plays it: a first visit, the two lines taking turns, a press outside, pasting anywhere, the keyboard. **Not checked:** a real phone and its keyboard, Safari, Firefox, a screen reader.

## The mark in the dock: a pendant over the word "Ask" (brief 16)

Spec: `docs/design/16-orb.md`. Built pictures: `docs/design/pictures/16-b-*`, named like the designer's `16-pick-*`.

**What changed.** `mark()` in `web/lamp.js` replaces the paper lantern, with one block of CSS in `web/index.html`. Place, sizes (70, 58, 56 px), keys, roles and behaviour are as they were. The hints say
"Tap Ask…" instead of "the lamp", and the button's name starts with "Ask" in every state. A failed request puts the lamp out until the words change. Three words in `DESIGN.md`'s tokens.
`tools/play-ask.mjs` has two new runs: nothing runs after a failure, at both sizes.

**`.dock.lit { z-index: 5; }` is needed, and does one thing more.** It keeps the line's shadow off the lamp. The bar, the slot and the line lie as before. But while a request is out, the "Which house" menu used to open
behind the line, its rows out of reach (seen at 1024, 844, 768 and 390 wide); now it opens in front.

**Different from the spec**

- **No CSS `filter` inside the SVG.** Safari's engine ignores it there: the shade stayed lit after a failure and the beam had hard edges. The blur is now an SVG filter, and the failed shade has its three colours written out
  (`#4a3e31`, `#60584b`, `#68655e`, the spec's brightness .42 and saturate .5 worked out). In Chrome the picture is the designer's.
- **"a room" where there is no "this room".** The spec's "Tap Ask to change this room" also showed at house and floor level on a phone, and in rooms makeovers skip (Entry hall, Powder room). There it says "Tap Ask to change a room".

**Left as it was, though no longer true:** the row "The lamp, working" in `DESIGN.md` still tells of a light circling inside the paper. The spec gives no edit for it. Now: beam and halo breathe .68 to 1, 68 half-cycles, and the ring fills.

**Seen on the way, not from this change:** in headless Chrome with four pages loading side by side, the house now and then never comes to rest (3 of 64 loads of the page before this change, 2 of 38 after). Cause not found.

**Not verified:** a real iPhone or Safari itself (only Playwright's WebKit, 1440 wide, at rest, working and failed), Firefox (the house did not come to rest there in 40 s, headless), a screen reader, voice control.

## House file

`{version: 2, name, floors: [{id, name, rooms: [{id, name, poly, height, openings, items, wall, floor}]}]}`, lowest floor first.

- Metres. x right, z down on the plan. All rooms share house coordinates, so floors stack directly.
- `poly` has positive area; edge i runs from corner i to i+1, and `edges(poly)[i].n` points into the room.
- `openings`: `{type: door|window|opening, edge, start, width, y, h}`. A doorway between rooms exists in both. Ids starting `copy-` were mirrored by `shareDoors`.
- `items`: x/z are the centre, `rot` is radians, front faces `(sin rot, cos rot)`. Prompts use degrees. A `sku` means it is new, from the catalog. Type `fixture` is always locked.

## Ask AI: `POST /api/ask`

Send `{room, request, selected, budget, house, catalog}`. `room` is a room from the house file, `selected` an item id or null, `budget` the most the
room's new pieces may cost (or null). `house` (other rooms' names, as text) and `catalog` (only if the person opened their own) are optional. An amount in the sentence,
like "under $1,500", also caps what that request buys. The server stops at 75 seconds; five live answers on 24 December took 6 to 37.

```
{ status: 'done' | 'partly' | 'none',      // partly: something was refused. none: the room is as it was
  reply: 'I swapped the sofa…',            // one or two sentences, safe to show. Never claims a change that was refused
  changes: [{ step: 1,                     // play in this order. Changes sharing a step happen together (a TV with its stand)
              kind: 'swap' | 'move' | 'turn' | 'add' | 'remove' | 'wall' | 'floor',
              id, sku, name,               // the piece now in the room (for remove, the one that left). sku: new catalog piece, or an existing one's
              reason: 'Its rust colour warms up the pale walls.',
              price: 980,                  // difference in dollars, below 0 when a new piece is taken out or swapped for a cheaper one
              from, to }],                 // whole items as in the house file, null for add/remove. For wall and floor, the old and new value
  refused: [{ code: 'locked' | 'fit' | 'budget' | 'unknown' | 'cannot', why: 'one plain sentence', kind, id, sku, name }],
  total: { before, after, change, bought, budget, left, limit },   // dollars. bought is after minus before, like change. limit: the amount said in the sentence, or null
  room,                                    // the room after every change
  tries, seconds }
```

- `Core.playChanges(room, changes, step)` gives the room after that step, and without `step` it equals `room`. Every step passes `check()`.
- For "Undo all", keep the room you sent and put it back. If the person edits while waiting, drop the answer or ask again.
- Failures are `{error, code}` with a sentence that can be shown: `off` 503, `busy` 503, `timeout` 504, `offline`, `key`, `ai_error` and `bad_answer` 502, `bad_request` 400 (or 413 over 25 MB). Nothing has changed.
- Escape every string: names and reasons come from a model.
- `GET /api/health` gives `{claude, ai, backup}`. `ai` is `proxy`, `claude` or null. `claude` is true for either, because the page still looks for it.
- Models: see `docs/ai-results.md`. `/api/estimate` uses Llama 4 Scout, because gpt-oss-120b can't see.

**What a page that asks must handle** (the showroom does)

- **Waits of up to 75 seconds.** Most answers in the trial took 2 to 30, and one of five on 24 December took 36.7. After 37.5 seconds, or when gpt-oss-120b is busy or answers with an error, Llama 4 Scout takes over; not when the proxy
  can't be reached or refuses the key. It follows requests less well, and the response doesn't say which one answered.
- **Show `refused` as well as `reply`.** `reply` gives at most the first reason. Everything turned down is only in `refused`, even when `status` is `partly` and the room did change.
- **Say "the AI", not "Claude".** The proxy's model isn't Claude, and the page's words were changed on 22 December. `/api/health` says who answers, in `ai`.
- **Photos are dropped on the proxy route.** The page sends them with a makeover, but gpt-oss-120b can't see, so the server leaves them out without saying so. Don't tell people their photos were used.

## Rules to keep

- Claude never supplies measurements for a LiDAR scan and never has the last word on fit. Every layout goes through `check()`.
- Treat the AI's output, scan files and catalogs as untrusted: validate in `core.js`, escape in the UI.
- Locked items must not move. The budget is a hard limit.
- The keys stay in `server.js`. Never log them or the proxy's address: the log takes failure words only from the fixed lists there.

## State of the work

- **Working:** showroom front page (sample house, two floors, nine rooms, real models), a request answered in the room (played with saved replies and the built-in planner), opening a scan in the showroom with the build sequence, multi-floor scan import, room picker by floor, plan and 3D for one room, editing, room makeover, house-wide shopping list.
- **Real model calls through the proxy:** `/api/ask` on 12 requests with two models, seven makeovers (six from the page itself), one photo estimate from a screenshot. **Never tried:** Claude itself, and a real answer in the showroom (`tools/film-ask.mjs --real` is ready for it).
- **`ios/` has never run on a real device:** it builds, runs in a simulator, and its conversion and handover are tested there, also with Apple's published scan of a real home (`test/apple-home.json`; `ios/Tests/RealScanTests.swift` takes any folder of CapturedRoom files). `StructureBuilder` gives back no rooms in a simulator, so joining is untested; the app then sends the rooms as scanned. The scanning screen itself (`ScanView.swift`), joining rooms and the camera permission have never run.
- **In `core.js` but not used by the UI yet:** `houseJobs`, `addRoom`, `moveRoom`, `turnRoom`, `rejoin`. All have tests. (`behind` is used by the showroom, to find the walls two rooms share.)

## Next tasks, in order

1. **Run `ios/`** on a LiDAR phone. Scan two rooms, then two floors. Save the JSON as a test fixture, without photos.
2. **Try more real makeovers.** Seven have been answered through the proxy, in 13 to 34 s. In the last five, 4 of 10 options failed the fit check, and the study got none that fit (`docs/runs.md`). Next: small rooms, and how often the page's own retry saves them.
3. **Stacked house view: built**, as the showroom (`web/house.js`), not in `view3d.js`. It shows the sample house and an opened scan, and pieces can be arranged in both. Next: try it on a real iPhone.
4. **Whole-floor plan** in `drawPlan`: every room on the floor, tap to select, zoom to a room.
5. **Whole-house makeover**: a "This room / Whole house" choice, `houseJobs()` for the split, `makeover({..., house})` per room, three at a time, rooms appearing as they finish. A failed room keeps its layout.
   Done when the total stays in budget, undo reverts the whole makeover, and before/after works on the house.
6. **Move pieces between rooms**, and move, turn or reassign a room using the `core.js` helpers.
7. **Real catalog** in `web/catalog.json`. The 35 sample pieces have GLB models; swap in the real products (see `README.md`).
8. **Resume interrupted scans** with ARKit relocalisation, and save each room as it finishes.
