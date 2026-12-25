# Fresh shop-link test

## Result, 24 December 2026

Run once, live through Firecrawl, on a local Convex with the code of commit `1659fb9`. Eight links chosen beforehand, eight page reads, 67 on the project's ledger in all. The full answers are in `test/links/fresh-results/fresh-1.json`.

**The sizes were right on all 6 pages that could be checked.** The other two links were a page the shop had deleted, which the app said it couldn't read, and one the shop didn't let us check.

**By our stricter rule, where a wrong price makes the whole link wrong: 5 right, 1 wrong, 1 failed, 1 answered but unchecked.** An agent checked the pages before the run. The builder compared the answers with them after it.

| Link | Shop | By our rule | Size | Price |
|---|---|---|---|---|
| `fresh-ikea-sofa` | IKEA | right | right | right, $499 |
| `fresh-article-coffee` | Article | right | right | right, $899 |
| `fresh-wayfair-desk` | Wayfair | right | right | right, $156.99 |
| `fresh-pottery-table` | Pottery Barn | right | right | right, $1,699 |
| `fresh-burrow-chair` | Burrow | right | right | not read; the page says $839 |
| `fresh-westelm-chair` | West Elm | **wrong** | right, of one chair | **wrong**: $1,998 buys a set of two, and the app showed it as one chair's price |
| `fresh-target-bed` | Target | failed | none | none: the page no longer exists, and the app refused it instead of inventing a piece |
| `fresh-cb2-sofa` | CB2 | unchecked | not checked | not checked: the app read it, but the shop blocked our own check |

- **Sizes:** right on all 6 pages we could check independently. **Prices:** of those 6, 4 right, 1 not read, 1 wrong.
- **A person's check, 24 December 2026, after the run.** The builder of the app, not an independent tester, compared the six products we could check with the shops' own pages or dated screenshots of them, with the app's answers in view. They reported that every size and every price the app gave matched the page. That doesn't change the count: Burrow's price was left blank by the app, and West Elm's $1,998 is on the page, but for a set of two. Target and CB2 stay unchecked by a person.
- **The tool's own output says "6 read right".** It compares numbers and can't tell a set from one chair. Before the run we had written down that this answer counts as a fault (below), so it does. Don't quote the tool's line alone.
- This is a small set, separate from the older one, where 5 of 8 were right (`docs/links.md`). The two don't add up to one figure.

- **Fixed after the test, and not read live again.** When a page says its price is for a set or for two or more, the app now leaves the price out (`isForSet` in `convex/utils/main.ts`). It was initially tested on made-up pages (`test/page.test.mjs`); see the later short-excerpt check below. We did not retain the original Firecrawl page text, so we cannot say how the original response would parse. The result above stands.

What follows was written before the run.

## The plan

Selected 24 December 2026 before asking the app or Firecrawl to read these links. `test/links/fresh.json` SHA-256: `bde061dd28d4892043a5cc324f22ba9dcd9737f37467cb165a6f1a1e3cfd8b53`. The original development and held-out lists and their results remain separate.

Eight shop and furniture-type combinations were picked before looking for the links: an IKEA sofa, Article coffee table, Wayfair desk, West Elm armchair, Target bed, CB2 sofa, Pottery Barn dining table, and Burrow armchair. For each, an ordinary web search was used to find a single-product page. Category pages and obvious previous test/example products were skipped; CB2's search was refined to a named product after broader results. The queries and final links are in the frozen file. Search results exposed snippets, but the app has not read these pages in this test. This is a small, manually selected convenience sample, not random or blinded; unknown availability, page variants, and access restrictions can affect it.

On 24 December 2026 an agent independently checked six of the eight products; two remain unknown. Before an authorized live run, at least six pages must have independently checked names, dimensions and prices. Document what was visible in `test/links/fresh-truth.json`. Search snippets and Firecrawl's own output are not independent truth. If a page cannot be opened or checked, leave it unknown; never count an unchecked answer as right. Keep every failure and any result that might have come from a cache.

Before the follow-up page checks, the West Elm judging rule was fixed: the frozen selection is a set of two chairs at $1,998. Compare the dimensions of one chair and the price of the selected set. If the app presents $1,998 as the price of one chair, count that as a fault; inspect the answer's presentation manually because comparing the numeric price alone cannot establish the quantity.

The fresh set has its own hard cap of ten reads, counted in the same Firecrawl ledger as the earlier test before each request. The earlier total cap remains 60 by default. A separately approved total cap of 69 can be used only with the explicit option and interactive confirmation shown by the tool; ten is still the most for this set. The ledger recorded 59 reads when the set was prepared, so the default total cap permits at most one more read. Do not reset or replace the ledger. The live deployment must run the code being tested and must not point `FIRECRAWL_BASE_URL` at a stand-in. The app can reuse a reading from the previous day, and Firecrawl may use its own copy: an answer marked reused is not a new read, and the source alone cannot prove every other reading fresh.

