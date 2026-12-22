# Design: Lights on

Binding on every later screen and variant. Chosen on 2026-12-22 by two critics from three built directions
(`.design/decisions.md`, sheet `docs/design/pictures/taste-sheet.png`, which shows the three as they were before the
round 1 fixes). Round 1 (three more critics) kept the direction and fixed the list in `.design/decisions.md`; this
document describes the page after those fixes. The owner's own reference for this look is
`.design/reference/owner-likes-night-room.png`; the picture to beat stays `.design/reference/beat-this.png`.

The working page is `.design/variants/direction/A/index.html` (theme in `A/theme.js`, scene code in `A/house-kit.js`).
Every number below is taken from those files. Where this document and that code disagree, this document wins; where
this document is silent, copy the code. The furniture there is stand-in geometry: port the look, not the stand-ins.

## 1. The idea

**The house at night, lit only by its own lamps and screens.** A dark blue surround, a small scale model on a pale
plinth, and every bit of light has a colour and a source you can point at: a paper lamp, a pendant over the table, the
pink glow behind the TV, a blue desk lamp in the kids' room, a cold mirror light in the bathroom, a little moon.

**Signature move: focus is light.** Nothing in the product is selected with an outline, a pin or a highlight colour.
Going into a room keeps that room's lamps at full, lets every other room's lamps fall to 8 percent and lets the night
itself (moon and sky) fall to 60 percent, so the room you are in is the brightest thing in the frame whatever its
neighbour is. Resting on a room's name in the list dims the others to 40 percent. While the AI works, the room's lamps
drop and breathe. A new piece lands and a lamp comes up on it. If a state can be shown by turning a light up or down,
do that.

**So every room has a source you can see.** Focus by light fails in a room with no lamp, so no room is left without
one: a room whose pieces include no lamp, screen or bedside light gets a small ceiling pendant (0.30 wide, hanging to
1.78, power 0.8 under 8 m² and 1.0 above) at its centre, listed as "Ceiling light · fixed". It is a fitting you can
see, never a glow from nowhere. This holds for scanned houses too.

**Second rule: colour means light or new.** Amber `#ffb456` in the interface is used only for a price or mark on a
piece that is new from the catalog. Room dots carry that room's real light colour. Nothing else is coloured.

### Bans
- No lollipop pins, no selection outlines in a UI colour, no orange and blue status dots floating over furniture.
- No card around the desktop panel. No glass card with a glowing edge, no gradient buttons, no sparkle icons, no chat
  bubbles. The composer is the only thing on the desktop with a surface.
- No pure black (`#000`) and no pure white anywhere. No neon outline on the house. No light without a source.
- No daylight state, no theme switch. The panel does not get a light mode.
- No amber on anything that is not new from the catalog. The send button is cream, not amber.
- No voice button, no floor plan upload, no hint of either.
- No motion that loops forever. No cross-fade where something can travel.

## 2. Interface tokens

```css
:root {
  /* colour */
  --night: #08090e;                        /* page background behind the canvas */
  --ink: #f4ead9;                          /* text, and the send button's fill */
  --ink-2: rgba(244, 234, 217, .66);       /* secondary text */
  --ink-3: rgba(244, 234, 217, .52);       /* captions, units, quotes. Never for a word over the scene's lit parts */
  --raise: rgba(244, 234, 217, .06);       /* hover and current row */
  --raise-2: rgba(244, 234, 217, .10);     /* phone chips, current */
  --line: rgba(244, 234, 217, .10);        /* the only rule colour */
  --surface: rgba(244, 234, 217, .11);     /* composer fill; .15 when focused */
  --sheet: rgba(11, 12, 19, .86);          /* phone bottom sheet, with blur(18px) */
  --lamp: #ffb456;                         /* NEW from the catalog. Nothing else */
  --no: #ff6b5e;                           /* a piece that cannot go there, an error line */
  /* room light dots: use the room's real light colour */
  --warm: #ffb456; --tv: #ff4f8b; --kids: #4f9bff; --cool: #d6e8ff; --desk: #ff8a2a; --moon: #8fb0ff;
  /* type */
  --font: "Avenir Next", "Segoe UI Variable Text", "Segoe UI", Roboto, system-ui, sans-serif;
  /* shape */
  --r-s: 10px; --r-m: 16px; --r-l: 22px; --r-pill: 99px;
  /* motion: one dialect */
  --ease-glide: cubic-bezier(0.16, 1, 0.3, 1);
  --ease-pop: cubic-bezier(0.2, 0.9, 0.3, 1.18);
  --ease-snap: cubic-bezier(0.34, 1.56, 0.64, 1);
  --ease-travel: cubic-bezier(0.45, 0, 0.15, 1); /* camera and floor lids only */
  --dur-instant: 120ms; --dur-quick: 160ms; --dur-base: 220ms; --dur-arrive: 360ms; --dur-stage: 500ms; --dur-hero: 900ms;
}
```

