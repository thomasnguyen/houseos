# The test of real shop links

Paste a shop's link: how often does the app read the right size? Twenty links, chosen before the app had read any of them. Read live through Firecrawl on 23 December 2026.

Link set `test/links/links.json`, SHA-256 `3b7fe6607a7b33213900c638d309ac8410da0b028a92b863c8c3f5129e106f68`, written 23 December 2026, 17:06:19 PST.
No link has been swapped since. The test refuses to run if the file changes. The time is this computer's clock; nothing outside vouches for it.

A second set of eight links, other shops and other kinds of furniture, was read on 24 December 2026. Sizes were right on all 6 pages that could be checked; the other two were a deleted page and one we couldn't check. By our rule, which also counts the price: 5 right, 1 wrong, 1 failed, 1 unchecked. An agent checked the pages before the run, and the builder compared six of the answers with them after it. It has its own page, `docs/fresh-links.md`, and is not mixed into the figures below.

## Results
**Held-out links, checked by hand: of 8, 5 read right, 2 asked for the size, 0 failed, 1 wrong.** An agent made this check on 23 December 2026, not a person: it compared the app's answers with each page's text. How, and what was wrong, is below the tables.
The script's own lines in this section count less than that. Its "0 wrong" leaves out four answers and one wrong size it had no truth for, so don't quote it alone.

<!-- results -->
### Held-out links

What the script alone could see (it can’t check a page whose truth is unknown): Of 8 links chosen beforehand, 1 read right, 3 asked for the size, 0 failed, 0 wrong, 4 answered but could not be checked. Run 1, 2026-12-23.

