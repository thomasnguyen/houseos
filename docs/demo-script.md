# The demo film: 59 seconds, muted

`docs/demo.mp4`, 1920x1080, 5.3 MB, no sound track. Filmed on 23 December 2026 by `tools/film-demo.mjs`. The words on screen are the only words.

| Seconds | What you see | Words on screen |
| --- | --- | --- |
| 0 to 4 | The sample house at night. The pointer moves to the box at the top | "Will that sofa fit? Find out before you buy it." Above the box, the app's own line: "Paste a sofa link. See if it fits your house." |
| 4 to 18 | IKEA's KIVIK link goes in. The view moves into the living room and the sofa lands. The card: "Fits", 227 × 94.9 cm, 82.9 cm high, $1,299. "Keep it" is pressed | "Paste a link from a real shop." Then: "Firecrawl got its size and price from the page. It fits." |
| 18 to 33 | A Crate & Barrel sectional, 317.5 × 162.6 cm. It stands there in outline, with the lamp it hits marked red. Then "Try another spot", where it fits | "Now a bigger one." "It doesn't fit. The app says why, and shows where." "Is there another spot for it?" "Yes. This one works." |
| 33 to 41 | An IKEA bed whose page gives no overall height. The card asks "How big is it?" with that box empty | "And if the page leaves a size out?" "The app asks you. It doesn't guess." |
| 41 to 53 | Two windows on one link. The left one drags the armchair, and it moves in the right one, under the other person's name | "Share the link. Move a chair in one window…" "…and it moves in the other. Convex keeps them in step." |
| 53 to 59 | A plain dark card | The pitch, then the held-out result: 8 links, 5 right, 2 asked for the size, 1 wrong; an AI agent checked; the fault was fixed and the test not run again. Then: "Filmed 23 December 2026 on one computer. Convex runs locally; the shop pages are real." |

## What is real in it, and what isn't

- **The app, Convex and the shop pages are real.** Convex runs on the same computer, not in the cloud.
- **The three pages were read live through Firecrawl earlier the same day.** The app keeps an answer for a day and gave that one, so there is no waiting to see. The picture says "This page was read live earlier today" each time.
- **We did try to film fresh readings.** The app read KIVIK right once, then asked for its size the next time. The sectional, read afresh once, asked for its size too. Filming until one came out well would have been a lucky take, so the film uses the day's first test instead. The cause was found and repaired after filming (`docs/links.md`). The film shows the app from before that: today the card also says which day the page was read.
- **No waits were cut or sped up.** The tool would say so on screen if it had.
- **Ask is left out.** Hedra is wired, not yet run against the live service. The Ask button can be seen, and nobody presses it.
- **The pointer is drawn for the film.** Both windows are real browsers played by a script, with no person at them.

## Making it again

A rehearsal is free and sends nothing out. Every frame carries a yellow "Rehearsal" label, and it can't be written into `docs/`:

    node tools/film-demo.mjs --out /tmp/film

The real one writes `docs/demo.mp4` and `docs/shot.jpg`:

    node tools/film-demo.mjs --live --app <address> --fits <link> --no <link> --ask <link> --read <new readings, 0 to 3> --words "<small line on the last card>"

- A link the app hasn't read in the last day costs one page read. Say how many with `--read`; they are written down before anything is asked.
- A link that turns out otherwise than promised stops the film.
- If Ask is on, a shot of it is added by itself, for one question, and the film gets about 9 seconds longer.
- Check first that no `*_BASE_URL` variable is set on that deployment. The tool can't see a stand-in behind it.
- **After the app is deployed, film it again** on the live address, and drop the words about one computer.