**Type.** One family, Avenir Next, which ships on macOS and iOS; no font files. Rank by size and weight only.

| Use | Size / line | Weight | Other |
|---|---|---|---|
| Title (house, floor or room name) | 34 / 1.08 desktop, 22 phone | 600 | tracking -0.02em (phone -0.01em) |
| Body, room and piece names | 15 / 1.4 | 500 | |
| Composer text | 15.5 / 1.3 | 500 | placeholder in `--ink-2` |
| Sub line, total, example prompts | 14, 13 and 13.5 | 500 | |
| Floor heading, wordmark, back links | 13 | 600 (links 500) | sentence case, no tracked capitals |
| Captions, units, counts | 12 (never under 11.5) | 500 | `tabular-nums` on numbers |

**Spacing.** 4 px base. Desktop rail: 32 px from the left, 28 px top and bottom, 296 px wide. Rows 7 px by 8 px
padding with a 22 px dot column. Phone sheet padding 14 px by 16 px.

**Words.** Sentence case. "Ask for a change", "Start from your own scan", "yours" (in `--ink-2`) for scanned pieces,
a price for catalog pieces, "Sample catalog, prices are made up" wherever a price shows. Money `$2,279`. Sizes `2.10 × 0.92 m`,
areas `23.8 m²`. No exclamation marks.

## 3. Layout

**Desktop (1440x900 is the design size).** The canvas is full-bleed. Over it:
- A scrim, left edge, 480 px wide: `linear-gradient(90deg, rgba(8,9,14,.72) 0, rgba(8,9,14,.5) 57%, transparent 92%)`.
  At floor and room level the house comes close to the rail, so a second layer fades in over it in 500 ms (glide):
  `linear-gradient(90deg, rgba(8,9,14,.94) 0, rgba(8,9,14,.9) 68%, rgba(8,9,14,.5) 84%, transparent)`. The rail's
  words then always sit on near-solid night; no lit wall, window or lamp shows through them.
