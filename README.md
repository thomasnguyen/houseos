# House makeover

Scan a house with LiDAR, edit each room as a floor plan or in 3D, ask Claude for a makeover, and get a shopping list.

The spec is `PRD.md`. The current state and next tasks are in `HANDOFF.md`.

Safari can't read LiDAR, so a small iPhone app does the scan and hands it to the web app it displays.

## Run it

1. `npm install` once. It brings in three.js, which our own server hands to the page, so the app runs with the network off (apart from AI).
2. `ANTHROPIC_API_KEY=your-key node server.js` (Node 18 or later)
3. Open http://localhost:8787. Without a key, makeovers use a simple built-in planner.

Set `CLAUDE_MODEL` to try another model. The default is `claude-opus-5-6`.
The server has no login, so keep it on a private network. Anyone who can reach it can spend your API credit.

## Scan with an iPhone

You need a Mac with Xcode and a LiDAR iPhone or iPad on iOS 17 or later. The simulator can't scan.

1. `brew install xcodegen`, then `cd ios && xcodegen && open RoomMakeover.xcodeproj`
2. Pick your team under Signing & Capabilities, change the bundle ID, and run on the device.
3. Enter the "For the iPhone app" address that the server prints. Phone and computer must be on the same Wi-Fi.
4. In the app: Scan, Scan with LiDAR, walk the first room, Finish room, then Next room for each room on every floor, and House done.
   Keep the app open the whole time. The rooms only line up if the session isn't interrupted.

## Your catalog

Replace `web/catalog.json`. Each item needs `sku`, `name`, `type`, `price`, `w`, `d`, `h` (metres).
Optional: `color` (#rrggbb), `tags`, `url` (https), `model` (a GLB path such as `models/sofa.glb`, inside `web/`).
Models are scaled to the listed size and should face +Z.

The sample catalog is 35 made-up pieces with our own models. See them all at `/catalog-sheet.html` (`?type=sofa,bed` for a
close-up, `?turn=180` for the backs). Change a shape in `tools/models/pieces.mjs`, then `npm run models` rebuilds the GLBs
and `catalog.json`. Wood grain and fabric are added by `web/models/finish.js`, from the finish name on each material.
The boucle, weave, leather and ash textures come from `tools/make-textures.mjs` (needs ffmpeg).

Furniture found by a scan has no model of its own, so 3D shows the closest shape, stretched to the scanned size. Fixtures
(fridge, stove, sinks, bath, toilet, washer, stairs and so on) have one model per kind: `web/models/fixtures.json` lists them,
`web/models/fixtures.js` picks one, `tools/models/fixtures.mjs` draws them, `/catalog-sheet.html?set=fixtures` shows them.
They are not products.

Types: sofa, armchair, chair, coffee table, dining table, nightstand, desk, shelf, sideboard, bed, lamp, rug, tv, plant.

## Files

| File | Job |
| --- | --- |
| `web/core.js` | Room file, scan conversion, fit check, planner, Claude prompts |
| `web/view3d.js` | Cutaway 3D view |
| `web/models/` | Furniture and fixture models, textures and their sources |
| `tools/make-models.mjs` | Builds the furniture and fixture models and the catalog |
| `web/app.js`, `web/index.html` | Interface |
| `server.js` | Serves the app, calls Claude |
| `ios/` | LiDAR scanner |
| `test/` | `npm test`; browser tests are explained in `HANDOFF.md` |
