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
- iPhone app: `cd ios && xcodegen && open RoomMakeover.xcodeproj`. Needs a real LiDAR device.

`tools/five-runs.mjs` goes through the whole app five times from a fresh start (`docs/runs.md`). Free unless you pass `--ai`.

## How it fits together

- `web/core.js`: all logic, no DOM. Shared by the browser (`window.Core`) and Node.
- `web/view3d.js`: Three.js cutaway view. three comes from `node_modules` through `server.js`. Draws one room today.
- `web/index.html`, `web/home.js`: the showroom, the first page. It hands a request to the workbench by address (`workbench.html?house=sample|mine&tab=makeover&room=<id>&ask=<text>`); it never starts a makeover itself.
- `web/house.js`, `web/theme.js`: the showroom's 3D (`DESIGN.md` section 4). It draws only while something moves, then settles and stops. Useful addresses: `/?still`, `/?focus=room:Kitchen`, `/?az=130`, `/?floors=all`, `/?open=1500`, `/?debug` (prints shader errors, which are off otherwise).
- `web/dock.js`: what floats over the house (section "HouseOS" below). `web/start.js`: which house is in view (the menu behind the ⌃⌄ in the dock), the start step, dropping a file, refusals, and which house is in view. Each house has its own view and canvas; the one out of sight sleeps (`sleep()`, `wake()` in `house.js`). `readScan()` in `core.js` decides what a file is and writes every message.
- `web/build.js`: the build sequence, on one clock (`buildTimes()` in `core.js`). Time it with `(await import('./build.js')).benchBuild(window.__house)`; it was about 3 ms a frame at 2880x1800 on 22 December.
- `web/showroom.json`: the pieces, wall colours and lamps `furnish()` in `core.js` adds to the sample scan.
- `web/workbench.html`, `web/app.js`: the workbench, which was the first page before. No build step or framework in either.
- The house in view is the house. `?house=sample` opens the dressed two-floor showroom in the workbench (saved as `room-makeover-sample`), `?house=mine` the opened scan (`room-makeover-v2`, which the showroom reads and writes too). `house-in-view` remembers which. The workbench's edits to the sample don't show in the showroom; its edits to your own scan do. With no `?house=` and nothing saved, the workbench opens the plain three-floor scan.
- **The wait before the build sequence:** the page makes a second view for the opened house: its own WebGL context, its geometry, and its shaders handed to the browser. That holds the page for one stretch: about 50 ms once the browser has those shaders, about 380 ms the first time. It is mostly shaders. The visitor sees no frozen frame: the lamps go out (340 ms), then the old picture fades into an empty night (220 ms), a fade the browser runs by itself, and only then does the stretch start. The night stays empty for about half a second under "Reading the scan", then the pile of slabs fades in (220 ms). Filmed in headless Chrome on this Mac, 22 December, with no shader cached. A drag or Skip in that stretch is answered up to 0.4 s late. Not checked on a phone, where the night will be longer.
- **Limits on a scan** (`MOST` in `core.js`): 40 rooms, 12 floors, 600 pieces, 100 m across, 200 of any one thing in a room (walls, corners, doors), 20 MB. Over 20 MB says how big the file is; over the rest says "This scan is too big to draw."
- **The AI instructions changed:** `makeoverPrompt` now tells the AI that catalog pieces already in the room count towards the budget, what they cost, and how much is left to add. The check afterwards always counted them; the AI wasn't told. The built-in planner counts them too, and when they alone are over the budget it adds nothing and says so. **The new sentence has not been tried with the real AI.**
- **Storage may be blocked or full.** Every read and write of `localStorage` and `sessionStorage` is guarded: the page works and doesn't remember. An opened scan then lasts until the page closes and can't be handed to the workbench; the page says both.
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
- `ios/`: SwiftUI shell around the web app, plus the RoomPlan scanner. The page posts `"scan"` to `webkit.messageHandlers.roomScanner`; the app replies with `window.receiveScan(json)`.

## HouseOS: the interface over the house (brief 14-ui)