- The rail (no background, no border), top to bottom: wordmark "House makeover" with the quiet tag "Sample showroom";
  back links (hidden at house level; "Sample house" at floor level; "Sample house › Main floor" at room level), 22 px
  above the title; title; sub line; the list (floors with rooms, or the room's pieces); the composer; three example
  prompts in curly quotes; a hairline; total and sample note; "Start from your own scan" with an arrow that moves
  3 px on hover.
- **The list ends on a whole row.** If every row fits, the list is as tall as its rows. If not, it is cut after the
  last row that fits whole with 26 px to spare, and a quiet line "5 more ↓" (12.5 px, `--ink-2`) under it scrolls the
  list one screenful. No row is ever cut through, and nothing fades out mid-row.
- Composer: a grid of `1fr auto`, 16 px radius, fill `--surface`, 1 px border `rgba(244,234,217,.1)` (`.5` when
  focused), blur 14 px, padding 6 px with 14 px on the left. Send button 40 px square, 11 px radius, fill `--ink`,
  arrow `#15161f`, press scale .94 in 120 ms. While the AI works the same button reads "Stop" (auto width, 14 px
  side padding, 14/600).
- Example prompts follow the level: at house level the first is "Make this house cosier for movie nights, under
  $5,000"; in a room it is "Make this room cosier, under $1,500" (the living room: "Cosier for movie nights, under
  $1,500"). A house budget and a room budget are different sums on purpose.
- Floor tags in the scene: name 13/600 plus "4 rooms" 12 in `--ink-3`, with a 10 px hairline leader. Each sits
  beside the floor's corner that is furthest right on screen (recomputed when the house is turned), 0.3 m out from
  the plan, so a tag never lands on a room. Shown at house level only.
- Room tags at floor level: pill, 12/600, fill `rgba(12,13,20,.62)`, blur 6 px, centred over the room at 1.5 m.
- The camera frames the house inside the free rectangle: the panel covers 350 px on the left; on the right keep
  150 px clear at house level (room for the floor tags) and 10 px otherwise; 8 px at the top. Shift the projection
  (`setViewOffset`), do not move the canvas. See "Camera".

**While it thinks** (`?state=thinking`, pictures `A-thinking-*`). The request stays in the composer in `--ink-2`,
read-only; "Stop" replaces send. The list and the prompts give way to three lines, 14.5 px, 10 px apart, each with a
7 px dot: done lines in `--ink-2` with a filled dot, the current line in `--ink` 600 with a lit dot, lines to come in
`--ink-3` with a hollow dot. The lines say true things: "Read the room: 23.8 m², 11 pieces", "Choosing from 35
catalog pieces", "Checking that everything fits". The room's lamps sit between 35 and 50 percent (section 5).

**The finished room** (`?state=finished`, pictures `A-finished-*`). Sub line "4 changes · $1,240 of $1,500" with the
spent sum in `--lamp`. One row per change: the catalog name 15/600, its price right-aligned in `--lamp` 14/600 with
`tabular-nums`, and under both one sentence in `--ink-2` 13 saying what it replaces and why. Then one row of pill
buttons (fill `--raise`, 13/600): "Before · After" (the shown side in `--ink` 600, the other in `--ink-3`), "Undo
all", "Shopping list". The composer placeholder becomes "Ask for another change". The total in the foot counts the
new pieces.

**Phone (390x844; checked down to 360x640).** Canvas full-bleed; the house sits in the area above the sheet. The
panel is a bottom sheet: full width, radius 22 px on the top corners, fill `--sheet`, 1 px top border `--line`.
- **Height.** The sheet is as tall as its content and never passes 46 percent of the screen height. It does not
  drag taller and it has no handle: at 46 percent the house is still the picture. Inside it only two things scroll,
  both sideways or in whole rows: the chip rows, and the change lines of a finished room.
- **Rows, top to bottom:** back links (only below house level); title left with the sub line right; chip row;
  second chip row (room level only); composer; one prompt line; then the total on the left and "Start from your own
  scan" on the right.
- **Chip row.** Sideways-scrolling pills (7 by 12 px padding, fill `--raise`, 13/500; the current one `--raise-2`
  and 600, scrolled to the middle of the row). House level: the floors ("Upstairs · 4 rooms"). Floor and room
  level: that floor's rooms, each with its light dot.
- **Pieces at room level** are a second chip row 6 px under the first: "Sofa yours", "Wool rug, berry $230" (the
  price in `--lamp`). This is the phone's piece list; there is no vertical list on the phone.
- **Prompts.** Three full lines at house and floor level, one at room level.
- **While it thinks:** both chip rows give way to the three lines (13.5 px, 7 px apart); the composer shows the
  request with "Stop".
- **Finished room:** both chip rows give way to the change rows (name 14, sentence 12.5). The rows get whatever
  height is left under the 46 percent cap, cut after a whole row; the rest is counted on a "+2" button at the right
  end of the button row, which scrolls the rows. The buttons "Before · After", "Undo all", "Shopping list" stay in
  one row above the composer.
- **Short phones** (under 700 px high): only the first prompt at house and floor level, none at room level, and no
  sample note under the total. Measured sheet heights at 360x640: house 41 percent, floor 45, room 43, thinking 45,
  finished 45. At 390x844: 38, 41, 39, 35 and 42.
- No floor tags in the scene on the phone. The camera's free rectangle is the screen above the sheet less 4 px,
  with 8 px at the top.
- The scan screens, the failure line and the other states that live only in the flow are laid out for the phone in
  `docs/design/flow.md`, screen by screen.

## 4. The model

Units are metres. x and z come from the house file, y is up. three r160, physical light units (the default).

**Stack.** Each floor is a group. Floor k sits at `y = k * (2.8 + 4.5)`: storey 2.8 plus a 4.5 gap, so the lower
floor's rooms show under the one above. With three or more floors use a gap of 3.4. Showroom: the two above-ground
floors. The house is centred on the origin.

**Slab** under every floor: 0.30 thick, as large as the floor's outline plus 0.16 on each side, colour `#2c304a`.
**Plinth** under the lowest slab: outline plus 1.25 on each side, 0.18 high, 0.05 rounded edge, colour `#8d8794`,
roughness .9. It is pale on purpose: it catches the moon and the light that spills out of the rooms.
**Ground**: a disc of radius 30 at the plinth's base, colour `#5a5048`, roughness 1, with a radial alpha (opaque to
16 percent of the radius, fading to nothing at the rim) so it melts into the backdrop. The colour is a warm grey on
purpose: under the blue moon and sky it renders as a neutral near-black (about `#262a3c` on screen). A blue ground
under blue light turns saturated cobalt, which is banned.
**Backdrop**: vertical gradient `#0c0e17` (top) to `#08090e`.
**Strings**: three 1 px vertical lines, `#efe4d0` at 22 percent, from the lower slab to the underside of the upper
slab at the three corners furthest from the camera, chosen again whenever the house is turned, so a string never
crosses a room. House level only. They fade out in 120 ms when a travel starts and fade in over its last 220 ms.

**Walls follow the camera.** For every room edge:
- Outside wall (no neighbouring room behind it at 25, 50 and 75 percent of its length; `Core.behind`): 0.16 thick,
  drawn outward from the room's edge. Wall between rooms: half the gap to the neighbour (0.06 in the sample).
- Height: an outside wall whose outward direction points away from the camera
  (`outward · cameraDirectionXZ < -0.12`) stands the full room height (2.5). Other outside walls are a 0.5 kerb.
  Walls between rooms are 1.1.
- **Small rooms.** A focused room under 8 m² would hide behind its own 1.1 walls. So while it is focused, each of
  its walls that faces the camera drops to the 0.5 kerb, and so does the neighbour's half of the same wall along the
  stretch they share. The camera also rises to elevation 55 (see "Camera"). The showroom's powder room (4.6 m²) is
  the test: `docs/design/pictures/A-powder-room-1440x900.png`.
