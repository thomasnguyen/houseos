# Five runs, 22 December 2026

Two sets of five, both with the real proxy. The way through the app worked ten times out of ten.

- **First set, 09:34: the AI answered none.** The connection failed each time and the simple built-in planner stepped in.
- **Second set, 09:48: the AI answered all five.** Four gave a right change that fit. The fifth, the study, gave nothing that fit.

Every run in both sets began with a restarted server and an empty browser profile. Times are seconds, in headless Chrome on this Mac.

## First set: no answer

| Step | Run 1 | Run 2 | Run 3 | Run 4 | Run 5 |
|---|---|---|---|---|---|
| Started (PST) | 09:34:14 | 09:35:35 | 09:35:56 | 09:36:16 | 09:36:36 |
| Screen | 1440x900 | 390x844 | 1440x900 | 1440x900 | 390x844 |
| 1. Open the showroom, opening included | 2.33 | 2.33 | 2.35 | 2.35 | 2.34 |
| 2. Go to a floor | 1.32, Main floor | 1.34, Upstairs | 1.32, Main floor | 1.32, Main floor | 1.36, Upstairs |
| 3. Go into a room | 1.35, Living room | 1.40, Main bedroom | 1.35, Kitchen | 1.34, Study | 1.38, Kids' room |
| 4. Send a request, land in the workbench | 0.08 | 0.07 | 0.08 | 0.08 | 0.08 |
| 5. Press "Design my room" | **71.22** | **10.73** | **10.77** | **10.70** | **10.73** |
| Proxy requests | 1 | 1 | 1 | 1 | 1 |
| What came back | not reached, 71.0 s | not reached, 10.5 s | not reached, 10.5 s | not reached, 10.5 s | not reached, 10.5 s |
| Who made the two options | built-in planner | built-in planner | built-in planner | built-in planner | built-in planner |
| 6. Shopping list, total | 0.04, $1,360 | 0.03, $265 | 0.03, $265 | 0.04, $265 | 0.03, $265 |
| 7. Back to the sample house, same room | 0.79 | 0.83 | 0.79 | 0.99 | 0.82 |

The requests, in order: "Cosier for movie nights, under $1,500", "Calmer colours in the main bedroom", "Swap the chairs for black ones",
"More light for reading", "Make this room cosier, under $1,500". All ten options passed the fit check and stayed under $1,500.

`tools/five-runs.mjs` marked all five of these runs as failed ("BROKE"), because the browser's console showed the 502 our server sends when the
AI can't be reached. Every step still finished.

## Second set: five answers

One request a run, no retries by hand. All five came back with HTTP 200. The first set's requests, rooms and screens were used again.

