# Starting the app, and what has run against the real partners

## Start
Two terminals, both in this folder.

```sh
npm run convex   # 1. a local Convex at http://127.0.0.1:3210, no account. Writes its address into .env.local
npm start        # 2. the app at http://localhost:8787. Reads that address from .env.local
```

A key goes into Convex and nowhere else. With `npm run convex` running, this asks for the value, so it stays out of your shell history:

```sh
npx convex env set FIRECRAWL_API_KEY     # or AI_PROXY_TOKEN, ASSEMBLYAI_API_KEY, SENTRY_DSN
```

## The partners
As of 24 December 2026. The tests use stand-ins on this computer, and a stand-in's answer is never a result.

| Partner | State | The one command that proves it | What it costs |
|---|---|---|---|
| Convex | **live, 24 December 2026,** at https://determined-okapi-225.convex.site. A script in Chrome used the three examples, one fresh IKEA link (right: 224.2 × 92.1 × 92.1 cm, $899) and two windows in one house | `npm run test:convex` | nothing |
| Firecrawl | **live, 23 December 2026.** The probe's IKEA sofa came back as on its page: 207 × 85.1 × 94 cm, $799. Twenty shop links after that, one of them with a wrong size: `docs/links.md` | `node tools/probe-partners.mjs firecrawl` | 1 page read: 5 credits |
| The AI behind Ask (Cloudflare Workers AI) | **live, 24 December 2026.** 11 requests on the live site, all answered: see below. | `node tools/probe-partners.mjs ask` (added later, not yet run live) | 1 question, 1 to 3 model calls, more if the backup steps in |
| AssemblyAI | **live, 23 December 2026.** A Mac's voice said "make the walls green", and "Make the walls green." came back; the same again through the live site's backend on 24 December. On 24 December, one person said "Make the walls green" into a real microphone on the live site and reported that it was heard right and the walls changed | `node tools/probe-partners.mjs assemblyai` | 1 session of a few seconds |
| Sentry | **live, 23 December 2026, with one fault, since fixed in the code.** It accepted one report, without the house's link in it. But that report asked Sentry to note the visitor's internet address. The repair is on the live site, but no report has been sent since to confirm it: see below | `node tools/probe-partners.mjs sentry` (needs `npm start` too) | 1 event |

**The four probes spend money.** Each says what it will do and waits for you to type `spend`. Without a key it stops before asking anybody. The cap is 5 probes per
partner a day, written down before the call. They go through the app's own functions, so the app's limits count them too. `--convex <address>` picks another deployment.

After the next probe, replace that partner's state with the date and what happened, also when it failed.

**Sentry, 24 December 2026:** `node tools/check-live-sentry.mjs` opened the live page and intercepted a deliberately thrown error before it could reach Sentry. The request had no IP address field and did not ask Sentry to infer one. This checks what the live page sends; it does not confirm receipt or what Sentry stores. It blocks the report and makes no paid partner call.

- **Firecrawl:** compare the printed size and price with the page itself. The full test of twenty shop links is separate: `docs/links.md`. The probe's sofa is in neither of its sets.
- **AssemblyAI:** a Mac speaks "make the walls green" and the words that came back are printed. One person has since said it into a real microphone on the live site, and reported that it was heard right and the walls changed.
- **Sentry:** the error is thrown in a real page of a new house, and the probe fails if the report holds that house's link, or asks Sentry to note the visitor's internet address.
  It failed on that on 23 December 2026: this version of Sentry's library ignores `sendDefaultPii: false`. `web/errors.js` now says `dataCollection: { userInfo: false }`, which turned the request off when tried
  without sending anything. No report has been sent live since, so run this probe once more. We have not looked inside the Sentry project itself.

Spent on 23 December 2026: 57 page reads (46 for the probe and the link test, 3 for the film, 8 to check the repair described in `docs/links.md`), 1 speech session of a few seconds (30 seconds written down for it), 1 Sentry event.

**The three example links, live, 24 December 2026.** A script in Chrome pressed each once at https://determined-okapi-225.convex.site: 3 page reads.