## Commands

    node tools/links-test.mjs --fresh

This uses only a local Convex and a local Firecrawl stand-in. It tests all eight made-up pages and confirms that the eleventh attempt is blocked before the stand-in.

After the owner explicitly approves both the live reads and the total cap of 69, and after the independent page checks and backend verification above, run:

    node tools/links-test.mjs --fresh --live --fresh-total-cap 69 --url <Convex address>

The tool asks for an interactive `spend` confirmation. It reads only this set, records results in `test/links/fresh-results/`, and never changes the old result tables. At most ten reads for this set are allowed across interruptions and retries; each is recorded before the call. An interrupted attempt is retained as unchecked rather than retried automatically. If the ledger is missing, invalid, or locked, it stops. Confirm that no other link test is running before starting; a lock left after a crash must be inspected before removal.

For each checked page, set its entry in `test/links/fresh-truth.json` to `truth: "read"`, supply a `source`, an ISO timestamp `checkedAt`, a nonempty lowercase `nameMust` array, `width`, `depth`, `height` in metres (or `null` when the page gives no single value), and `price` and `currency` (or `null` if not known). For an inaccessible page, retain `truth: "unknown"` and record the reason. Record the evidence and its date, then set `reviewed` to `true`; the live command refuses to run until at least six entries are checked. The test never uses the synthetic stand-in fixtures as live evidence.

## Local excerpt regression, 24 December 2026

An agent separately opened the IKEA MANNARP and Article Isla product pages and transcribed short price, size and packaging excerpts into `test/links/page-excerpts.test.mjs`. The current parser read the checked sizes and prices from both excerpts. These products were already in the earlier test; the excerpts omit most of each page. No Firecrawl call was made, and this does not retest the two-chair price fix, measure end-to-end accuracy, or provide a new hold-out score.

## West Elm selected-set excerpt, 24 December 2026