- **A wall stays tall behind what hangs on it.** Behind a mirror light or a cooker hood the wall keeps the height
  the fitting needs (0.12 above the mirror light's top; 2.4 for a hood) for the fitting's width plus 0.12 each side, however low
  the rest of that wall is cut. Nothing ever hangs in the air.
- Re-evaluate when an orbit or a camera move ends. Animate each wall's top to its new height in 250 ms with
  `--ease-glide` (rebuild that floor's wall mesh per frame while it moves; it is one small mesh). The variant
  rebuilds in one step; the app must not pop.
- A wall runs past each end by the thickness of the wall it meets there and no further, and starts 0.03 below the
  floor so no light leaks under it. (Running past by its own thickness made two rooms on one straight outside wall
  overlap, which showed as a striped seam.) End faces at outside corners take the outside colour.
- Every outside face (the outer side of outside walls and kerbs, and their end faces) carries the vertex attribute
  `lampOut = 1`. See "Lamp light stays in its room".
- Doors and openings are gaps (a lintel above 2.03 or 2.1 where the wall is tall enough). Windows keep the wall
  below the sill, a lintel above, a frame of 0.035 members proud of both faces by 0.012 with one centre mullion, and
  a pane. A door leaf 0.04 thick stands open at 78 degrees into the room, cut to the wall's height; drawn once per
  doorway (skip ids starting `copy-`).
- Colours: inside face = the room's wall colour; top and jambs `#efe4d0` (one cream band on every cut, at one
  thickness); outside face `#343957`; window frames `#efe4d0`; door `#e6d8c0`; glass `#0d1326` at 62 percent
  opacity, roughness .08, no depth write, no shadow.
- One merged mesh per floor for walls (vertex colours, roughness .95), one for glass, and one invisible "shade"
  mesh: a full-height plane along every wall with the same door and window openings, which casts shadows only for
  the lamp samples of the settle pass. Low walls would otherwise let a lamp light the next room over their tops.

**Showroom wall colours** (mid values, so pale and dark furniture both separate): living room `#a8627a`, kitchen
`#7f9a86`, entry hall and landing `#d9ccb6`, powder room `#40587a`, study `#4e6a5c`, main bedroom `#7b7fe0`, kids'
room `#5fa8e0`, upstairs bathroom `#bfd8d0`. A scanned house uses the file's `wall` colour for each room.

**Floors**: one mesh per room, y = 0, world-space UVs in metres. Oak and other woods: planks 0.15 wide running
along x, drawn to a 1024 px canvas that covers 2.4 m, base `#c58a55` at night (the file's finish picks the base:
walnut `#7a5338`, ash `#dccdb4`), each plank shifted by up to ±0.0375 in lightness, seams `rgba(58,38,20,.3)`.
Tile: 0.30 tiles, base `#dfe6e2`, 3 px grout `rgba(120,112,100,.55)` on a 512 px canvas that covers 1.2 m.
Carpet and concrete: a speckle. Roughness .55 for all floors: low enough that lamps leave a soft sheen.
Anisotropy 8.

**Materials.** No environment map. Furniture: roughness .88, metalness 0. Glazed things (fridge, bath, basin,
washer): roughness .30. Lamp shades and screens are unlit (`MeshBasicMaterial`), colour times a gain: shades
`#ffc070` × 1.9 (a coloured lamp uses its light colour lightened by 18 percent), screens × 1.7 showing a drawn
frame. Each shade has its own material so a room can dim.

### Camera

Perspective, fov 24, near 1, far 400. Position = target + distance along (azimuth, elevation), where azimuth 0 looks
from +z and 90 from +x.

| View | Azimuth | Elevation | Target | Pad (desktop, of the free width and height) | Pad (phone) |
|---|---|---|---|---|---|
| House | 222 | 27 | (0, stack height / 2, 0) | 5%, 5% | 3%, 4% |
| Floor | 222 | 44 | (0, floor y + 0.5, 0) | 5%, 6% | 3%, 5% |
| Room | 214 | 38; 55 for a room under 8 m² | (room centre, floor y + 0.55) | 5%, 6% | 3%, 5% |

**Framing is a box fit, at every screen shape** (`frameFor` and `shots` in the kit). The first version fitted a
sphere, which touched both edges on a phone and clipped the stairs and a window.
1. Take the subject's points. House: the plinth's four corners on the ground, the top floor's outline at the floor
   and at wall height, and the top of every piece over 1.2 m on the top floor. Floor: that floor's outline at the
   slab's underside and at wall height, plus its tall pieces. Room: the room's outline (out to the outer wall face)
   at the floor and at wall height, plus its tall pieces. "At wall height" means the full 2.5 at corners on the far
   side of the camera and the cut height (0.5 kerb, or 1.1 for a room that is not small) at corners on the near side.
2. Find, by bisection, the distance at which the box around those points on screen just fits the free rectangle
   less the pad on each side.
3. Slide the picture (`view.pan`, added to the view offset) so that box is centred in the free rectangle.
The panel is drawn in its new state before the frame is computed, because on the phone the sheet's height is part
of the free rectangle.

Measured for the showroom (distance in metres):

| View | 1440x900 | 390x844 | 360x640 |
|---|---|---|---|
| House | 41.9 | 81.2 | 70.4 |
| Floor | 28.9 | 67.7 | 55.8 |
| Living room | 17.4 | 40.7 | 33.6 |
| Powder room (small) | 12.9 | 20.5 | 22.1 |
| Kids' room | 16.5 | 34.5 | |
| Entry hall | 15.6 | 36.7 | |

Azimuth 222 is chosen for the showroom so the TV wall and the bed wall are tall back walls; a scanned house starts at
the azimuth that puts its two longest outside walls at the back.

Orbit: drag turns (0.32 degrees per px across, 0.22 up and down, elevation kept between 18 and 78). Wheel and pinch
zoom between 6 m and 1.6 × the fitted distance. A drag under 4 px is a tap. Tap a room at house level to go to its
floor, at floor level to go into the room. Escape, the back links, or a tap on empty ground go up one level. What a
drag or a zoom may do during a travel is in section 5.

### Light rig

| Light | Type | Value |
|---|---|---|
| Moon | Directional, the only shadow while things move | from azimuth 248, elevation 40; `#9db8ff`; intensity 0.7; shadow map 2048, orthographic box sized to the house's bounding sphere, bias -0.0015, normalBias 0.08, `PCFSoftShadowMap` |
| Sky | Hemisphere | sky `#4560c4`, ground `#3a3340`; intensity 0.34 while moving, 0.10 while settling (the sky samples carry the rest) |
| Side fill | Directional, never a shadow | from the side the moon does not reach (azimuth 248 + 180, elevation 12); `#6f86d8`; intensity 0.26 in both modes. Its one job: no outside face goes black when the house is turned |
| Lamp | Point, no shadow, decay 2, plus a cone | `#ffb056`; fill = 9 cd × power × 0.30, distance 7.5; cone = 22 cd × power, half-angle 76 degrees, soft to the edge, aimed down, distance 12 |
| Screen | Point, no shadow, decay 2, plus a cone | TV `#ff7a6a`, laptop `#ff8a2a` at power 0.35; fill = 2.6 cd × power × 0.35, distance 6; cone = 7 cd × power, half-angle 62, aimed out of the screen; placed 0.12 in front of the screen |
| TV glow | Point, no shadow, no cone | `#ff3f86`, 7 cd, distance 5, 0.12 above the top edge of the TV, in the TV's plane. Full strength in both modes |

Lamp power: floor lamp and pendant 1.0, mirror light and the small-room ceiling light 0.8, table lamp 0.7, cooker
hood 0.6, bedside 0.55, kids' desk lamp 0.5, study desk lamp 0.4. Colours in the showroom: warm `#ffb056`
everywhere; kids' desk lamp `#4f9bff`; study desk lamp `#ff9a3c`; bathroom mirror light `#d6e8ff`; cooker hood light
`#9fd0ff`, which is the one cool source downstairs, so the main floor is not all one orange. The showroom has 17
lamps and screens (22 with the basement), every room has at least one, and the TV glow makes 18 point lights.
Exposure 1.45, AgX tone mapping, sRGB output.

**A lamp is two parts.** The *fill* is the point light: it glows up the walls and the shade's surroundings and is
the same in both modes. The *cone* is the pool under the lamp: while things move the shader adds it without a
shadow; in the settled picture a shadowed spot light carries it. Both use the same strength, angle and falloff, so
the pool is the same brightness moving and still (measured on three floor points in the living room: 168, 130, 126
moving; 167, 129, 126 settled). Only the lamp shadows and the softness of the moon shadow develop on stopping.

**Lamp light stays in its room.** Unshadowed point lights shine through walls. Three rules stop that, and they are
part of the rig, not a patch (`lampPatch`, `syncLamps` in the kit):
1. Every lit material in the house is patched so that each lamp's fill and cone reach only fragments inside that
   lamp's **room box**: the room's bounds, out to the middle of each wall it shares with another room and across
   each outside wall (thickness + 0.01), from 4 mm under its floor to 2.6 above it. A lamp lights nothing in the
   next room, on the floor below, on a slab edge or outdoors.
2. Faces marked `lampOut` (every outside wall and kerb face) take no lamp light at all, although they lie inside
   the box. The plinth, the ground and the glass use a material that skips lamp lights entirely.
3. Light that really leaves a room, through a door or a window, arrives only with the shadowed lamp samples of the
   settle pass, where the shade planes stand in for the full walls. So the only lamp light on the plinth or in a
   neighbouring room has come through an opening.
The moon, the sky and the side fill light everything. Checked with the house turned to 130 and 40:
`docs/design/pictures/A-turned-130-1440x900.png`, `A-turned-40-1440x900.png`.

Keep a lamp's light point at least 0.45 m from any wall face and off door leaves: closer, the fill burns a hot
patch on the wall cap. The uniforms are arrays in the order three.js lists the visible point lights; rebuild them
before every scene render (the kit allows 48).

**Focus.** At room level every other room's lamps (fill, cone, TV glow) are multiplied by 0.08 and their shades
glow at `0.12 + 0.88 × 0.08` = 19 percent; moon, sky, side fill and the sky samples are multiplied by 0.6. Hover
uses 0.40 for the other rooms and leaves the night alone.

### The settle renderer: how it looks baked without a bake

The owner's reference room is baked in Blender. Ours is built from a scan and the furniture moves, so the softness
is made live, in two modes that share one pipeline (`frame()` in the kit).

1. **While anything moves**: one frame per display frame into a half-float target with 4x MSAA. Moon with its
   (hard-edged) shadow, hemisphere at 0.34, side fill, every lamp's fill and cone without shadows. Then a
   full-screen pass tone maps it to the screen. This is the settled rig minus lamp shadows and soft edges, so it is
   the same picture, a little flatter.
   **Which moments use it:** an orbit, a camera travel, a hover in the list (220 ms of dimming), a drag of a piece,
   a piece landing or swapping, a lamp coming up, and the waiting "breathe". Each of them ends in a settle. The
   breathe therefore runs for its whole length in this mode: pools and colours right, no lamp shadows.
2. **When everything stops**: about 96 samples, 3 per display frame, each into a half-float target without MSAA and
   averaged into an accumulation target (weight `1 / (n + 1)`). In each sample exactly one light casts a shadow.
   The samples run in **whole rounds**. One round is every visible lamp and screen once, with a moon or a sky
   sample before each (moon, lamp, sky, lamp, ...). The sample count is the number of whole rounds nearest to 96
   (the whole showroom: 17 sources, 34 samples a round, 3 rounds, 102 samples).
   - **moon** sample: jittered inside a 3 degree disc; intensity 0.7 × (round length / moon samples in a round);
   - **sky** sample: one direction, cosine-weighted over the hemisphere (never below 8 degrees), `#4560c4`,
     intensity 0.5 × (round length / sky samples in a round). Averaged, this is sky light with real occlusion;
   - **lamp** sample: that source's cone as a shadowed spot light at its real position (jittered ±0.05 m): shadow
     map 1024, bias -0.0015, normalBias 0.02, intensity × the round length. The shade planes are switched on for
     these samples only. The shader's own cone is switched off in all settle samples; the fills stay as they are.
   The camera is jittered by up to half a pixel per sample, which is the anti-aliasing.
   **Only whole rounds are shown.** A running mean that has seen some lamps and not others is the wrong picture
   (it used to flash the pools from 173 to 212 and wobble). So each time a round completes, the mean is copied to
   a held target, and the screen shows `mix(moving frame, held, smoothstep)` over 280 ms from the first held round.
   Later rounds replace the held picture as they land, each one only less noisy than the last. Measured after a
   stop: the pool under the living room lamp stays between 167 and 168 for the whole second. After the last round
   nothing is drawn until something changes.
3. **Finish pass** (same shader, both modes): bloom from the target's own mip chain (levels 2 to 6, four taps each,
   threshold 0.9, strength 0.9 × 0.2), vignette 0.30, grain 0.035, then tone mapping and colour space.
