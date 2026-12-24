# The test of real shop links

Paste a shop's link: how often does the app read the right size? Twenty links, chosen before the app had read any of them.

Link set `test/links/links.json`, SHA-256 `3b7fe6607a7b33213900c638d309ac8410da0b028a92b863c8c3f5129e106f68`, written 23 December 2026, 17:06:19 PST.
No link has been swapped since. The test refuses to run if the file changes. The time is this computer's clock; nothing outside vouches for it.

## Results
<!-- results -->
**Not yet measured.** There is no Firecrawl key, so the app has not read any of these pages.

### Held-out links

Not yet measured.

### Development links

Not yet measured.
<!-- /results -->

## How the links were chosen
Eight shops, named beforehand: IKEA, Wayfair, West Elm, Article, Amazon, Target, CB2, Crate & Barrel. From each, the first sofa in its own listing at the
default sort. From the first four also the first dining table, the first bed and the second sofa. An ordinary headless Chrome that says what it is opened them.

| Shop | What happened | Links from | Truth |
|---|---|---|---|
| IKEA | opened | its listings | 4 read |
| Article | opened | its listings | 4 read |
| Wayfair | "press and hold" human check, left alone | web search | 4 unknown |
| West Elm | 403, access refused | web search | 4 unknown |
| Amazon | not opened: its robots.txt refuses Claude-User | web search | 1 unknown |
| Target | "press and hold" human check, left alone | web search | 1 unknown |
| CB2 | 403, access refused | web search | 1 unknown |
| Crate & Barrel | 403, access refused | web search | 1 unknown |

For a shop that refused, the link is the first single-product page of that kind in a web search of its site (for a second sofa, the second); category pages were
skipped. This detail was settled after the first searches had come back, before any product page was opened. Those links have not been opened, so one may be dead.
The search words are in `links.json`. A guessed Article address showed its best sellers instead of sofas; its real sofa listing was then found by search.

Development set: 12 links, the first four shops' first sofa, table and bed. Held out: 8 links, their second sofas and the other four shops' sofas.

## The truth, and how far to trust it
`test/links/truth.json` holds name, price, currency, width, depth and height, with the page's words. **An agent read these pages; no person has checked them.**
12 of 20 are "unknown". Nothing was filled in from memory or from a search result. Of the 8 pages that were read:
- 5 give all three sizes. 3 do not, so the best honest answer for them is to ask: both dining tables extend, and IKEA's bed has a headboard height but no overall one.
- Two sofas are one Article design in two covers, and all 8 pages come from two shops. This is a thin test of other shops' pages.
- Prices are of that day and may change before the app is measured. A price that has changed will score "wrong" until the truth is read again.

The pictures of the pages are the shops' own, so they stay out of the repository, in `/tmp/bb-night/truth/` on the computer that made them.
That folder does not last. For one link, `article-sofa-2`, there is a picture of the top of the page and the saved text, but none of the size table.

## The score
| Score | Meaning |
|---|---|
| right | name read, and width, depth and height each within 1 cm of the page |
| asked | it said it could not read a size, and nothing it did say disagrees with the page |
| failed | it said plainly that it could not read the page |
| wrong | a size or price that disagrees with the page, or that the page does not give, or another product's name |
| unchecked | it gave an answer, but the truth is unknown. Added to the plan's four, so that it is never counted as right |

Wrong must be zero before anything is published.

## Running it
    node test/links/score.test.mjs                                   checks the scorer
    node tools/links-test.mjs                                        a stand-in, not a result: proves the tool against a local Convex
    node tools/links-test.mjs --live --url <Convex address>          development links, at most three runs
    node tools/links-test.mjs --live --held-out --url <address>      held-out links, once, after a development run with nothing wrong

- `--live` goes through `products.read` and `products.get`, as the page does, and writes the tables above.
- Every page read is counted in `/tmp/bb-night/spend.json` before it is asked for. The test stops at 60.
- The deployment must not have `FIRECRAWL_BASE_URL` set. If it points at a stand-in, the test cannot tell, and its answers would not be live results.
- The app keeps an answer for a day. For a new development run after a change, start from an empty local deployment; reused answers are marked in the table.
