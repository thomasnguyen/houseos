# The demo film: 60 seconds, muted

It must make sense with the sound off, on a phone, watched once. The words on screen are the only words. `tools/film-demo.mjs` plays and films this script.

**Not filmed yet.** The film waits for partner keys, a real run and the last fixes.

| Seconds | What you see | Words on screen |
| --- | --- | --- |
| 0 to 5 | The sample house at night, whole and lit. The pointer moves to the box at the top | The app's own line: "Paste a sofa link. See if it fits your house." |
| 5 to 23 | A real shop's link goes into the box. The app reads the page, the view moves into the living room, and the sofa lands at its real size. The card: "Fits", name, price, size | "A sofa from a real shop." Then, once the answer is there: "Its size, read from the page. It fits." |
| 23 to 33 | A second real link, too big. The piece stands there in outline, with a red mark on what is in the way. The card: "Doesn't fit", and the reason | "Now a bigger one." Then: "It doesn't fit. The app says why, and shows where." |
| 33 to 47 | Two windows side by side, on one link. The left one drags the armchair. It moves in the right one, with the other person's name on it | "Two browsers, one link. A move in one shows in the other." |
| 47 to 56 | Ask opens. "Swap the sofa for a smaller one" is typed, and the sofa changes | "Or ask for a change. Whatever the AI suggests has to fit too." |
| 56 to 60 | A plain dark card | "Paste a sofa link. See if it fits your house." Under it, the held-out line from `docs/links.md`, word for word. TODO: not yet measured |

## Rules for the film

- **Real or not at all.** The final film uses the live app, two real shop pages and the real AI. A stand-in is never filmed as if it were live.
- **Reading links is off?** The sizes are typed instead, and the words say so: "Reading links is off here, so type the size."
- **Ask is off?** That shot is left out, and the film is about 9 seconds shorter.
- **Waits are cut, and the picture says how long they were:** "14 seconds of waiting, shortened".
- **The pointer is drawn for the film.** The windows are real browsers with no person at them. `docs/FAKED.md` should say so when the film is published.
- **No voice shot.** Speaking to Ask has not been tried with a real voice. Add it only after it has.
- **A link that turns out otherwise stops the film.** It is not cut to look right.

## Making it

A rehearsal is free and sends nothing out. Every frame carries a yellow "Rehearsal" label, and it can't be written into `docs/`:

    node tools/film-demo.mjs --out /tmp/film

The real one spends a little money: two page reads and one question to Ask. It writes `docs/demo.mp4`, 1920x1080, under 10 MB:

    node tools/film-demo.mjs --live --app <address> --fits <link> --no <link>

TODO before filming: the live address, and two links. Take one that was read right and fits the sample living room, and one that was read right and doesn't.
Before filming, check that no `*_BASE_URL` variable is set on that deployment. The tool can't see a stand-in behind it.

Afterwards, watch it once with the sound off, then look at six frames at full size. TODO: `docs/shot.jpg`, 1600x1000, the moment the sofa has landed and the card says "Fits".
