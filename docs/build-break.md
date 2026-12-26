# HouseOS for Build Break: what we are building

*The plan of 23 December. Since then Ask runs on Cloudflare Workers AI and Hedra was dropped, until 26 December: Ask runs on it now, with Cloudflare as the backup. The table of functions below is kept up to date.*

Entry for https://buildbreak.sh, Week 2, closes Sunday 27 December 2026, 11:59 PM PT.
Pitch: **Paste a sofa link. See if it fits your house.**

Stack, chosen by the owner on 23 December: Convex, Firecrawl, Hedra, Sentry, AssemblyAI. Nothing else.

| Partner | Job in the app |
|---|---|
| Convex | Saves a house, syncs it live between people on the same link, runs every server job, checks fit on the server |
| Firecrawl | Reads name, price and size from a furniture shop's page |
| Hedra | The language model behind "Ask" (`https://api.hedra.com/v3/chat/completions`, OpenAI format, default model `glm-5.3`) |
| AssemblyAI | Speaking to "Ask": streaming speech to text. The words land in the same box you can type in |
| Sentry | Errors from browsers, cleaned first |

Priority if time runs short: Convex, Firecrawl, Hedra, Sentry, AssemblyAI.

## Rules
- `web/core.js` decides what fits, in the browser and in Convex (import it, never copy it). AI and scraped data are untrusted.
- Honest: never invent a size, a price or a result. A size we could not read is asked for. A real shop's piece is drawn as our nearest model
  stretched to its real size, and the page says so. Update `docs/FAKED.md`.
- No key: that feature says it is off and the rest works. No partner keys exist on this Mac yet. Tests use a local stand-in server, chosen
  by a base-URL environment variable, and nothing may call that a live result.
- Without Convex, the app works as it does today. `npm test` keeps passing.
- Keys live only in Convex environment variables. Never in the repo, a log, a reply or a browser.
- Plain JavaScript in `web/`, no framework. `tools/vendor.mjs` bundles the Convex browser client and Sentry into `web/vendor/live.js`
  (esbuild, which convex brings). TypeScript in `convex/`.
- Files in `convex/` stay small and start with a comment on what they do.
- Initial build constraint: local/anonymous Convex only; no cloud project, deployment, push, publication, purchase or commit. The owner later authorized further work; see `docs/live-runs.md` for the live release and tests.

## The contract between `convex/` and `web/`
A house's link is `/?house=<slug>`. The slug is random (128 bits or more). Whoever has the link can edit; the page says so. No accounts.
A house can have a second slug, `viewSlug`, which only looks. `houses.get`, `presence.beat`, `presence.list` and `products.list` take either; every other function that takes a slug refuses it
with `kind: 'look'` (`products.get`, `asks.get` and `products.fit` in the shape they answer in). `test/functions.mjs` lists all of them, and `test/access.test.mjs` fails when a new one isn't listed. The edit slug is never sent to a viewer.
`visitor` is a random id kept in the browser. Expected failures are returned as `{ ok: false, kind, message }`, not thrown.

