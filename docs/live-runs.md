# Starting the app, and what has run against the real partners

## Start
Two terminals, both in this folder.

```sh
npm run convex   # 1. a local Convex at http://127.0.0.1:3210, no account. Writes its address into .env.local
npm start        # 2. the app at http://localhost:8787. Reads that address from .env.local
```

A key goes into Convex and nowhere else. With `npm run convex` running, this asks for the value, so it stays out of your shell history:

```sh
npx convex env set FIRECRAWL_API_KEY     # or HEDRA_API_KEY, ASSEMBLYAI_API_KEY, SENTRY_DSN
```

## The partners
As of 23 December 2026. The tests use stand-ins on this computer, and a stand-in's answer is never a result.

| Partner | State | The one command that proves it | What it costs |
|---|---|---|---|
| Convex | runs, on this computer only. Not yet in the cloud | `npm run test:convex` | nothing |
| Firecrawl | wired, not yet run against the live service: no key | `node tools/probe-partners.mjs firecrawl` | 1 page read |
| Hedra | wired, not yet run against the live service: no key | `node tools/probe-partners.mjs hedra` | 1 question, 1 to 3 model calls |
| AssemblyAI | wired, not yet run against the live service: no key | `node tools/probe-partners.mjs assemblyai` | 1 session of a few seconds |
| Sentry | wired, not yet run against the live service: no address | `node tools/probe-partners.mjs sentry` (needs `npm start` too) | 1 event |

**The four probes spend money.** Each says what it will do and waits for you to type `spend`. Without a key it stops before asking anybody. The cap is 5 probes per
partner a day, written down before the call. They go through the app's own functions, so the app's limits count them too. `--convex <address>` picks another deployment.

After a probe, replace that partner's state with the date and what happened, also when it failed.

- **Firecrawl:** compare the printed size and price with the page itself. The full test of twenty shop links is separate: `docs/links.md`. The probe's sofa is in neither of its sets.
- **AssemblyAI:** a Mac speaks "make the walls green" and the words that came back are printed. The microphone itself still needs trying by hand, in the page.
- **Sentry:** the error is thrown in a real page of a new house, and the probe fails if the report holds that house's link.

## Limits on what costs money
Each house has its own limit, and the whole site has one, because anyone can make a new house (`convex/utils/limits.ts`).

| | One house (all at once, then refilled over an hour) | Whole site, a day | At most a day |
|---|---|---|---|
| Firecrawl | 12 links | 200 links | 200 page reads |
| Hedra | 20 questions | 400 questions | 1,200 model calls, 3 per question |
| AssemblyAI | 20 sessions | 200 sessions | 200 minutes, 1 per session |

`npm run test:convex` uses all six up and checks that the refused calls send no request to a partner.