4. **While a piece is dragged** it stays in mode 1: its lamp (if it is a lamp) moves with it, pool and all, and its
   room box is the room it is over. On release it lands, then the house settles in about half a second.
5. **Only what is visible** takes part: floors that have lifted away do not cast, and their lamps are skipped.

**What it costs** (measured in this session on this Mac, Apple M5 Pro, headless Chrome with Metal, stand-in
furniture unless it says GLB; 40 frames back to back, then a pixel read, middle of three runs):

| Measure | Budget (`perf`) | Measured |
|---|---|---|
| Frames drawn when nothing moves | 0 | 0 in one idle second |
| Draw calls while moving | under 450 | House 101 (135 with the basement), floor 60, living room 47, powder room 50, finished living room with GLBs 60 |
| Frame while moving, 1440x900 | under 8.3 ms | House 2.2 ms, floor 1.3, living room 1.3, powder room 1.4, finished living room with GLBs 1.5 |
| Frame while moving, 2880x1800 | under 8.3 ms | House 5.6 ms, floor 3.1, living room 3.7, powder room 3.9, finished living room with GLBs 4.0 |
| Settle | no budget | 102 samples in 35 frames, 0.58 s. The first whole round is in after 12 frames, then fades in over 280 ms |
| First house on screen, local | under 1.5 s | about 0.8 s to the settled picture with stand-ins. Not measured with every GLB loaded |
| Triangles | none | about 96,600 (170,700 in the finished living room view with GLBs) |
| Shader programs | none | 48 |

