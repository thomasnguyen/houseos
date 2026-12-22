# House makeover: handoff notes

Hackathon app. Scan a whole house with LiDAR, view it as floor plans and stacked 3D, ask Claude for a makeover, get a shopping list. The spec is `PRD.md`; read it first.

## Run and test

- `ANTHROPIC_API_KEY=... node server.js`, then http://localhost:8787. Run `npm install` once for three.js. Without a key, makeovers use the built-in planner.
- `node test/core.test.js` tests the logic. Run it after every change to `web/core.js`.
- Browser tests need Python Playwright, Google Chrome and a local copy of three:
  `npm i --prefix /tmp/t three@0.160.0`, then `python3 test/ui.py /tmp/t/node_modules /tmp/t` and `python3 test/claude.py /tmp/t/node_modules /tmp/t`.
  Both scripts point at `/usr/bin/google-chrome`; change `executable_path` on a Mac. Run `ui.py` first, since `claude.py` uses its screenshot.
- iPhone app: `cd ios && xcodegen && open RoomMakeover.xcodeproj`. Needs a real LiDAR device.

There is no git ignore file yet. Before the first commit, ignore `.env`, `node_modules/` and `ios/*.xcodeproj/`.

## How it fits together

- `web/core.js`: all logic, no DOM. Shared by the browser (`window.Core`) and Node.
- `web/view3d.js`: Three.js cutaway view. three comes from `node_modules` through `server.js`. Draws one room today.
- `web/app.js`, `web/index.html`: interface. No build step or framework.
- `server.js`: static files plus `/api/makeover` and `/api/estimate`, which build the prompt on the server and call Claude.
- `ios/`: SwiftUI shell around the web app, plus the RoomPlan scanner. The page posts `"scan"` to `webkit.messageHandlers.roomScanner`; the app replies with `window.receiveScan(json)`.

## House file

`{version: 2, name, floors: [{id, name, rooms: [{id, name, poly, height, openings, items, wall, floor}]}]}`, lowest floor first.

- Metres. x right, z down on the plan. All rooms share house coordinates, so floors stack directly.
- `poly` has positive area; edge i runs from corner i to i+1, and `edges(poly)[i].n` points into the room.
- `openings`: `{type: door|window|opening, edge, start, width, y, h}`. A doorway between rooms exists in both. Ids starting `copy-` were mirrored by `shareDoors`.
- `items`: x/z are the centre, `rot` is radians, front faces `(sin rot, cos rot)`. Prompts use degrees. A `sku` means it is new, from the catalog. Type `fixture` is always locked.

## Rules to keep

- Claude never supplies measurements for a LiDAR scan and never has the last word on fit. Every layout goes through `check()`.
- Treat Claude's output, scan files and catalogs as untrusted: validate in `core.js`, escape in the UI.
- Locked items must not move. The budget is a hard limit.
- The API key stays on the server.

## State of the work

- **Working:** multi-floor scan import, room picker by floor, plan and 3D for one room, editing, room makeover, house-wide shopping list.
- **Only tested with a stand-in:** Claude's replies. No real model call has been made.
- **Never compiled or run:** everything in `ios/`.
- **In `core.js` but not used by the UI yet:** `houseJobs`, `addRoom`, `moveRoom`, `turnRoom`, `rejoin`, `behind`. All but `behind` have tests.

## Next tasks, in order

1. **Compile and run `ios/`** on a LiDAR phone. Scan two rooms, then two floors. Save the JSON as a test fixture, without photos.
2. **Try a real makeover** with an API key. Log time and fit-check failures over five requests.
3. **Stacked house view** in `view3d.js`. One group per floor, about 3 m apart, then house, floor and room focus with floor buttons. Look: walls cut at 1.1 m with cream caps, pale ground, long soft shadow, orange pins for new pieces and blue for locked. Between rooms, use `behind()` to make each wall half the gap thick, and draw a shared door once. Merge each piece into one mesh and rebuild only rooms whose data changed.
   Done when the sample house shows all 13 rooms, a tap selects a room or piece, and it stays smooth on an iPhone.
4. **Whole-floor plan** in `drawPlan`: every room on the floor, tap to select, zoom to a room.
5. **Whole-house makeover**: a "This room / Whole house" choice, `houseJobs()` for the split, `makeover({..., house})` per room, three at a time, rooms appearing as they finish. A failed room keeps its layout.
   Done when the total stays in budget, undo reverts the whole makeover, and before/after works on the house.
6. **Move pieces between rooms**, and move, turn or reassign a room using the `core.js` helpers.
7. **Real catalog** in `web/catalog.json`. The 35 sample pieces have GLB models; swap in the real products (see `README.md`).
8. **Resume interrupted scans** with ARKit relocalisation, and save each room as it finishes.
