# HouseOS

Walk through a lit two-floor sample house in 3D, open any room in the workbench, ask AI for a makeover, and get a shopping list.
Or open a scan of your own house, from "Your own scan" on the first page: it builds itself in front of you from the file's real rooms and
sizes. Then edit it, one room at a time. No scan? The sample scan does the same.

The spec is `PRD.md`. The current state and next tasks are in `HANDOFF.md`. Where things stood on 22 December 2026 is in `docs/MORNING.md`.

Safari can't read LiDAR, so a small iPhone app is meant to do the scan and hand it to the web app it displays. That app is written but has
never been built or run.

## Run it

1. `npm install` once. It brings in three.js, which our own server hands to the page, so the app runs with the network off (apart from AI).
2. For AI, put `AI_PROXY_URL` and `AI_PROXY_TOKEN` in `.env.local` (git ignores it). Or set `ANTHROPIC_API_KEY` to use Claude.
3. `npm start` (Node 22.9 or later), then open http://localhost:8787. A visitor on that bare address sees the landing page first; http://localhost:8787/?showroom goes straight in. Without either key, makeovers use a simple built-in planner.

If both are set, the proxy is used; `AI=claude` switches and `AI=off` turns it off. `AI_MODEL` picks another proxy model
(default `@cf/openai/gpt-oss-120b`, chosen in `docs/ai-results.md`), `CLAUDE_MODEL` another Claude (default `claude-opus-5-6`).
The server has no login, so keep it on a private network. Anyone who can reach it can spend your AI credit.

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
After a change to a model run `node tools/make-cards.mjs`, which draws the catalog's pictures again (35 files, about 360 KB), and `node tools/make-landing.mjs pack`.
The boucle, weave, leather and ash textures come from `tools/make-textures.mjs` (needs ffmpeg).

Furniture found by a scan has no model of its own, so 3D shows the closest shape, stretched to the scanned size. Fixtures
(fridge, stove, sinks, bath, toilet, washer, stairs and so on) have one model per kind: `web/models/fixtures.json` lists them,
`web/models/fixtures.js` picks one, `tools/models/fixtures.mjs` draws them, `/catalog-sheet.html?set=fixtures` shows them.
They are not products.

Types: sofa, armchair, chair, coffee table, dining table, nightstand, desk, shelf, sideboard, bed, lamp, rug, tv, plant.

## Files

| File | Job |
| --- | --- |
| `web/core.js` | Room file, scan conversion, fit check, planner, AI prompts |
| `web/view3d.js` | Cutaway 3D view |
| `web/models/` | Furniture and fixture models, textures and their sources |
| `tools/make-models.mjs` | Builds the furniture and fixture models and the catalog |
| `web/index.html`, `web/home.js` | The showroom: the sample house, its floors and rooms |
| `web/landing.html`, `web/landing/` | The landing page: its film of a scan (`film.js`), the light in it (`light.js`), how it behaves (`page.js`), its pictures, clips, the textures the film is lit with (`tex/`) and the sample house's models in one file |
| `web/sound.js`, `web/sound/`, `web/landing/foley.js` | The sound: the engine, the showroom's cues and the button, the recorded buttons (MIT, `THIRD-PARTY-NOTICES.md`), and the landing film's |
| `web/dock.js` | What floats over the house: the dock, the rooms as chips, the card at the right, and where the bar on a picked piece goes |
| `web/start.js`, `web/build.js` | Opening a scan, switching between the sample house and yours, and the house building itself |
| `web/house.js`, `web/theme.js` | The night-time 3D house, and every colour, light and timing in it |
| `web/arrange.js` | Moving, turning, locking, undoing and swapping a piece in the showroom |
| `web/card.js`, `web/cards/` | The catalog's pictures: how one is lit, and the 35 drawn ahead by `tools/make-cards.mjs` |
| `web/showroom.json` | What the sample house is dressed with |
| `web/workbench.html`, `web/app.js` | The workbench: scan, arrange, makeover, shop, plan view |
| `server.js` | Serves the app, calls the AI |
| `ask.js` | Ask AI: prompt, checks and retries for one room |
| `tools/five-runs.mjs` | Goes through the whole app five times from a fresh start, for `docs/runs.md`. Free unless you pass `--ai` |
| `tools/try-ai.mjs` | Tries models on 12 requests, writes `docs/ai-results.md` |
| `tools/make-landing.mjs` | Makes the landing page's stills, clips, share picture and packed models, and times and films it |
| `tools/play-landing.mjs` | Plays the landing page: loading, the film, the scroll bar, the clips, the stills, the way into the showroom, a plain file server |
| `tools/play-sound.mjs` | Listens to both pages: nothing before a tap, each cue once, muted and hidden are silent |
| `tools/make-sound.mjs` | Renders every cue and the landing film to WAV in `docs/design/sound/` and measures them |
| `tools/make-public.mjs` | Makes the copy to put on a plain file server: `web/` and three.js's three files, with the share picture's full address. Uploads nothing |
| `ios/` | LiDAR scanner |
| `tools/play-dock.mjs` | Plays the interface: sheets, floors, the menu, a refused swap, a scan's build, the page with no 3D |
| `tools/play-arrange.mjs` | Plays the showroom with a mouse and a finger: move, turn, undo, swap, and checks the total |
| `test/` | `npm test`; browser tests are explained in `HANDOFF.md` |