The house frame doubled against the first rig (1.1 to 2.2 ms at 1440x900) because every lit fragment now evaluates
18 lamps with a box test and a cone. It is still a quarter of the budget. One critic measured 7.1 ms once for the
room view at 2880x1800; three runs here gave 3.7, so treat 7 ms as possible on a busy machine and keep the cut
order ready. The phone figures (0.9 to 2.2 ms at 390x844 at 3x) were emulated on the same desktop GPU and say
nothing about a phone. On a phone use 48 samples at 2 per frame, a 1024 moon map, and drop bloom levels 5 and 6.
If the frame budget is missed, cut in this order: lamp lights limited to the visible floor and, at room level, to
the focused room and its neighbours; MSAA to 2x; samples to 64.

The moon's shadow map is redrawn every moving frame in the variant. In the app redraw it only when a caster moved
(the camera turning does not count).

### Real GLB models: how to light and material them

Proven, not guessed: `?glb` on the variant page loads the real catalog models from `web/models/` for every piece
whose code is in `web/catalog.json`, under this rig. `docs/design/pictures/A-finished-1440x900.png` and
`A-finished-390x844.png` are shot that way (sofa, coffee table, arc lamp, side table, rug, plant and paper lamp are
real models). What made them sit in the picture:

- Run each loaded scene through `finish()` from `web/models/finish.js`, then clone each of its materials **once**
  and pass the clone through `lampPatch` (mode `in`). A model whose materials are not patched takes lamp light from
  every room in the house and glows through walls. Share the patched clones between copies of the same piece.
