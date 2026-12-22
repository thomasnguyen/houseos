# Five runs, 22 December 2026

**The way through the app worked five times out of five. The AI answered none of them.** Each run sent one request through the owner's
proxy. No connection was made or it dropped, so all five makeovers came from the simple built-in planner, and the page said so.
These are not five clean runs with the real AI. Nobody has seen that yet.

Every run began with a restarted server and an empty browser profile. Times are seconds, in headless Chrome on this Mac.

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

## Why the AI didn't answer

- 10.5 s fits Node's 10-second limit for opening a connection, so runs 2 to 5 probably never reached the proxy. Run 1 hung for 71 s; it
  may have got there. The server only logs "not reached", so this is a reading of the times, not proof.
- A few minutes later the same address accepted a connection (no request was sent). That points to a passing network fault, not a wrong address.
- No calls were added to make up for it: the limit was one a run. The same key and proxy answered overnight (`docs/ai-results.md`).

## What the runs showed, and what was fixed

- The planner doesn't really read a request. "Swap the chairs for black ones" got a rug, a lamp and a plant, under the title "Close to your
  request". **Fixed:** it now says "Simple version" and "It may miss what you asked for".
- The page named Claude although the proxy's model is another one. **Fixed:** it says "the AI".
- On a phone the shopping list opened part-way down. **Fixed:** every tab opens at its top.
- The makeover doesn't show in the showroom: step 7 returns to the room as it was. **Not fixed**, that is brief 07.

## Checked afterwards on the final code, with no proxy requests

- The same five runs with the AI off: five of five, 6.4 to 7.2 s each, no page errors.
- One run (Kitchen, "Swap the chairs for black ones") against a stand-in on this Mac that sent a hand-written answer in the AI's format: the page
  showed its two options, four black chairs, $260. So the page can use an AI answer. It says nothing about how good a real one is.

Do it again: `node tools/five-runs.mjs --out /tmp/five-runs` is free. Adding `--ai .env.local` costs up to
five AI requests: the script lets one through a run, though the page may ask up to three times for one makeover.