| Example | Time | What the card said |
|---|---|---|
| IKEA Kivik | 3.6 s | Fits. 227 × 94.9 cm, 82.9 cm high, $1,299 |
| Article Timber | 2.4 s | Fits. 228.6 × 91.4 cm, 82.6 cm high, $1,299 |
| Crate sectional | 3.8 s | Doesn't fit there: a floor lamp is in the way. 317.5 × 162.6 cm, 63.5 cm high, $3,698 |

Each card said "Read from the shop's page on 24 December". We did not compare these three with the shops' pages again that day.

## Limits on what costs money
Each house has its own limit, and the whole site has two, one for the hour and one for the day, because anyone can make a new house (`convex/utils/limits.ts`).

| | One house, an hour | Whole site, an hour | Whole site, a day | The worst day |
|---|---|---|---|---|
| Firecrawl | 12 links | 40 links | 200 links | 200 page reads, 1,000 credits |
| The AI behind Ask | 20 questions | 80 questions | 400 questions | 1,200 model calls, 3 per question, and a few more when the backup steps in |
| AssemblyAI | 20 sessions | 40 sessions | 200 sessions | 200 minutes, 1 per session |

- The hour's limits can be used all at once and then fill up again over an hour, so 60 minutes can hold up to twice the number. A day here is a fixed 24 hours that starts at an hour of its own;
  any 24 hours that lie across two of them can hold up to twice the day's number.
- New houses: 20 at once, then 2 a minute, for the whole site.
- **A determined abuser can still use up an hour's allowance**, with four new houses, and the day's in about five hours. Links, Ask or speaking are then off for everyone until it fills up. Nobody signs in, so we can't tell
  one person from another. The money is capped; being open to all isn't guaranteed.
- A page read in the last 24 hours is given again without a new read. That costs nothing and still works when a limit is reached. The three example links are read
  once a day at most for the whole site, outside the visitors' limits, so they cost three reads a day at the most. Without a key, or when that reading fails, they show
  a saved one, marked as saved (`convex/utils/examples.ts`). On 24 December 2026 each of the three was pressed once on the live site: all three were read from the shop's page, in 2 to 4 seconds. The fallback has only been tried locally, against a stand-in.
- **What a page read costs: 5 Firecrawl credits**, 1 for the page and 4 because a model also answers questions about it (is this one piece of furniture, what kind, what colour) (https://docs.firecrawl.dev/billing, read on 23 December 2026). Firecrawl's own count on our reads also said 5,
  also when it answered from its own copy. A page the shop blocks costs nothing. So 57 reads came to at most 285 credits.

`npm run test:convex` uses the house's and the hour's limits up and checks that the refused calls send no request to a partner. It does not run into the day's limits.

## Putting a new version online
The live project is `houseos` on Convex. `.env.local` here points at the local one, so publish from a separate copy that is linked to the cloud project:

    npx convex deploy
    node tools/make-public.mjs <new folder> https://determined-okapi-225.convex.site --convex https://determined-okapi-225.convex.cloud
    npx @convex-dev/static-hosting upload --dist <new folder> --prod --no-spa

## Ask on the live site

24 December 2026, the sample house, https://determined-okapi-225.convex.site. Ten requests went straight to the backend and one was typed into the page. An agent read the answers, not a person.

| Room | Request | Seconds | What came back |
| --- | --- | ---: | --- |
| Living room | Swap the sofa for a smaller one | 5 | A slim two-seater, $540 |
| Living room | The same, typed into the page | 12, with the change shown | The same sofa |
| Living room | Make the walls green | 6 | Olive green walls |
| Living room | Make it cosier for movie nights, under $500 | 24 | A side table and a lamp for $195, and the coffee table taken out |
| Living room | Add a plant by the window | 8 | **Weak:** nothing changed. It said the catalog has no other plant |
| Living room | Remove the coffee table | 4 | Removed |
| Main bedroom | Calmer colours in here | 21 | Paler walls and floor, and two lighter pieces, $620 |
| Main bedroom | Add a second nightstand | 38 | **Weak:** a side table, which it wrongly called matching |
| Study | Give me a bigger desk | 58 | A wide desk, $390 |
| Living room | Add a swimming pool | 5 | Refused, with the reason |
| Kitchen | What is the capital of France? | 4 | Refused: it only helps with the room |