- `castShadow` and `receiveShadow` on, except the glow mesh.
- **Lamps and the TV.** The catalog entry has `light: { mesh, kind, at, size }`. The mesh with that name (`glow`)
  takes the unlit shade material (`MeshBasicMaterial`, colour × gain as in "Materials", one material per piece so a
  room can dim) and casts no shadow. The lamp's fill and cone sit at `light.at` (model space), not at a guessed
  height. A lamp with no `light` entry keeps the stand-in shade from the kit (`FURN.lamp`).
- A side table or shelf that has no lamp in the catalog gets none: do not add a stand-in lamp on top of a real
  model (it burned out next to the sofa).
- There is no environment map, so metal turns black. Set `metalness = min(metalness, 0.3)` and
  `roughness = clamp(roughness, 0.45, 1)`; glazed ceramics and appliances may go down to 0.30.
- Keep albedo out of the extremes so lamps have something to light: clamp base colour to the range 0.04 to 0.85
  (linear). A pure white model blows out under a 9 cd lamp at 0.5 m.
- Keep each model's base colour texture (sRGB, mipmaps, anisotropy 4). Drop normal and occlusion maps: the settle
  pass does that work and they cost memory.
- Rugs do not cast shadows. Plants must have real leaves; a green blob reads as a toy under a low light.
- **Catalog honesty.** A piece shows a code, a catalog name and a price only if that code is in `web/catalog.json`
  (35 pieces tonight); its size and colour then come from the catalog too. Everything else is "yours".
- Showroom curation: tall pieces (over 1.4 m) stand against the two back walls for the default azimuth. The scan is
  never rearranged this way; only the showroom house is.

Not proven: only the living room has been looked at closely with real models, and the two metal and albedo clamps
above were not needed by those seven pieces, so they are still rules by reasoning.

## 5. Motion

One dialect. All values in ms. Camera moves and scene moves use the same curves as CSS (`bezier()` in the kit).
There is one more curve for travel only: `--ease-travel: cubic-bezier(0.45, 0, 0.15, 1)`. Glide starts at full
speed, which made a 900 ms camera move a snap and then a crawl (69 percent done after 150 ms). Travel starts from
rest: measured (camera distance, house to floor) 7 percent at 150 ms, 45 at 300, 79 at 450, 93 at 600, 99 at 750.