Spec: `docs/design/14-ui.md`; rules: `DESIGN.md` sections 1 to 9. The name is `Core.NAME`; only the two pages' `<title>` repeat it.

**What is there.** No side rail. The house fills the window. Over it: the name (goes to the whole house); the dock (floor stack, path, which
house, composer, undo and redo, total); every room as a chip, one row a floor; one card at the right (new pieces, things that fit, or the start step),
a sheet under 1024 px; and a bar on the picked piece with Turn, Lock, Swap.

- `web/dock.js` draws the dock, chips, new-pieces list and menu, and places the bar. `home.js` calls `paint()` (words) and `lay()` (measuring) from `draw()`;
  `arrange.js` fills the bar and the catalog; `start.js` the start card and the menu.
- The bar follows in the house's own frames: `api.onDraw?.()` at the end of `placeLabels()`, the only line added to `house.js`. No loop, timer or observer of our own runs at rest.
- `Core.barSpot` places the bar, `Core.rowsShown` picks the rows of chips. Both have tests.
- The camera keeps clear what `inset()` in `dock.js` says: `B` (chips and dock) below, the card at the right. `B` is held through the start step and the build.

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
- **With no 3D, a route is gone:** main offered the composer and "Your own scan" there. Now there is only "Open the plan view", as section 7h asks. The name is not a button there.
- **On a phone the list has no "Whole house" footer**: the pill at the top says the same sum and "Sample prices". On a short phone the catalog's pictures are flatter.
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
- **A room makeovers skip** keeps its composer: it says "Makeovers skip this room." and Send does nothing.
- "Already here" counts your pieces and adds "· n added" for lights we put in.
- The camera's free rectangle makes the house about 23% smaller in the frame than before this brief. That is what the chosen picture shows.

**Not built:** the ask cards of section 7g (brief 07). Sending still opens the workbench with the words filled in.

**Not checked:** a real phone (all phone figures and pictures are emulated), Safari and Firefox, a screen reader. On a 667 px wide phone on its side a long room name is cut in the path (its chip shows it whole).

**Tools.** `tools/play-dock.mjs` (new, about 45 s) plays what the critics found: every sheet opened three times, the 1024 crossing, a really refused swap (your own sofa, put back after the new one
was moved), one camera move in a build, every floor and room of a five-floor house, the keyboard, the page with no 3D. `play-arrange.mjs` asserts 42% for the catalog again, and its `--bench` gives the shares above.
`tools/shots.json`: `sizes` takes one shot at several sizes, named like `docs/design/pictures/14-b-*` (those are JPEG now, 7.9 MB); `shoot.mjs --size 390x844` limits them; `no3d` is a browser that cannot draw the house.
`test/long-house.json` is a made-up house of five floors, one with eleven rooms, with long names.

## House file

`{version: 2, name, floors: [{id, name, rooms: [{id, name, poly, height, openings, items, wall, floor}]}]}`, lowest floor first.

- Metres. x right, z down on the plan. All rooms share house coordinates, so floors stack directly.
- `poly` has positive area; edge i runs from corner i to i+1, and `edges(poly)[i].n` points into the room.
- `openings`: `{type: door|window|opening, edge, start, width, y, h}`. A doorway between rooms exists in both. Ids starting `copy-` were mirrored by `shareDoors`.
- `items`: x/z are the centre, `rot` is radians, front faces `(sin rot, cos rot)`. Prompts use degrees. A `sku` means it is new, from the catalog. Type `fixture` is always locked.

## Ask AI: `POST /api/ask`

Send `{room, request, selected, budget, house, catalog}`. `room` is a room from the house file, `selected` an item id or null, `budget` the most the
room's new pieces may cost (or null). `house` (other rooms' names, as text) and `catalog` (only if the person opened their own) are optional. An amount in the sentence,
like "under $1,500", also caps what that request buys. Allow 80 seconds; most answers take 2 to 30.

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
  total: { before, after, change, bought, budget, left, limit },   // dollars. limit: the amount said in the sentence, or null
  room,                                    // the room after every change
  tries, seconds }