| Step | Run 1, Living room | Run 2, Main bedroom | Run 3, Kitchen | Run 4, Study | Run 5, Kids' room |
|---|---|---|---|---|---|
| Started (PST) | 09:48:41 | 09:49:04 | 09:49:39 | 09:50:11 | 09:50:46 |
| 1. Open the showroom | 2.35 | 2.34 | 2.33 | 2.35 | 2.34 |
| 2. Go to a floor | 1.32 | 1.36 | 1.32 | 1.30 | 1.36 |
| 3. Go into a room | 1.37 | 1.39 | 1.34 | 1.34 | 1.40 |
| 4. Send, land in the workbench | 0.10 | 0.08 | 0.07 | 0.07 | 0.08 |
| 5. Press "Design my room" | **13.03** | **25.57** | **22.44** | **24.69** | **33.79** |
| The AI's own time | 12.9 | 25.5 | 22.3 | 24.5 | 33.7 |
| Options that passed the fit check | 2 of 2 | 1 of 2 | 2 of 2 | **0 of 2** | 1 of 2 |
| Right change for the request | yes | yes | yes | **no** | yes |
| Cost of what fit (limit $1,500) | $795, $1,340 | $305 | $260, $655 | none | $415 |
| Second try wanted by the page | no | yes, stopped | no | yes, stopped | yes, stopped |
| 6. Shopping list | 0.03, $795 | 0.02, $305 | 0.04, $260 | 0.04, $265 (planner's) | 0.03, $415 |
| 7. Back to the sample house | 0.80 | 0.83 | 0.79 | 1.01 | 0.83 |

What the AI returned, judged by the builder from the answers and the pictures, not yet by a person:

1. **Movie nights:** a berry rug, an arc lamp and a leather chair, or a plum sofa facing the TV with a rug, a lamp and a side table. Right.
2. **Calmer colours:** soft grey-beige walls, a sand rug, an olive tree and a lamp. Right, but the $140 rug lies almost hidden under the bed. The
   other option was dropped: it asked for a product that isn't in the catalog.
3. **Black chairs:** four black chairs. Right. The bolder option also swaps the table and adds a rug and a tree, which nobody asked for.
4. **More light for reading. Failed.** The first option kept the table, chair and bookshelf and added a desk and a floor lamp. `check()` refused it: no
   clear path from the door to the chair or the bookshelf. The second took out the table and chair and put in a larger desk, an armchair, a reading
   lamp and a rug. Refused too: no clear path from the door to the bookshelf. The page showed the planner's rooms and said so.
5. **Cosier kids' room:** a rug, a lamp, a plant and two side tables. Right, but the side tables stand at the foot of the beds. The other option blocked the
   way to a bed and was dropped.

`check()` turned down 4 of the 10 options and nothing it turned down was shown. All 10 were under $1,500. When an option fails, the page asks the AI
again. The test stopped that in runs 2, 4 and 5 to keep to one request each, and its script prints "BROKE" for those three for that reason
alone. In normal use they would have had a second try, taken longer and cost more; whether the study would then have worked isn't known.

Proxy requests this morning: 11. Five in the first set, one between the sets, five in the second.

## Why the AI didn't answer the first set

**Most likely a passing network fault, not your proxy account.** One more request, at 09:45, worked: the same page, key and proxy.
The kitchen, "Swap the chairs for black ones", came back in 30.0 s (HTTP 200) with two options that fit: four black chairs for $260, and the
same chairs with a rug and a sideboard for $680. The first set stands as logged.

- So the proxy isn't out of quota, and the key and address are right.
- The five failures were connection failures. A refusal by the proxy, such as "over quota", would have been logged with its HTTP status, and none was.
- 10.5 s fits Node's 10-second limit for opening a connection, so runs 2 to 5 probably never reached the proxy. Run 1 hung for 71 s and may have.
- The exact cause is lost: the server logged only "not reached". **Fixed:** it now adds a network error code
  from a fixed list, such as ECONNRESET, or "unknown". A refusal is logged as its HTTP status, plus an error type if that is on a short fixed list.
  Nothing else from outside is written, so the key and the address can't get in that way.
- This shell does reach the outside: at about 09:43 three public sites answered curl, one answered Node, and the proxy's host accepted a
  connection. That wasn't checked during the runs, so where the fault was (this Mac, the line or the proxy's side) isn't known.

## What the first set showed, and what was fixed

- The planner doesn't really read a request. "Swap the chairs for black ones" got a rug, a lamp and a plant, under the title "Close to your
  request". **Fixed:** it now says "Simple version" and "It may miss what you asked for".
- The page named Claude although the proxy's model is another one. **Fixed:** it says "the AI".
- On a phone the shopping list opened part-way down. **Fixed:** every tab opens at its top.
- The makeover doesn't show in the showroom: step 7 returns to the room as it was. **Not fixed**, that is brief 07.

## Checked between the sets with the fixes in, with no proxy requests

- The same five runs with the AI off: five of five, 6.4 to 7.2 s each, no page errors.
- One run (Kitchen, "Swap the chairs for black ones") against a stand-in on this Mac that sent a hand-written answer in the AI's format: the page
  showed its two options, four black chairs, $260. The real answer at 09:45 then did the same.

Do it again: `node tools/five-runs.mjs --out /tmp/five-runs` is free. Adding `--ai .env.local` costs up to
five AI requests: the script lets one through a run, though the page may ask up to three times for one makeover.