An agent reopened the [same West Elm SKU](https://www.westelm.com/products/austin-swivel-armchair-h2232/?sku=32695). The rendered page showed the $1,998 price with a selected set of two and an individual option. A short transcription preserving those facts and their order was passed directly to the current parser (`test/links/page-excerpts.test.mjs`); it left the price blank. The excerpt is not the full page or the original Firecrawl response. No Firecrawl call was made; this is not a fresh end-to-end test or a new accuracy score.

## Direct browser-text check, 24 December 2026

`tools/probe-browser-pages.mjs` reopened the same eight URLs with a fresh headless Chrome profile, without Firecrawl or an account. It fed visible page text to the current parser, converting the first heading in place to Markdown and supplying the furniture type from the original test. Six pages returned non-200 responses (including blocks and the known missing Target page). Of the two HTTP 200 pages, the Burrow text yielded 1.016 × 0.991 × 0.800 m and no price; the IKEA text yielded no dimensions and a $499 price. The IKEA measurements were not visible in the closed page section; a further run clicking Measurements still exposed no width text in this browser setup, which blocks images, fonts and other hosts. Earlier passes prefixed the heading ahead of the navigation instead of preserving its position; those passes found no IKEA price and are not the result of the corrected method. This is not a fresh hold-out or a Firecrawl/end-to-end test: browser-visible text differs from Firecrawl's output, the product type was supplied, and product variants and prices may have changed. The browser did not bypass blocked pages. No page text was retained.

## Negative-price regression, 25 December 2026 UTC

A synthetic page with `-$99.00` exposed a separate parser fault: the item price was returned as positive $99. The parser now rejects that signed amount rather than turning it into a price. The fix was deployed on 25 December 2026 UTC; the site health check returned HTTP 200. The deployed card now says “Price not confirmed” when the amount is not trusted; that card was checked locally against a stand-in and its live script fingerprint was verified. Unit and page-level regression checks cover several negative formats, and `node tools/play-share.mjs --files --only 'negative price end to end'` passed through the browser, a real local Convex and a Firecrawl stand-in at desktop and phone viewport sizes. This is not a fresh reading of a real shop, and it does not change either earlier accuracy result.

A follow-up test found `Price:-$99.00` was also incorrectly read as positive $99 by the price parser. The parser now rejects this and other no-space label variants; unit and synthetic-page checks pass. The backend fix was deployed and health returned HTTP 200. The browser-to-local-Convex test above now uses `Price:-$99.00`; it passed at both viewport sizes with a Firecrawl stand-in. No real shop was reread.

## Conflicting currency regression, 25 December 2026 UTC

The price parser previously returned USD 899 for the synthetic text `USD £899`, and accepted other conflicting symbols or multiple currency codes. It now leaves those prices unconfirmed. Matching codes and symbols remain accepted. Parser, page and browser-to-local-Convex checks passed, including `node tools/play-share.mjs --files --only 'conflicting currency end to end'` at desktop and phone viewport sizes using a Firecrawl stand-in. The backend fix was deployed; these synthetic checks do not measure real-shop accuracy.

## Unsupported currency regression, 25 December 2026 UTC

The synthetic price `COP $899` was interpreted as USD 899, and `CNY ¥899` on a Japanese domain as JPY 899, because those currency codes were not supported. The parser now leaves recognised unsupported currency codes unconfirmed; this can also withhold a price when an ordinary word beside the amount matches a currency code. Parser, page and local browser-to-Convex tests passed with a Firecrawl stand-in, including `node tools/play-share.mjs --files --only 'unsupported currency end to end'`. A test checks all 146 unsupported codes in this machine’s independent ICU currency inventory. The backend fix was deployed; no real shop was reread, and this is not a real-shop accuracy score.

## Expanded IKEA measurement excerpt, 25 December 2026 UTC

The previously used MANNARP page was checked again through a public web reader. Its measurement list includes armrest, seat, under-furniture and backrest values alongside the overall dimensions. The short regression excerpt in `test/links/page-excerpts.test.mjs` now includes those measurements and the packaging dimensions; the parser selected the checked overall size and $499 price. A separate fresh Chrome visit with page resources allowed returned HTTP 200 and the same price, but its measurements panel still exposed no width text after a click. This is a targeted excerpt from a previously used product, not Firecrawl output, a new holdout or an end-to-end accuracy score.

## Incomplete prices in totals, 25 December 2026 UTC

A linked piece without a confirmed US-dollar price was counted as zero in room and house sums, and an AI swap involving it could show an apparently complete price change. The deployed interface now marks such totals incomplete and explains that unconfirmed or non-US-dollar prices are excluded. The AI change summary withholds an incomplete price change instead of showing a misleading amount. In local browser-to-Convex checks, an unpriced sofa, a euro-priced sofa and an AI swap used shop and model stand-ins; Chromium and WebKit covered desktop and phone viewport sizes for the unpriced case. The full core suite, WebKit checks and 28 existing automated accessibility states passed. Mobile screenshots were inspected; this is not a physical-device test. The production scripts match the tested release and health returned HTTP 200. At this point, items entered by hand without a shop record were still treated as owned, not included in the shopping total; the follow-up below changed that. No real shop or model was called for these checks.

## Manually entered sizes in totals, 25 December 2026 UTC

After an unreadable link or a manual size entry, the piece had no shop record and appeared among owned items, hiding its unknown cost from the new-pieces total. The deployed frontend now lists that piece as new, labels its price unconfirmed and marks the US-dollar total incomplete. Typed pieces still have no shop record or price. Local browser-to-Convex tests with a Firecrawl stand-in checked sharing, reload, two distinct typed pieces and an AI swap with a model stand-in; Chromium and WebKit covered desktop and phone viewports for the sharing flow. Two targeted Chromium axe checks reported no automatic WCAG 2.0/2.1 A/AA violations; manual contrast and screen-reader review remain. Offline entry and AI undo flows also passed against stand-ins. Production script fingerprints matched the tested release and health returned HTTP 200. No physical device or real shop or model was used.

## Ambiguous sale prices, 25 December 2026 UTC

A synthetic page showing both `Sale $899` and an unlabeled `$1,099` exposed another fault: the earlier parser chose $899 even though the second amount could be another option. It now leaves the price unconfirmed when distinct amounts remain, while still accepting a single sale price when the other is explicitly marked as the former price. Parser and page tests cover both cases; a browser-to-local-Convex check with a synthetic Firecrawl stand-in confirmed that the card says “Price not confirmed” at desktop and phone viewport sizes. Replaying 13 previously captured responses produced the same recorded outcomes as before. This is not a real-shop retest, does not prove which option an actual page selected, and does not change either earlier accuracy result.

## Per-chair price with a mandatory pair, 25 December 2026 UTC

An agent inspected a [new Article chair page](https://www.article.com/product/23450/morton-dining-chair-black) through a public web reader. It listed $199 per chair and said chairs are sold in pairs. On a short transcription, the earlier parser returned $199 as though one chair could be purchased at that cost. The parser now withholds the price for this wording and reports that a set or multiple pieces may be involved. It still gives the checked dimensions. The standalone excerpt is in `test/links/page-excerpts.test.mjs`, and synthetic tests include single-item and unrelated-set cases. A direct automated browser visit returned HTTP 202, so we did not obtain that page's full browser text. This is not Firecrawl output or an end-to-end retail accuracy result; the prior scores remain unchanged. The rule is conservative and may leave out a usable unit price.

The warning and incomplete total were checked in desktop and phone-sized Chromium and WebKit against a local Convex and a Firecrawl stand-in. A second viewer recovered the saved warning. Replaying 13 previously captured responses gave the same parser outcomes as the previous release. No physical phone, live shop read through the app, or Firecrawl request was used. Previously saved product readings are not retroactively re-parsed; the new rule runs on future readings.