```

- `Core.playChanges(room, changes, step)` gives the room after that step, and without `step` it equals `room`. Every step passes `check()`.
- For "Undo all", keep the room you sent and put it back. If the person edits while waiting, drop the answer or ask again.
- Failures are `{error, code}` with a sentence that can be shown: `off` 503, `busy` 503, `timeout` 504, `offline`, `key`, `ai_error` and `bad_answer` 502, `bad_request` 400 (or 413 over 25 MB). Nothing has changed.
- Escape every string: names and reasons come from a model.
- `GET /api/health` gives `{claude, ai}`. `ai` is `proxy`, `claude` or null. `claude` is true for either, because the page still looks for it.
- Models: see `docs/ai-results.md`. `/api/estimate` uses Llama 4 Scout, because gpt-oss-120b can't see.

**What brief 07 must handle**

- **Waits of up to 75 seconds.** Most answers in the trial took 2 to 30. After 37.5 seconds, or an error, Llama 4 Scout takes over from gpt-oss-120b. It follows
  requests less well, and the response doesn't say which one answered.
- **Show `refused` as well as `reply`.** `reply` gives at most the first reason. Everything turned down is only in `refused`, even when `status` is `partly` and the room did change.
- **Say "the AI", not "Claude".** The proxy's model isn't Claude, and the page's words were changed on 22 December. `/api/health` says who answers, in `ai`.
- **Photos are dropped on the proxy route.** The page sends them with a makeover, but gpt-oss-120b can't see, so the server leaves them out without saying so. Don't tell people their photos were used.

## Rules to keep

- Claude never supplies measurements for a LiDAR scan and never has the last word on fit. Every layout goes through `check()`.
- Treat the AI's output, scan files and catalogs as untrusted: validate in `core.js`, escape in the UI.
- Locked items must not move. The budget is a hard limit.
- The keys stay in `server.js`. Never log them or the proxy's address: the log takes failure words only from the fixed lists there.

## State of the work

- **Working:** showroom front page (sample house, two floors, nine rooms, real models; hands requests to the workbench, but doesn't show the sample house's makeover when you come back), opening a scan in the showroom with the build sequence, multi-floor scan import, room picker by floor, plan and 3D for one room, editing, room makeover, house-wide shopping list.
- **Real model calls through the proxy:** `/api/ask` on 12 requests with two models, seven makeovers (six from the page itself), one photo estimate from a screenshot. **Never tried:** Claude itself, and Ask AI from the page, which has no screen for it yet (brief 07).
- **Never compiled or run:** everything in `ios/`.
- **In `core.js` but not used by the UI yet:** `houseJobs`, `addRoom`, `moveRoom`, `turnRoom`, `rejoin`. All have tests. (`behind` is used by the showroom, to find the walls two rooms share.)

## Next tasks, in order

1. **Compile and run `ios/`** on a LiDAR phone. Scan two rooms, then two floors. Save the JSON as a test fixture, without photos.
2. **Try more real makeovers.** Seven have been answered through the proxy, in 13 to 34 s. In the last five, 4 of 10 options failed the fit check, and the study got none that fit (`docs/runs.md`). Next: small rooms, and how often the page's own retry saves them.
3. **Stacked house view: built**, as the showroom (`web/house.js`), not in `view3d.js`. It shows the sample house and an opened scan, and pieces can be arranged in both. Next: try it on a real iPhone.
4. **Whole-floor plan** in `drawPlan`: every room on the floor, tap to select, zoom to a room.
5. **Whole-house makeover**: a "This room / Whole house" choice, `houseJobs()` for the split, `makeover({..., house})` per room, three at a time, rooms appearing as they finish. A failed room keeps its layout.
   Done when the total stays in budget, undo reverts the whole makeover, and before/after works on the house.
6. **Move pieces between rooms**, and move, turn or reassign a room using the `core.js` helpers.
7. **Real catalog** in `web/catalog.json`. The 35 sample pieces have GLB models; swap in the real products (see `README.md`).
8. **Resume interrupted scans** with ARKit relocalisation, and save each room as it finishes.