| Link | Shop | Score | App: W × D × H, cm | Page: W × D × H, cm | App: price | Page: price | Note |
|---|---|---|---|---|---|---|---|
| [ikea-sofa-2](https://www.ikea.com/us/en/p/uppland-sofa-kilanda-light-beige-s39442484/) | IKEA | right | 224.2 × 92.1 × 92.1 | 224.2 × 92.1 × 92.1 | 899 USD | 899 USD |  |
| [wayfair-sofa-2](https://www.wayfair.com/furniture/pdp/lark-manor-91-lawson-3-seater-sofa-with-deep-seats-w112867821.html) | Wayfair | unchecked | 231.1 × 88.9 × 83.1 | unknown | 519.99 USD | unknown | the shop’s page could not be opened to check this |
| [westelm-sofa-2](https://www.westelm.com/products/haven-sofa-84-h3421/) | West Elm | asked | ? × 99.1 × 83.8 | unknown |  | unknown | We couldn’t tell from the page how wide it is. |
| [article-sofa-2](https://www.article.com/product/30333/timber-90-leather-sofa-charme-tan) | Article | asked | ? × ? × ? | 228.6 × 91.4 × 82.6 | 1799 USD | 1799 USD | We couldn’t tell from the page how wide it is, how deep it is or how high it is. |
| [amazon-sofa](https://us.amazon.com/Upholstered-Sofa-Deep-Seat-Apartment/dp/B0H4XBB6TM/ref=_sad) | Amazon | asked | ? × 220 × 55.9 | unknown | 639.99 USD | unknown | We couldn’t tell from the page how wide it is. |
| [target-sofa](https://www.target.com/p/3-seater-couch-88-comfy-sofa-with-deep-seat-modern-sofa-couch-for-living-room-office-bedroom-apartment-rust/-/A-1012067377) | Target | unchecked | 222.5 × 87.4 × 87.4 | unknown |  | unknown | the shop’s page could not be opened to check this |
| [cb2-sofa](https://cb2.com/club-77-sleeper-sofa/f15676) | CB2 | unchecked | 198.1 × 90.2 × 76.2 | unknown | 2099 USD | unknown | the shop’s page could not be opened to check this |
| [crate-sofa](https://www.crateandbarrel.com/lounge-2-piece-sectional-sofa-with-chaise-lounge/s321221) | Crate & Barrel | unchecked | 317.5 × 162.6 × 63.5 | unknown | 3698 USD | unknown | the shop’s page could not be opened to check this |

### Development links

What the script alone could see (it can’t check a page whose truth is unknown): Of 12 links chosen beforehand, 3 read right, 5 asked for the size, 0 failed, 0 wrong, 4 answered but could not be checked. Run 2, 2026-12-23.

| Link | Shop | Score | App: W × D × H, cm | Page: W × D × H, cm | App: price | Page: price | Note |
|---|---|---|---|---|---|---|---|
| [ikea-sofa-1](https://www.ikea.com/us/en/p/kivik-sofa-grann-bomstad-black-80519531/) | IKEA | right | 227 × 94.9 × 82.9 | 227 × 94.9 × 82.9 | 1299 USD | 1299 USD |  |
| [ikea-table](https://www.ikea.com/us/en/p/alhult-extendable-table-black-brown-20600789/) | IKEA | asked | 80 × ? × 74.9 | 80 × ? × 74.9 | 199.99 USD | 199.99 USD | We couldn’t tell from the page how deep it is. |
| [ikea-bed](https://www.ikea.com/us/en/p/tarva-bed-frame-pine-luroey-s29007794/) | IKEA | asked | 160 × 208.9 × ? | 160 × 208.9 × ? | 199 USD | 199 USD | We couldn’t tell from the page how high it is. |
| [wayfair-sofa-1](https://www.wayfair.com/furniture/pdp/latitude-run-minimore-modern-style-91w-wallas-3seater-sofa-w011285997.html) | Wayfair | unchecked | 231.1 × 94 × 74.9 | unknown | 820 USD | unknown | the shop’s page could not be opened to check this |
| [wayfair-table](https://www.wayfair.com/furniture/pdp/17-stories-dining-table-w011002009.html) | Wayfair | unchecked | 199.9 × 100.1 × 77 | unknown |  | unknown | the shop’s page could not be opened to check this |
| [wayfair-bed](https://www.wayfair.com/furniture/pdp/the-twillery-co-platform-bed-w001595285.html) | Wayfair | unchecked | 161.3 × 213.4 × 100.3 | unknown | 219.99 USD | unknown | the shop’s page could not be opened to check this |
| [westelm-sofa-1](https://www.westelm.com/products/shelter-sofa-h1695/) | West Elm | asked | ? × 97.8 × 78.7 | unknown |  | unknown | We couldn’t tell from the page how wide it is. |
| [westelm-table](https://www.westelm.com/products/mid-century-modern-extendable-dining-table-h10973/?pkey=cshop-by-room&sb=WE) | West Elm | asked | ? × ? × ? | unknown |  | unknown | We couldn’t tell from the page how wide it is, how deep it is or how high it is. |
| [westelm-bed](https://www.westelm.com/products/mid-century-bedframe-acorn-h001/) | West Elm | unchecked | 106.7 × 200 × 118.7 | unknown | 799 USD | unknown | the shop’s page could not be opened to check this |
| [article-sofa-1](https://www.article.com/product/22557/timber-90-sofa-olio-green) | Article | right | 228.6 × 91.4 × 82.6 | 228.6 × 91.4 × 82.6 | 1299 USD | 1299 USD |  |
| [article-table](https://www.article.com/product/30109/plumas-37-5-57-25-extendable-dining-table-white-oak) | Article | asked | ? × 95.3 × 76.2 | ? × 95.3 × 76.2 | 799 USD | 799 USD | We couldn’t tell from the page how wide it is. |
| [article-bed](https://www.article.com/product/31306/lenia-king-panel-bed-walnut) | Article | right | 201.3 × 210.2 × 114.3 | 201.3 × 210.2 × 114.3 | 1299 USD | 1299 USD |  |
<!-- /results -->

## What the tables above can't show: a check by hand
Written the same evening. For links with an unknown truth the test only says "unchecked". So the text Firecrawl returned for six of the held-out pages and seven of the
development pages was read by an agent and compared with the app's answers. `truth.json` was not changed. This check has a limit: a copy of a page Firecrawl misread would pass it.
It was a second reading of each page, up to a day old at the most, and at that time a model picked the lines, differently from one reading to the next (see "The same page, read again").

**Held out, with this check: 5 right, 2 asked, 0 failed, 1 wrong.** The tool's own line says "0 wrong" because Amazon's truth was unknown. Don't quote it without this one.
- **Wrong: `amazon-sofa`.** The app asked for the width, but had already filled in a depth of 220 cm and a height of 55.9 cm. The page contradicts itself: a bullet says "86.6 in D x 35.4 in W x 22 in H",
  its product table says 35.4"D x 86.6"W x 23.2"H. The app took the bullet's word, because it says "Overall". By the table the sofa is 90 cm deep and 59 cm high.
- Right by the page's words: `wayfair-sofa-2` ($519.99), `cb2-sofa` ($2,099), `crate-sofa` ($3,698), and the size of `target-sofa`. Target's price ($299.99, was $399.99) was not read, and the app says so.
- Asked: `westelm-sofa-2` comes in lengths from 60" to 108". `article-sofa-2` gives its size plainly; the app missed it. A second reading of the same page got it right.
- **Everything above measured the code as it was when the held-out links were read.**
- 23 December 2026, later: the fault behind the Amazon answer was fixed for every shop afterwards. When a page gives two sizes that disagree, neither is filled in and the person is told. The held-out set was not run again, so no better figure is claimed.

**Development, run 1 had two wrong answers the test could not see.** Its line said 0 wrong. The result files keep both runs.
- `wayfair-bed` came back as "Bamboo wooden King bed frame", $146.99, and `wayfair-table` as "Harris Wood Grain and Metal Rectangular Dining Table", $519.99. Both are **sponsored adverts** above the real product.
  The real ones are "Platform Bed", $219.99, and "Rectangular with Stainless Steel Base Dining Table", $216.99. The sizes were not from the adverts.
- Fixed for every shop, before run 2: the name must agree with the page's title or main heading, the price must stand just under that heading and not be struck through, and sizes above it don't count (`convex/utils/main.ts`).
- Also fixed then: lists with a mark before each line (West Elm) were not read; "Overall" now beats sizes to choose from; a name with a range of lengths, such as "Shelter Sofa (59.25"–92")", asks which length.
- Run 2 checked the same way: nothing wrong. `wayfair-table`'s price was left out. `westelm-bed` is the Twin at $799, the size that page had selected; its name doesn't say Twin. `westelm-table` was not looked into.
- A third run was allowed and not used.

Page reads up to here: 1 probe, 12 + 12 development, 8 held out, 13 looking at what Firecrawl returned (7 of them between the runs). 46 of 60. The next section adds 11.
Before run 2 the app's answers of run 1 were marked as two days old, so the pages were asked for again. Firecrawl may still have answered from its own copy, up to a day old.

## The same page, read again
**Before the repair, the same page could give a different answer each time.** On the evening of 23 December 2026 two pages that had been read right were read afresh for the film, three readings:

| Link | Fresh reading | Answer |
|---|---|---|
| `ikea-sofa-1` | first | right |
| `ikea-sofa-1` | second | asked for the size |
| `crate-sofa` | only one | asked for the size |

**Why:** a language model chose which lines of the page to hand us, and it chose or worded them differently each time. Our code dropped a line that wasn't on the page in those words, or couldn't take a joined one apart, and then asked.
The check for two sizes that disagree was not the cause: neither answer gave that reason. The two failed replies were not kept, so this comes from the stored messages and from running the old code on saved text of the
same pages with the lines given in different ways. IKEA's page also came back in slightly different lengths, but its size lines were the same.

**The repair, for every shop:** plain code now finds the name, price and size in the page's text (`convex/utils/find.ts`, `convex/utils/main.ts`). The model's lines are not used for them at all. The same text always gives the same
size. Two sizes that disagree still count as none, and the app asks. The model still says whether the page sells one piece of furniture, and helps with its kind and colour; that part can still vary.

**After the repair, eight fresh readings, eight right** in size and price:

| Link | Straight from Firecrawl, its own copy refused | Through the whole app |
|---|---|---|
| `ikea-sofa-1` | 2 of 2 right | 1 of 1 right |
| `crate-sofa` | 2 of 2 right | 1 of 1 right |
| `article-sofa-1` | 2 of 2 right | not tried |

- **This is not a new score.** The links were picked because they had failed or are the app's examples, and all eight readings were made within minutes.
- **The held-out result above stands as it was, and measured the old code.** Saved text of six held-out pages was used to check the repair, so those links can't serve as unseen ones again.
- The three example links in the app are read live once a day in the code as it is now, with a marked saved reading of 23 December 2026 to fall back on. Each was pressed once on the live site on 24 December 2026 and read from the shop's page (`docs/live-runs.md`).

## Replay of saved Firecrawl responses, 25 December 2026 UTC

Thirteen full Firecrawl responses saved during the earlier follow-up checks were replayed through the current `readAnswer` parser with `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON tools/replay-shop-pages.mjs --dir /tmp/bb-night`. They are old, deliberately selected captures, including six previously examined held-out pages; they are not a new holdout, fresh Firecrawl reads, or an end-to-end app test. The command reads them only in memory, retains no page text, makes no network calls, and passes only the parser's needed title and currency metadata. The private captures can contain sensitive metadata and are not included in the public repository.

Using the previously recorded independent agent checks in `test/links/truth.json`, three results matched checked facts. Eight answers could not be checked by that truth file; two returned incomplete dimensions and are also not independently verified. In the saved Amazon follow-up response, the parser now flags all three conflicting dimensions and leaves them blank; this is evidence about that saved response, not a new reading of the shop. The saved Wayfair bed and table responses now match the target names and prices in the earlier development notes rather than the sponsored advertisements. Those two notes were based on Firecrawl's page text, so they are not an independent verification. The original held-out score and the later fresh-test result above remain unchanged.

## Later retailer-page cross-check, 25 December 2026 UTC

After viewing the replay results, an agent opened four previously unchecked Wayfair product pages through a public web reader, without Firecrawl. The selected pages' current overall dimensions agree with the saved-response parser output to within 1 cm. This was a retrospective, non-blind comparison, not a new holdout, a fresh Firecrawl read, or an end-to-end app test. No person checked it. The reader's selected product variant and price may differ from the earlier capture, and prices change.

| Saved response | Retailer page checked later | Dimensions: saved parser / later page, W × D × H (m) | Price: saved / later |
|---|---|---|---|
| `wayfair-bed` | [Platform bed](https://www.wayfair.com/furniture/pdp/the-twillery-co-platform-bed-w001595285.html) | 1.613 × 2.134 × 1.003 / 1.613 × 2.134 × 1.003 | $219.99 / $219.99 |
| `wayfair-sofa-1` | [Minimore sofa](https://www.wayfair.com/furniture/pdp/latitude-run-minimore-modern-style-91w-wallas-3seater-sofa-w011285997.html) | 2.311 × 0.940 × 0.749 / 2.311 × 0.940 × 0.749 | $820 / $820 |
| `wayfair-table` | [Dining table](https://www.wayfair.com/furniture/pdp/17-stories-dining-table-w011002009.html) | 1.999 × 1.001 × 0.770 / 1.999 × 1.001 × 0.770 | $216.99 / $219.99 |
| `wayfair-sofa-2` | [Lawson sofa](https://www.wayfair.com/furniture/pdp/lark-manor-91-lawson-3-seater-sofa-with-deep-seats-w112867821.html) | 2.311 × 0.889 × 0.831 / 2.311 × 0.889 × 0.831 | $519.99 / $529.99 |

The two price differences are recorded as differences, not proof that the earlier results were wrong: timing, selected variant and the reader's cached page may differ. This check does not change the original test's scores or the unknown entries in its time-specific truth file.

## Two more old captures through the local app, 25 December 2026 UTC

After the parser replay was already visible, an agent viewed the [CB2 Club sleeper](https://www.cb2.com/club-78-grey-fabric-2-seat-sleeper-sofa/f15676) and [Crate & Barrel Lounge sectional](https://www.crateandbarrel.com/lounge-2-piece-sectional-sofa-with-chaise-lounge/s321221) in a public web reader. The displayed selected variants agree with the old parser outputs: CB2 78 × 35.5 × 30 inches and $2,099; Crate & Barrel 125 × 64 × 25 inches and $3,698. Prices and selected configurations can change, and the web reader can return cached versions. No person checked either page.

With those old, selected Firecrawl responses supplied in memory by a local stand-in, `node tools/play-share.mjs --real --only 'saved responses end to end' --saved-responses /tmp/bb-night` passed at a phone viewport: the browser submitted each original URL to a local Convex, the parser returned the recorded dimensions and prices, and the card showed them. This was not a new Firecrawl call, an independent or blind test, a physical phone test, or a new holdout score. Private captures are not committed; the stand-in passes only the required fields, and its temporary local deployment is removed after the test. The original results remain unchanged.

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
- The three example links are read once a day at most, and fall back on a saved reading. Two are development links and one is held out, so a new run may not measure those three.
- The app keeps an answer for a day. For a new development run after a change, start from an empty local deployment; reused answers are marked in the table.