| Function | Type | Arguments → result |
|---|---|---|
| `status.get` | query | `{}` → `{ firecrawl, ask, assemblyai: booleans, sentryDsn: string or null }` |
| `houses.create` | mutation | `{ house, visitor }` (a Core house) → `{ ok, slug }` |
| `houses.get` | query | `{ slug }` → `null` or `{ name, house, versions: { [roomId]: number }, canEdit }`, `house` put together from its rooms. `canEdit` is false for a view-only link; only a pending replacement edit link receives `pendingEdit: true` |
| `houses.viewLink` | mutation | `{ slug }` → `{ ok, viewSlug }`, made the first time it is asked for |
| `houses.resetViewLink` | mutation | `{ slug }` → `{ ok, viewSlug }`; requires the edit link, replaces the view-only link and stops future queries and subscriptions with the old one. An existing viewer can keep data already received; the edit link stays valid |
| `houses.prepareEditLink` | mutation | `{ slug }` → `{ ok, editSlug }`; an editor gets the same pending replacement until it is finished or cancelled. Both edit links work during preparation |
| `houses.cancelEditLink` | mutation | `{ slug }` → `{ ok }`; the current edit link cancels a pending replacement. Repeating it is safe |
| `houses.finishEditLink` | mutation | `{ slug }` → `{ ok }`; called with the replacement link, makes it current and revokes the old edit link. Repeating it after a lost response is safe; the view link stays valid |
| `rooms.save` | mutation | `{ slug, roomId, items, fittings, wall?, floor?, baseVersion, visitor }` → `{ ok, version }`; or `kind: 'stale'` (someone else changed it), `kind: 'fit'` (core.js refused it) |
| `presence.beat` | mutation | `{ slug, visitor, roomId?, pieceId? }`, about every 10 s and when either changes → `{ ok, visitor: your own public id }`, so the page can leave itself out of the list |
| `presence.list` | query | `{ slug }` → `[{ visitor: public id that is not the secret one, name, colour, roomId, pieceId, looking }]`, `looking` for someone on a view-only link; stale people are removed by a scheduled job |
| `products.read` | mutation | `{ slug, url, type?, visitor }` → `{ ok, productId }`; schedules the Firecrawl action; the same link is reused for a day |
| `products.get` | query | `{ slug, productId }` → `{ status: 'reading' or 'ready' or 'needs_size' or 'failed', message?, product? }` |
| `products.setSize` | mutation | `{ slug, productId, type, w, d, h, visitor }` metres, typed by the person and marked as such |
| `products.list` | query | `{ slug }` → this house's ready products |
| `products.fit` | query | `{ slug, productId, roomId, pieceId }` → `{ fits, reason }` from core.js, for the piece it would replace |
| `asks.start` | mutation | `{ slug, roomId, request, selected?, visitor }` → `{ ok, askId }`; schedules the model's action, which reuses `ask.js` |
| `asks.get` | query | `{ slug, askId }` → `{ status: 'thinking' or 'ready' or 'failed', message?, answer? }`; `answer` has the shape `/api/ask` returns today |
| `voice.token` | action | `{ slug, visitor }` → `{ ok, token, url, sampleRate, expiresIn, seconds }`: open `url + '&token=' + encodeURIComponent(token)` as a WebSocket within `expiresIn` seconds, send 16-bit mono PCM; the session ends by itself after `seconds`. Send `{"type":"Terminate"}` to stop |

A product: `{ sku: 'link-<id>', name, type, price or null, currency, w, d, h, color, url, shop, sizeFrom: 'page' or 'you', readAt, saved }` (`readAt`: when the page was read, in milliseconds; `saved: true` marks the saved reading of an example link). `type` is one of the catalog's types.
Only US dollars count towards a budget; other currencies are shown and not summed.

Details settled while building `convex/`:
- `rooms.save` takes `wall` and `floor` too, because an answer from Ask can change them. Left out means unchanged.
- `rooms.save` accepts a layout that core.js passes against the stored room, or against the room as the house was first saved. The second lets undo
  bring back a scan whose pieces overlapped from the start.
- `rooms.save` sets the type, size and price of a piece with a `sku` from the catalog or the linked product. An unknown sku is refused (`kind: 'bad'`).
  A linked piece not priced in US dollars has `price: 0` in a room, so no sum counts it.
- `products.get` with `needs_size` returns `product` too, with `null` for what the page did not say (`type`, `w`, `d`, `h`), to fill the form in.
- With `needs_size`, `product.loose` holds three numbers the page gives without saying which is which: `{ text, n: [number, number, number], unit: 'mm' |
  'cm' | 'm' | 'in' | 'ft' | null }`. For example `{ text: "228 x 95 x 83 cm", n: [228, 95, 83], unit: "cm" }`. `n` is as printed and in the page's order; `unit` is
  null when the page names none; `text` is the quote, at most 80 characters. It is left out unless the page gives exactly one such triple. `w`, `d` and `h`
  stay null: the person says which is which, through `products.setSize`.
- `products.setSize` also corrects a ready product, as long as it stands in no room.
- Other values of `kind`: `off` (no key), `busy` (rate limit), `missing` (no such house, room or product), `bad` (input refused). `message` can be shown as it is.
- `/api/health` on the Convex site answers `{ claude: false, ai: null, backup: false, convex: <deployment url> }`, for a page served from there.

Rate limits per house and for the whole site guard everything that costs money. Inputs have size limits.
