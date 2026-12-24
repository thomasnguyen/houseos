# What is faked in the proof of concept

- **Catalog:** the 35 products, their names and their prices are made up. The 3D models are our own.
- **Furniture you already own:** a scan only gives a box and a type, so 3D shows the closest shape we have (from the catalog, or one of
  three we made only for this: a single bed, a tall dresser, a wardrobe), stretched by a third at most to the scanned size in each
  direction. Three measures are let off, because a scan can't tell them well, and can be squashed or stretched much further: how
  deep a TV is (both TVs in the sample house are drawn at about a third of the model's depth), how thick a rug is, and how high a
  bed is (a scan may miss the headboard).
  A box nothing resembles stays a simple block.
- **Kitchen, bathroom, laundry, fireplace and stairs:** the scan gives a kind, a size and a place. The look is ours: one model per
  kind, scaled to that box, in colours we chose. It is not your real fridge or bath. The kettle, towels, plants, plates and lit
  displays on them are decoration. They are not for sale and never in the catalog or shopping list. Showers have no model yet.
- **Stairs:** a scan doesn't say which end is up, so we guess: the first step is at the end with more free floor, the banister on
  the side away from the wall. Upstairs, the opening is a railing round painted treads; there is no real hole in the floor.
- **The showroom's light:** drawn, not measured. Lamps, moon and wall colours are chosen to look good, at one fixed hour of the night. It
  doesn't tell you how bright a lamp would be in your room.
- **The film on the TV:** one still frame, drawn in code.
- **Prices in the showroom:** sample prices from the made-up catalog. Every sum is a sum of those.
- **"Things that fit here":** real fit, sample products. `core.js` tries every catalog piece of the same type at that spot, but the
  products and prices are made up. The pictures are renders of our own models (`tools/make-cards.mjs`), not photographs. Your own
  piece is drawn as its nearest lookalike.
- **Arranging lasts for the visit, unless the house is shared:** moves, turns, locks and swaps are kept in memory, in the sample house and in an opened scan alike.
  A reload brings the showroom back as it was and your scan back as it was opened, and the workbench doesn't know about them.
  A shared house is different: every kept change is saved on Convex and is there for whoever opens the link. There are no accounts, so whoever has the link can change it. Its second, view-only link can't; that one has been tested on a local Convex and not on the live site.
- **The showroom is a dressed copy:** the 16 catalog pieces, wall colours and lamps are added for show, and the basement is left out. The
  sample scan is the measurement itself: three floors, 13 rooms, nothing added but the ceiling lights below. Whichever house you are looking at is the
  one the numbers and the lamp are about.
- **Scan with your phone:** no phone is used. It replays the sample scan room by room. It asks for no camera, and carries the tag "Sample" all the way through.
- **The build sequence:** the order and timing are staged. The rooms, sizes and pieces are the file's own.
- **The light in an opened scan:** a scan says nothing about lighting. A lamp or TV it found is lit; every room without a lamp gets a ceiling light we add, at
  the middle of the room. Such a light is tagged "added", not "yours", and is not counted among the pieces: "Moving 50 pieces in" is the 50 the sample scan has, and its 13 ceiling lights come in with them.
- **The film on the landing page:** an illustration of a scan, drawn live from the sample scan. No phone measured the dots: we place them on the surfaces the scan describes and on our own
  furniture models. The scanner has never run on a device, and the phone in the film is our own slab with a picture we draw on it. The page no longer says so beside the film (the owner took that line away on 23 December). It says by the button that the scanner has not been released, and under "What you will need" that it has never run on a phone. The sizes
  on the labels are the file's own. The scroll bar runs this same illustration; nobody's scan is being replayed.
- **The light in the landing film** (`web/landing/light.js`): the phone's metal and glass, what its glass reflects, the beam of moonlight, the dust in it and the flare of a lamp as it strikes are drawn in code to look good, not measured. The glass reflects a window we made up. Two small textures, the haze and the page's grain, are generated (Astra). None is a picture of the product or of a home.
- **The house carried from the landing page into the showroom:** for a moment the showroom shows the landing page's last frame, a picture of the same house from the same place, until its own is drawn.
- **The three clips on the landing page:** the real showroom, driven by a script. The first two were filmed with AI off, and the pointer in them is drawn for the camera. The third plays back a real AI answer with its wait cut short; the point about the clips of the cursors, below, says how.
- **Ask's helper cursors:** they are drawn by the page. Each is one of Ask's own changes, labelled by what it changes, and nobody else is in the room. Their colours tell them apart and mean nothing more: they are not separate AIs. The answer is whole before they set off: they show it being set down, not being thought up. With reduced motion there are none.
- **The hand that goes ahead while Ask waits:** it shows the pieces and sizes that were sent with the request, in an order the page chooses. It is not the AI looking at them, and it says nothing about how far the answer is.
- **The clips of those cursors** (`node tools/hands.mjs film`): the real page, drawn at the speed it runs, with its own checks on what fits. The answer is a real one: the AI gave it to "Give the living room a makeover" on 24 December 2026, and it is kept in `test/ask-live.json`. Staged: a script types the request and presses the keys; the kept answer is played back, not asked for again; the wait is cut from 36.7 s to about 2 (the card still says 36 s), so the hand that goes ahead rests on one piece of the room, not on all of them; the request was first made from the whole house and is replayed from the living room; and everything was played and undone once before filming, so models and pictures were already loaded. In the looping clips the script also presses Undo all. The colours of the cursors only tell them apart: one answer from one AI, set down by up to five helpers.
- **"Follow one sofa" on the landing page:** the name, size and price are the reading of 23 December 2026 kept in `convex/utils/examples.ts`; nothing is read while you scroll. The rooms are pictures drawn beforehand by the showroom
  itself (`make-landing.mjs sofa`), and its own fit check passed or refused each piece in them. The sofa is our nearest model, stretched. The two windows are two pictures of one house, not two people. The green walls were set by the script that
  took the picture: no speech and no AI made them. The earlier computer-voice test turned "Make the walls green." into words; on 24 December one person said it into a real microphone on the live site, and reported that it was heard right and the walls changed. The dark room beside Sentry is the same picture, dimmed: no error happened.
- **The picture a shared link shows** (`web/landing/img/share.jpg`): the house is ours, the dark backdrop behind it is a generated picture (Astra), an empty table at night, toned down until little of it shows. There is no hand, phone or person in it, and it is not on the page itself.
- **A piece from a shop's link:** its name, price, size and shop come from the shop's page as it was read, at most a day earlier (an example link may show an older, saved reading and then says so, see below). The card gives the day. Nothing is filled in. A size the page doesn't
  give clearly is asked for, and the card then says "You gave the size". The 3D shape is not the product: it is our nearest model of the same type, stretched to the real size
  as far as it takes, in the colour named on the page or a plain one. The card says so. No picture from the shop is shown. Whether it fits is worked out from the footprint and the
  height as a plain box, in the browser and again on the server. It does not know if the piece gets through the front door or up the stairs.
  The reading can be wrong: of eight real shop links read once on 23 December 2026, five were right, two asked for the size, and one had a wrong depth and height filled in (`docs/links.md`; an agent's check, not a person's). That fault is fixed since, but the test was not run again.
  Name, price and size are found by plain code, so the same page text gives the same answer. Whether the page sells one piece, and sometimes its kind and colour, is a language model's word and can differ. When a shop sells several sizes, the size is the one its page had selected.
- **A piece you typed the size of, without a link the server could read:** there is no product behind it. It is a plain box of that size, shown as our nearest model stretched
  to it, called "Sofa, size you typed", with no price. It counts as 0 in every sum. In a shared house it is saved like a piece of your own.
- **Three numbers with no labels on a shop's page:** they are shown as the page prints them and the visitor says which is which. We never guess, and the card then says "You gave the size".
- **Example links under “Try a sofa”** (`web/examples.json`): real pages of real shops, read live through Firecrawl like any pasted link, once a day at most for the whole site. Whoever presses one later that day gets the same reading, with its date. Firecrawl may itself answer from its own copy, up to a day old. **When the page can't be read** (the reading fails, was already tried that day, or there is no key) the app shows a reading saved in the code (`convex/utils/examples.ts`): name, price, size and colour as they came back live on 23 December 2026. The card then says "This is a saved reading, made on 23 December. The shop’s page was not read just now." Whether the piece fits is worked out when the chip is pressed, either way. The saved readings stop after 15 January 2027. On 24 December 2026 each of the three was pressed once on the live site: all three were read from the shop's page, in 2 to 4 seconds. The fallback has only been tried locally, against a stand-in. Until it is put online, the live site still answers these three links from the saved readings, with their date. An empty list shows nothing.
- **A price for a set:** when a shop's page says its price is for two or more, the app shows no price, because it isn't the price of one piece. Added on 24 December 2026 after a live test got one wrong, tried on made-up pages and not on a live one since (`docs/fresh-links.md`).
- **A piece from a shop's link that is not priced in dollars** shows its price and counts as 0 in every sum. The card says it is in no sum.
- **People in a shared house:** the names (Maple, Juniper and so on) and colours are made up by the server. Nobody has signed in.
- **Fits by a hair:** an answer trusts the scan and the shop to the centimetre. Measure before buying.
- **Tests and pictures of the shared house:** `tools/convex-stub.mjs` plays Convex, the shops, the AI and the speech service inside the test. `tools/play-share.mjs --real` and
  `tools/play-convex.mjs` use a real Convex on this computer, with a stand-in for Firecrawl, the AI and AssemblyAI. Firecrawl, AssemblyAI and Sentry have each
  answered for real, on 23 December 2026 (`docs/live-runs.md`). Ask is answered by a real model on the live site since 24 December (Cloudflare Workers AI).
- **The sound:** the buttons are recordings of real keyboards and switches, not of ours: Button Sounds by Josh W. Comeau (MIT, `THIRD-PARTY-NOTICES.md`). Furniture, lamps, dots and the rest are made in code to sound right. None is a recording of a room, a piece of furniture or a phone.
- **The demo film** (`docs/demo.mp4`): the real app on a local Convex, with three real shop pages. They had been read live earlier that day, and the film says so on screen. The pointer is drawn for the film, and a script plays both windows: there is no second person. Ask is not shown. The picture `docs/shot.jpg` was made the same way.
