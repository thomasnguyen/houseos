# House makeover

Scan a house with LiDAR, edit each room as a floor plan or in 3D, ask Claude for a makeover, and get a shopping list.

The spec is `PRD.md`. The current state and next tasks are in `HANDOFF.md`.

Safari can't read LiDAR, so a small iPhone app does the scan and hands it to the web app it displays.

## Run it

1. `ANTHROPIC_API_KEY=your-key node server.js` (Node 18 or later, nothing to install)
2. Open http://localhost:8787. Without a key, makeovers use a simple built-in planner.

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
Types: sofa, armchair, chair, coffee table, dining table, nightstand, desk, shelf, sideboard, bed, lamp, rug, tv, plant.

## Files

| File | Job |
| --- | --- |
| `web/core.js` | Room file, scan conversion, fit check, planner, Claude prompts |
| `web/view3d.js` | Cutaway 3D view |
| `web/app.js`, `web/index.html` | Interface |
| `server.js` | Serves the app, calls Claude |
| `ios/` | LiDAR scanner |
| `test/` | `node test/core.test.js`; browser tests are explained in `HANDOFF.md` |