| Moment | What moves | Duration and curve |
|---|---|---|
| Hover a room in the list | the other rooms' lights to 40 percent | 220, glide; back on leave |
| Go into a floor | camera travels; floors above rise 11 m (each higher one 12 percent more) and leave the frame; strings fade out in the first 120 | 900, travel. Then the lifted floors stop being drawn |
| Go into a room | camera travels (travel); other rooms' lights to 8 percent and the night to 60 percent (glide, so the room is picked out early in the move) | 900 |
| Back | the same in reverse; lids come down (travel); at house level the strings fade in over the last 220 | 900 |
| Walls follow the camera | wall tops to new heights | 250, glide, after the turn ends |
| Pick up a piece | rises 0.08 m; its footprint shows on the floor as a soft cream ring | 160, glide |
| Drag | follows the pointer on the floor plane, one frame behind at most | none |
| Refused spot | the ring turns `--no`; the piece does not enter; on release it travels back | 220, glide |
| Land | drops 0.08 m, squash `scale(1.06, 0.94, 1.06)` at contact, back to 1 | 360 pop, then 220 snap |
| Swap in place | old piece sinks 0.1 m and scales to 0.9 while fading (160, glide); new piece drops from 0.35 m (360, pop) with the landing squash; its lamp, if any, comes up from 0 (600, glide) | total about 760 |
| A piece is new | cream ring under it turns amber and fades | 900, glide, once |
| First open | rooms light one after another, top floor first, 90 apart, each 600 glide, starting 200 after the first frame | about 1,500, once per visit |
| Ask, waiting | the other rooms are already at 8 percent; the room's own lamps fall to 35 percent (500, glide) then breathe between 35 and 50 percent, 2,400 a cycle, until the answer or the 45 s limit | ends with the answer |
| Ask, changes land | in this order: the rest is already dim; one piece lands every 700 (a swap as above) with its line appearing in the list (360, pop, 40 stagger); **the lamp comes on last**: the room's lamps, and any new lamp, rise to 100 only after the last piece has landed | 600, glide, for the lamps |
| Ask, done | camera eases back to the room view if it was moved; the house settles | 600 |
| Total changes | old number slides up and out, new one in | 220, glide |

**One travel is three things on one clock** (`go()` in the kit): the *turn* (azimuth and elevation), the *move*
(distance, target, the slide that centres the frame) and the *state* (floor lifts, lamp levels, the night, strings,
the step at the end that hides lifted floors, rebuilds walls and tells the panel). The rule, which the builder
ports as it stands:
- **A drag during a travel takes over the turn and nothing else.** The move and the state always run to their end.
  Before this rule a drag 60 ms after Escape cleared the whole animation and left the upstairs floor hanging 9.7 m
  up, out of frame, under the title "Sample house". Replayed after the fix: both floors down and drawn, strings
  back, every room at full, the camera at the fitted distance, the azimuth where the drag left it.
- Wheel and pinch zoom are ignored during a travel (the move owns the distance).
- A new travel started during a travel begins from wherever every value is now; nothing jumps.
- A hover in the list is ignored during a travel.
- The panel changes at the start of the travel (title, list, sheet height), not at the end.

**Built on the variant page:** hover, floor, room, back, the travel curve, the strings' fades, the drag rule, and
stills of waiting and of the finished room. **Specified here, not built:** the wall tween (the variant rebuilds
walls in one step), the breathe, and every row from "Pick up a piece" down to "Total changes".

Reduced motion: camera and scene changes take 1 ms, the house simply settles (no 280 ms fade); waiting shows a still
dimmed room and the text steps. The build sequence is replaced by a 220 ms fade to the finished house.

## 6. Checklist for the builder

- Port `createHouseView` from `A/house-kit.js`: `lampPatch` and `syncLamps`, `wallGeometry` (with `lampOut`, the
  shade planes, the small-room and hung-fitting rules), `floorGeometry`, the textures, the light plan (`planSettle`,
  `lightsLive`, `lightsSample`), `frame()` with the held picture, the finish shader, `frameFor` and `shots`, `go()`
  and `hint()`.
- Port the tokens in section 2 into the first CSS file, with `--ease-travel`. Raw values do not ship.
- Keep `?focus=floor:<n>` and `?focus=room:<name>` so pictures of each state can be shot, and add the variant's
  other switches: `?state=thinking`, `?state=finished`, `?az=<degrees>` (the house turned), `?glb` (real models),
  `?floors=all` (with the basement), `?bare` (no panel).
- Add shots for house, floor and room at 1440x900 and 390x844 to `tools/shots.json`, plus the powder room (the
  small-room rule), the house at azimuth 130 and 40 (no lamp light outside the walls), thinking and finished, and a
  `film` entry for house → floor → room → back.
- Check against the pictures in `docs/design/pictures/`: `A-house-`, `A-floor-`, `A-room-`, `A-powder-room-`,
  `A-entry-hall-`, `A-kids-room-`, `A-thinking-` and `A-finished-`, each at `1440x900` and `390x844`;
  `A-house-360x640.png`; `A-turned-130-1440x900.png` and `A-turned-40-1440x900.png`. Same framing, same light,
  same panel.
- Check the travel against `docs/design/pictures/A-travel-strip.jpg`: frames read left to right, of house → floor →
  room → back → back, filmed from the variant with `node .design/variants/direction/kit/film.mjs <url> <out.jpg>`.
  The floor above lifts out like a lid, the other rooms' lamps drop early, the title in the rail changes at the
  start. `A-moving-vs-settled.jpg` shows one view while turning and at rest: the pools must match.
- Replay the stranded-floor case: go into a floor, press Escape, drag 60 ms later. Both floors must end down.
- To open the variant: from the repo root run `python3 -m http.server 8931`, then open
  `http://localhost:8931/.design/variants/direction/A/index.html`. It needs the repo root because it loads
  `web/core.js`, `web/sample-scan.json`, `web/catalog.json` and `node_modules/three`.
