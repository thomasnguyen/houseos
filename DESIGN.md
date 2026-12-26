# Design: Lights on

Binding on every later screen and variant. Chosen on 2026-12-22 by two critics from three built directions
(`.design/decisions.md`, sheet `docs/design/pictures/taste-sheet.png`, which shows the three as they were before the
round 1 fixes). Round 1 (three more critics) kept the direction and fixed the list in `.design/decisions.md`. Round 2
passed on UX and flow and left one 3D failure (red bloom blobs) and a list of notes; those were fixed in the design
step of brief 04 and this document describes the page after them. What brief 04 builds, and how, is in
`docs/design/04-house.md`. The owner's own reference for this look is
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
One thing in the interface is itself a light: the lamp in the dock (brief 07). It is drawn in the house's own
shade colour (`--shade`) and may throw a warm pool on the glass beside it. It is the only interface element that
glows, and it is never amber-for-new: no price and no count sits on it.

### Bans
- No lollipop pins, no selection outlines in a UI colour, no orange and blue status dots floating over furniture.
- No rail and no panel: nothing is docked to a side of the window. What floats over the house (the dock, the room
  chips, the one card in the slot, the bar on a piece, a menu) is night glass (`--glass`): dark, blurred, a 1 px
  cream hairline, never a glowing or coloured edge, the lamp in the dock excepted (brief 07): it is a light with a
  source. Never more than the bar and one card over the house at once; the lamp's line takes the chips' place and is
  not a card. No gradient buttons, no sparkle icons, no chat bubbles, no avatar for the assistant (people
  in a shared house do have small faces), no purple. Nothing in the dock is
  filled; the text line inside the lamp's line is the only filled surface.
- No pure black (`#000`) and no pure white anywhere. No neon outline on the house. No light without a source.
- No daylight state, no theme switch. The panel does not get a light mode.
- No amber on anything that is not new from the catalog. The send button is cream, not amber. No figure in the
  dock, on a chip or in the slot at house or floor level, unless the visitor opened the list.
- One small voice button, inside the lamp's line and nowhere else (the owner asked for voice). It says where the speech goes, stops by
  itself, and sends what was said after a moment in which it can be stopped. No floor plan upload, no hint of it.
- No motion that loops forever: every repeating animation has a count (the lamp's working light ends by itself after
  82 s). No cross-fade where something can travel.

## 2. Interface tokens

```css
:root {
  /* colour */
  --night: #08090e;                        /* page background behind the canvas */
  --ink: #f4ead9;                          /* text, and the send button's fill */
  --ink-2: rgba(244, 234, 217, .66);       /* secondary text */
  --ink-3: rgba(244, 234, 217, .62);       /* captions, units, quotes. Never for a word over the scene's lit parts */
  /* keyboard focus: outline 2px solid var(--ink), offset 2px. Never --lamp: amber means new from the catalog */
  --raise: rgba(244, 234, 217, .06);       /* hover and current row */
  --raise-2: rgba(244, 234, 217, .10);     /* pill buttons on glass; hover of a dock button */
  --line: rgba(244, 234, 217, .10);        /* the only rule colour */
  --surface: rgba(244, 234, 217, .11);     /* the lamp's text line; .15 when focused */
  --glass: rgba(13, 14, 22, .72);          /* the dock and the slot's card, over blur(26px) saturate(1.35) */
  --glass-2: rgba(13, 14, 22, .92);        /* the bar on a piece: it sits on lit floor. No blur */
  --glass-chip: rgba(13, 14, 22, .84);     /* a room chip. No blur: it made frames late. A chip of another floor, and the plate behind a floor's name: .74 */
  --glass-solid: rgba(16, 17, 26, .985);   /* a menu over the dock: nothing shows through its words */
  --well: rgba(244, 234, 217, .07);        /* inside glass: a step of the path, a hover or current row */
  --lamp: #ffb456;                         /* NEW from the catalog. Nothing else */
  --shade: #ffc070;                        /* the lamp, lit: the house's own lamp-shade colour */
  --shade-glow: rgba(255, 190, 110, .3);   /* what the lamp throws on glass beside it */
  --moonlit: #8fb0ff;                      /* the cool rim on its upper left: the moon's side */
  --seat: rgba(9, 10, 16, .94);            /* the dark ring the lamp rests in */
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

**Glass.** `background: var(--glass); backdrop-filter: blur(26px) saturate(1.35); border: 1px solid
rgba(244,234,217,.1); box-shadow: inset 0 1px 0 rgba(244,234,217,.06), 0 24px 60px -16px rgba(2,3,8,.75), 0 2px 8px
rgba(2,3,8,.3)`. Where `backdrop-filter` is not supported, or the visitor asks for reduced transparency, the fill is
`rgba(13,14,22,.92)` and there is no blur.

**Type.** One family, Avenir Next, which ships on macOS and iOS; no font files. Rank by size and weight only.

| Use | Size / line | Weight | Other |
|---|---|---|---|
| Card title on the start step ("Your house") | 22 / 1.15 (phone 20) | 650 | tracking -0.015em |
| The room's sum (the tally) | 14.5 / 1.2 | 650 | `tabular-nums`, tracking -0.01em |
| The answer's sum | 17 / 1.15 | 650 | same |
| The lamp's text line | 15 / 20 px | 500 | placeholder in `--ink-2` |
| The mark | 15 (phone 14.5) | 650 and 400 | tracking -0.01em |
| The path; a way in on the start step | 14 and 14.5 | 500; the last step 650 | |
| Slot title, piece name on the bar, rows, bar buttons | 14 and 13.5 | 650 and 600 | |
| Room chips, pill buttons, body of a card | 13 | 600 (body 500) | |
| Floor names, meta line, sizes, counts, notes | 12.5 and 12 | 600 and 500 | `tabular-nums` on numbers |
| Captions: "Sample prices", the count on a chip, a tag | 11.5 (never under) | 500 and 600 | |

**Spacing.** 4 px base. The dock: 16 px from the bottom, 64 px high, padding 7 by 8, radius 24, wells 48 px high
with radius 16, 6 px between wells. Chips: 34 px high (36 on the phone), 6 px apart, rows 6 px apart (8 on the
phone), 10 px above the dock. The slot: 16 px from the top and right, 300 px wide, radius 22, 6 px padding. The bar:
48 px high (52 on the phone), radius 17, 16 px above the piece.

**Words.** Sentence case. "Ask for a change", "Start from your own scan", "yours" (in `--ink-2`) for scanned pieces,
a price for catalog pieces, "List". "Sample prices" beside every sum, always: under the room's sum in the dock, in the
short answer, and "Sample catalog, prices are made up" at the foot of every list of prices (the list, the room's card,
the catalog, the answer). New pieces are counted as "16 new pieces" (it was "catalog pieces"). Money `$2,279`. Sizes `2.10 × 0.92 m`,
areas `23.8 m²`. No exclamation marks.

## 3. Layout

The layout is `docs/design/14-ui.md`: the dock, the room chips, the slot and the bar on a piece, at 1440, 1024, 768, 390
and 360 wide. The camera's free rectangle is its section 9. What the slot shows while the AI thinks, and once a room is
finished, is its section 7g.

## 4. The model

Units are metres. x and z come from the house file, y is up. three r160, physical light units (the default).

**Stack.** Each floor is a group. Floor k sits at `y = k * (2.8 + 5.2)`: storey 2.8 plus a 5.2 gap, so the lower
floor's back wall (the TV wall in the showroom) shows under the slab above in the opening view. It was 4.5, which
tucked that wall under the slab. With three or more floors use a gap of 3.4. Showroom: the two above-ground
floors. The house is centred on the origin.

**Slab** under every floor: 0.30 thick, as large as the floor's outline plus 0.15 on each side, colour `#2c304a`.
That is 1 cm inside the walls' outer face: flush, the slab's lit top edge sparkled through as white specks.
**Plinth** under the lowest slab: outline plus 1.25 on each side, 0.18 high, 0.05 rounded edge, colour `#a8998c`,
roughness .9. It is pale on purpose: it catches the moon and the light that spills out of the rooms. The colour is
a warm grey for the same reason as the ground's: under the blue moon it reads as a neutral pale grey; the cooler
`#8d8794` read as cobalt.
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
- A wall between rooms stops 12 mm short of the outside face of an outside wall it meets, so the two never share a
  plane.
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
washer): roughness .30. No surface is whiter than 0.8 (linear, largest channel): pure white ceramic under a lamp
burns out, which is what the powder room toilet did. Lamp shades and screens are unlit (`MeshBasicMaterial`), colour times a gain: shades
`#ffc070` × 1.9 (a coloured lamp uses its light colour lightened by 18 percent), screens × 1.7 showing a drawn
frame. Each shade has its own material so a room can dim.

### Camera

Perspective, fov 24, near 1, far 400. Position = target + distance along (azimuth, elevation), where azimuth 0 looks
from +z and 90 from +x.

| View | Azimuth | Elevation | Target | Pad (desktop, of the free width and height) | Pad (phone) |
|---|---|---|---|---|---|
| House | 222 | 31 | (0, stack height / 2, 0) | 5%, 5% | 3%, 4% |
| Floor | 222 | 44 | (0, floor y + 0.5, 0) | 5%, 6% | 3%, 5% |
| Room | 214 | 38; 55 for a room under 8 m² | (room centre, floor y + 0.55) | 5%, 6% | 3%, 5% |

**Framing is a box fit, at every screen shape** (`frameFor` and `shots` in the kit). The first version fitted a
sphere, which touched both edges on a phone and clipped the stairs and a window.
1. Take the subject's points. House: the plinth's four corners on the ground, the top floor's outline at the floor
   and at wall height, and the top of every piece over 1.2 m on the top floor. Floor: that floor's outline at the
   slab's underside and at wall height, plus its tall pieces, and for the lowest floor the plinth's four corners
   too (without them the plinth touched the phone's left edge). Room: the room's outline (out to the outer wall face)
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
| House | 44.5 | 80.7 | 74.0 |
| Main floor (with the plinth) | 33.1 | 83.0 | 68.1 |
| Upstairs | 28.9 | 67.7 | 55.8 |
| Living room | 17.4 | 40.7 | 33.6 |
| Powder room (small) | 12.9 | 21.5 | 23.4 |
| Kids' room | 16.5 | 34.5 | 28.5 |
| Entry hall | 15.6 | 36.7 | 30.3 |

Azimuth 222 is chosen for the showroom so the TV wall and the bed wall are tall back walls; a scanned house starts at
the azimuth that puts its two longest outside walls at the back.

Orbit: drag turns (0.32 degrees per px across, 0.22 up and down, elevation kept between 18 and 78). Wheel and pinch
zoom between 6 m and 1.6 × the fitted distance. A drag under 4 px is a tap. Tap a room at house level to go to its
floor, at floor level to go into the room. Escape, the back links, or a tap on empty ground (anything that is not
a room's floor) go up one level; all three are built. What a drag or a zoom may do during a travel is in section 5.

### Light rig

| Light | Type | Value |
|---|---|---|
| Moon | Directional, the only shadow while things move | from azimuth 248, elevation 40; `#9db8ff`; intensity 0.7; shadow map 2048, orthographic box sized to the house's bounding sphere, bias -0.0015, normalBias 0.08, `PCFSoftShadowMap` |
| Sky | Hemisphere | sky `#4560c4`, ground `#3a3340`; intensity 0.34 while moving, 0.10 while settling (the sky samples carry the rest) |
| Side fill | Directional, never a shadow | from the side the moon does not reach (azimuth 248 + 180, elevation 12); `#6f86d8`; intensity 0.26 in both modes. Its one job: no outside face goes black when the house is turned |
| Outside fill | A term in the wall and slab shaders, not a light | `#9aa3c0` × 0.14 × the face's own colour, added to every outside face (walls, kerbs, slab sides and undersides), whichever way it is turned. With the side fill it keeps faces turned from the moon readable as dark navy, never black. A stronger or bluer value (`#6f86d8` × 0.3 was tried) turns the slab edges into cobalt bands |
| Lamp | Point, no shadow, decay 2, plus a cone | `#ffb056`; fill = 9 cd × power × 0.30, distance 7.5; cone = 22 cd × power, half-angle 76 degrees, soft to the edge, aimed down, distance 12 |
| Screen | Point, no shadow, decay 2, plus a cone | TV `#ff7a6a`, laptop `#ff8a2a` at power 0.35; fill = 2.6 cd × power × 0.35, distance 6; cone = 7 cd × power, half-angle 62, aimed out of the screen; placed 0.12 in front of the screen |
| TV glow | Point, no shadow, no cone | `#ff3f86`, 7 cd, distance 5, 0.12 above the top edge of the TV, in the TV's plane. Full strength in both modes |

Lamp power: floor lamp and pendant 1.0, mirror light and the small-room ceiling light 0.8, table lamp 0.7, cooker
hood 0.6, bedside 0.55, kids' desk lamp 0.5, study desk lamp 0.4. Colours in the showroom: warm `#ffb056`
everywhere; kids' desk lamp `#4f9bff`; study desk lamp `#ff9a3c`; bathroom mirror light `#d6e8ff`; cooker hood light
`#9fd0ff`, which is the one cool source downstairs, so the main floor is not all one orange. The showroom has 18
lamps and screens (the Kids' room has a warm bedside light between the beds as well as its blue desk lamp, so the
room is not carried by one small lamp), every room has at least one, and the TV glow makes 19 point lights (25 with
the basement).
Exposure 1.45, AgX tone mapping, sRGB output.

**A lamp is two parts.** The *fill* is the point light: it glows up the walls and the shade's surroundings and is
the same in both modes. The *cone* is the pool under the lamp: while things move the shader adds it without a
shadow; in the settled picture a shadowed spot light carries it. Both use the same strength, angle and falloff, so
the pool is the same brightness moving and still (measured on three floor points in the living room: 168, 130, 126
moving; 167, 129, 126 settled). Only the lamp shadows and the softness of the moon shadow develop on stopping.

**Lamp light stays in its room.** Unshadowed point lights shine through walls. Three rules stop that, and they are
part of the rig, not a patch (`lampPatch`, `syncLamps` in the kit):
1. Every lit material in the house is patched so that each lamp's fill and cone reach only fragments inside that
   lamp's **room box** (and the test is a real branch: a fragment outside the box skips that lamp's shading
   altogether, so **a fragment pays only for the lamps of its own room**; see "What it costs"): the room's bounds, out to the middle of each wall it shares with another room and across
   each outside wall (thickness + 0.01), from 4 mm under its floor to 2.6 above it. A lamp lights nothing in the
   next room, on the floor below, on a slab edge or outdoors.
2. Faces marked `lampOut` (every outside wall and kerb face) take no lamp light at all, neither the fills and
   cones nor the shadowed samples, although they lie inside the box. The slab takes lamp light on faces that look
   up only (its top shows in doorways), never on its sides or underside. The glass takes none. The plinth takes
   none from the fills and cones but does take the shadowed samples: that is the light that spills from a window.
   The ground takes no lamp light of any kind, so no warm patch ever lands out in the dark away from the house.
3. Light that really leaves a room, through a door or a window, arrives only with the shadowed lamp samples of the
   settle pass, where the shade planes stand in for the full walls. So the only lamp light on the plinth or in a
   neighbouring room has come through an opening.
The moon, the sky and the side fill light everything. Checked with the house turned to 130 and 40:
`docs/design/pictures/A-turned-130-1440x900.png`, `A-turned-40-1440x900.png`.

**Nothing closer than 0.6 m to a lamp gets brighter** (`LAMP_NEAR`). The fill, the moving cone and the shadowed
sample all treat a nearer surface as if it were 0.6 m away. Without it a nightstand top 0.2 m under its lamp, a
wall cap beside a floor lamp and the toilet under the powder room light all clipped to white. Still keep a lamp's
light point 0.45 m from wall faces and off door leaves. The uniforms are arrays in the order three.js lists the visible point lights; rebuild them
before every scene render (the kit allows 48).

**Focus.** At room level every other room's lamps (fill, cone, TV glow) are multiplied by 0.08 and their shades
glow at `0.03 + 0.97 × 0.08` = 11 percent (19 percent left a ring of lit shades around the room in focus); moon, sky, side fill and the sky samples are multiplied by 0.6. Hover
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
   sample before each: one moon to three sky (moon, lamp, sky, lamp, sky, lamp, sky, lamp, moon, ...). The sky
   needs the directions: at one to one its few hard shadows showed as steps on the plinth. The sample count is the
   number of whole rounds nearest to 96 (the whole showroom: 18 sources, 36 samples a round of which 5 moon and
   13 sky, 3 rounds, 108 samples).
   - **moon** sample: jittered inside a 3 degree disc; intensity 0.7 × (round length / moon samples in a round);
   - **sky** sample: one direction, cosine-weighted over the hemisphere (never below 8 degrees), `#4560c4`,
     intensity 0.5 × (round length / sky samples in a round). Averaged, this is sky light with real occlusion;
   - **lamp** sample: that source's cone as a shadowed spot light at its real position (jittered ±0.05 m, and its
     aim wanders ±0.06 m at one metre so the shadow map's grid never lands twice in one place): shadow map 2048,
     bias -0.0015, normalBias 0.02, intensity × the round length. The shade planes are switched on for
     these samples only. The shader's own cone is switched off in all settle samples; the fills stay as they are.
   The camera is jittered by up to half a pixel per sample, which is the anti-aliasing.
   **Only whole rounds are shown.** A running mean that has seen some lamps and not others is the wrong picture
   (it used to flash the pools from 173 to 212 and wobble). So each time a round completes, the mean is copied to
   a held target, and the screen shows `mix(moving frame, held, smoothstep)` over 280 ms from the first held round.
   Later rounds replace the held picture as they land, each one only less noisy than the last. Measured after a
   stop: the pool under the living room lamp stays between 167 and 168 for the whole second. After the last round
   nothing is drawn until something changes.
3. **Finish pass** (same shader, both modes): bloom, vignette 0.30, grain 0.035, then tone mapping and colour
   space. **Bloom keeps the colour of what glows.** From the target's own mip chain, levels 2, 3 and 4 only, four
   taps each, weighted 1, 0.61 and 0.14 (a Gaussian over the level). For each level: `a = mean of the taps`,
   `L = dot(a, (0.2126, 0.7152, 0.0722))`, `bloom += weight × a × max(L - 0.9, 0) / max(L, 0.0001)`; then
   `colour += bloom × 0.2 × 1.1`. The threshold is on brightness, never per channel: per channel, a warm highlight
   keeps only its red, which put red-orange blobs on kerbs, slab edges, the TV wall and window panes. Levels 5 and
   6 are gone: their 32 and 64 px texels carried a halo across a kerb or a window pane. Checked at azimuth 130, 40
   and the default view. The radii are in device pixels, so on a 2x screen the glow is half as wide in CSS px;
   that is intended (tight).
4. **While a piece is dragged** it stays in mode 1: its lamp (if it is a lamp) moves with it, pool and all, and its
   room box is the room it is over. On release it lands, then the house settles in about half a second.
5. **Only what is visible** takes part: floors that have lifted away do not cast, and their lamps are skipped.

**What it costs** (measured in this session on this Mac, Apple M5 Pro, headless Chrome with Metal, stand-in
furniture unless it says GLB). **How to measure, and the builder must do it the same way:** `gl.finish()` returns
early in Chrome and under-reports, so `bench()` in the kit draws 40 moving frames back to back, ends the batch with
`gl.readPixels` of one pixel (which cannot return until the GPU is done), divides by 40, takes the middle of five
batches, and the figure quoted is the middle of three such runs.

| Measure | Budget (`perf`) | Measured |
|---|---|---|
| Frames drawn when nothing moves | 0 | 0 in one idle second |
| Draw calls while moving | under 450 | House 101 (134 with the basement), floor 59, living room 46, powder room 49, finished living room with GLBs 59 |
| Frame while moving, 1440x900 | under 8.3 ms | House 0.8 ms, floor 0.7, living room 0.8, powder room 0.8, finished living room with GLBs 0.9 |
| Frame while moving, 2880x1800 | under 8.3 ms | House 2.3 ms (2.3 with the basement, 25 point lights), floor 2.2, living room 2.5, powder room 2.5, finished living room with GLBs 2.7 |
| Settle | no budget | 108 samples in 37 frames, 0.62 s (0.58 s in a room view). The first whole round is in after 12 frames, then fades in over 280 ms |
| First house on screen, local | under 1.5 s | 0.83 s to the settled picture with stand-ins; 0.99 s for the finished living room with its GLBs. Not measured with every GLB loaded |
| Triangles | none | about 97,500 (150,700 in the finished living room view with GLBs) |
| Shader programs | none | 44 (76 with the GLBs of the finished living room) |

**The built app** (`web/house.js`, all 31 models in, same method, same Mac, 2026-12-22). The phone line is emulated on
this desktop GPU and says nothing about a phone.

| Measure | Budget | Measured in the app |
|---|---|---|
| Frames drawn when nothing moves | 0 | 0 in one idle second, at every level |
| Draw calls while orbiting | under 450 | House 209, main floor 120, living room 78, powder room 91. The moon's shadow pass comes on top in the frames where a caster moves |
| Frame while orbiting, 1440x900 | under 8.3 ms | House 1.0 ms, living room 1.2 |
| Frame while orbiting, 2880x1800 | under 8.3 ms | House 3.0 ms, main floor 3.2, living room 3.7, powder room 3.7 |
| Frame while orbiting, 390x844 at ratio 2, emulated | under 8.3 ms | House 1.1 ms |
| Settle | about 0.6 s | 0.56 to 0.63 s, 35 to 39 frames |
| First house on screen, local | under 1.5 s | First visit, no shader built yet: 1.11 s. Later visit: 0.20 s. At rest after 3.8 s and 2.6 s, opening included. Repeat it with `node tools/first-visit.mjs <address>`, which says how it counts |
| Triangles, whole house | report | 545,411 |
| Shader programs | none | 38 |
| Models on disk | under 15 MB | 14 MB |

Two things made a first visit 3.4 s before they were fixed: drawing with a shader that is still being built, which
stops the page, and building shaders without the right render target bound, which builds a second set that is never
used. `api.start` in `web/house.js` does both in the right order.

**Lamp cost is per room, by rule.** In round 1 every lit fragment shaded all 18 lamps and the house cost 5.6 ms at
2880x1800; a critic measured 10.5 ms with the basement, over budget. Now the room-box test comes first and the
shading for a lamp runs only inside its own room, so a fragment shades one to three lamps however many the house
has: 2.3 ms with or without the basement. This replaces "limit lamp lights to the visible floor", which the cut
order used to hold in reserve; it is the default and it needs no list of floors. Lifted floors are still not
drawn and their lamps are not in the list at all.

The phone figures (0.7 to 0.8 ms at 390x844, pixel ratio capped at 2) were emulated on the same desktop GPU and say
nothing about a phone. On a phone use 48 samples at 2 per frame, a 1024 moon map and 1024 lamp maps. If the frame
budget is missed, cut in this order: MSAA to 2x; lamp shadow maps to 1024; samples to 64.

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
- Showroom curation: tall pieces (over 1.4 m) stand against the two back walls for the default azimuth where a wall
  is free; never across a door. Every showroom piece passes `Core.check` (the study's bookshelf used to stand in its
  doorway, and five lamps and plants stood inside a door's 0.75 m clear zone; all six were moved). The scan is never
  rearranged this way; only the showroom house is. The furnishing as data is in `docs/design/04-house.md`.

Not proven: only the living room has been looked at closely with real models, and the two metal and albedo clamps
above were not needed by those seven pieces, so they are still rules by reasoning.

## 5. Motion

One dialect. All values in ms. Camera moves and scene moves use the same curves as CSS (`bezier()` in the kit).
There is one more curve for travel only: `--ease-travel: cubic-bezier(0.45, 0, 0.15, 1)`. Glide starts at full
speed, which made a 900 ms camera move a snap and then a crawl (69 percent done after 150 ms). Travel starts from
rest: measured (camera distance, house to floor) 7 percent at 150 ms, 45 at 300, 79 at 450, 93 at 600, 99 at 750.

| Moment | What moves | Duration and curve |
|---|---|---|
| Rest on a room's chip, or its row in the slot | the other rooms' lights to 40 percent | 220, glide; back on leave |
| Go into a floor | camera travels; floors above rise 11 m (each higher one 12 percent more) and leave the frame; strings fade out in the first 120 | 900, travel. Then the lifted floors stop being drawn |
| Go into a room | camera travels (travel); other rooms' lights to 8 percent and the night to 60 percent (glide, so the room is picked out early in the move) | 900 |
| Back | the same in reverse; lids come down (travel); at house level the strings fade in over the last 220 | 900 |
| Walls follow the camera | wall tops to new heights | 250, glide, after the turn ends |
| Pick up a piece | rises 0.08 m; the light under it (cream, the footprint plus a soft edge) travels with it | 160, glide |
| Drag | follows the pointer on the floor plane, one frame behind at most | none |
| Refused spot | the light under it goes out: a dark footprint with a `--no` rim, also under what is in the way. The piece stops at the last spot that fits and slides along what stops it | 160, glide |
| Land | drops 0.08 m (120, `cubic-bezier(0.5, 0, 1, 0.6)`), squash `scale(1.05, 0.93, 1.05)` from the floor (60, glide), back to 1 (220, snap); the light under it jumps to 1.5 and eases back (360, glide). The settle starts only after this | 400 in all |
| Swap in place | old piece sinks 0.1 m and scales to 0.9 while fading (160, glide); new piece drops from 0.35 m (360, pop) with the landing squash; its lamp, if any, comes up from 0 (600, glide) | total about 760 |
| A piece is new | the light under it is amber while it is being tried, and eases to cream when it is kept | 360, glide |
| First open | rooms light one after another, top floor first, 90 apart, each 600 glide, starting 200 after the first frame. Built: `lightsOn` in the kit, `?open` in the variant, `A-opening-strip.jpg`. A travel that starts meanwhile takes the lamp levels over; hover does nothing until it ends | about 1,500, once per visit |
| Ask, waiting | the other rooms are already at 8 percent; the room's own lamps fall to **42** percent, then breathe between 35 and 50 percent, **in step with the lantern**, until the answer, Stop, or the **75 s** limit. The breathe runs on the house's own tween and **ends**: it is started with an end time, never as a free loop | 500, glide; the breathe 2,400 a cycle |
| Ask, waiting: one hand ahead | at Send one arrow leaves the bulb (**700**), rests **1,600** on each piece that was sent, the picked one first, then the largest, with its name and size on its tag; **420** from one to the next; then it stays in the middle of the room under the room's name and area. No second lap. Home in **520** with the answer, and the lamp takes it (1.06, 220, pop) before the helpers leave; in **320** after Stop or a failure, and the lamp goes out only when it is home. Send becomes Stop in place in 160. Reduced motion: no hand, only the words, the seconds and the ring | travel; the tag 220, pop |
| Ask, changes land | up to five arrows of lit paper, each in a colour of its own (amber, sky, mint, lilac, coral), leave the lamp **55** apart, each tagged with what it changes, and fly **700**; the room waits at 35 with every new lamp dark; the changes land in the answer's own order, **240** apart; new wall colour follows its hand across the room in **1,100**. They go home in **520**, **35** apart, and **the lamps come on last**: the room over 600, then each new lamp in turn, 240 apart. Reduced motion: no helpers, all of it at once |
| Ask, changes land, when the helpers cannot (`web/hands.js`) | the rest is already dim; one piece lands every **1,400** (a swap as above, about 760, then 640 to read its sentence) with its caption in the line (360, pop) and its row in the answer card (360, pop); **the lamp comes on last**: the room's lamps, and any new lamp, rise to 100 only after the last piece has landed. With more than five changes 1,000 each, so no landing runs past 9 s. Reduced motion: every change at once, lamps at 100, no captions in sequence (the card has them all) | 600, glide, for the lamps |
| The lamp, hover or focus | its light rises from level 0 to .55; it lifts 1 px; its label fades in beside it | 220, glide; the label 160 |
| The lamp, opened | light to level 1; the chips and the hint line fade out; the line rises from 8 px below at .96 scale, origin its bottom centre | 220, glide; the chips 160 |
| The lamp, working | inside the paper a soft light circles once every 2,400 (**34 turns then stops**); the bulb breathes .5 to 1 over 1,200 each way (**68 half-cycles then stops**); a 1.6 px ring around the lantern fills clockwise over 75 s. Reduced motion: no circling, no breathing; the ring and the seconds still count | linear |
| The lamp, closed | the line fades; the chips return; light back to 0 | 160, glide; the light 220 |
| Ask, done | camera eases back to the room view if it was moved; the house settles | 600 |
| Total changes | old number slides up and out, new one in | 220, glide |

The interface over the house (brief 14; transforms and opacity only, no width or height is animated, nothing loops):

| Moment | What moves | Duration and curve |
|---|---|---|
| First paint | the whole interface fades in once the house is ready | 360, glide |
| A piece is picked | the bar: opacity 0 to 1, scale .92 to 1, from its caret | 360, pop. Only on a new pick, not when its words change |
| The piece or the camera moves | the bar follows by `transform`, in the house's own frames | none: it is where the piece is |
| The piece is let go | the bar is gone | at once; the light under the piece going out is the motion |
| The slot opens | opacity 0 to 1, 14 px from the right (a sheet: 12 px from below); the camera eases to the new frame | 360, glide; the camera 220 |
| The slot closes | opacity to 0, 8 px to the right (a sheet: down), then `hidden` | 160, glide |
| The slot changes card while open | the card dips to 40 percent and back; nothing slides | 160, glide |
| Catalog cards change places | today's slide (`slideCards()`) | 220, glide |
| Going somewhere | the lit chip, the slabs and the path change at the **start** of the travel; chip fill and border, slab fill and stroke ease | 220, glide |
| Hover a chip | up 1 px, dot glows; the house answers with `hint()` | 160, pop; lamps 220 |
| Press a chip or a pill button | scale .97 | 120, glide |
| A menu or the examples open | opacity 0 to 1, scale .92 to 1, from the bottom edge (`transform-origin: 30% 100%`) | 220, glide; closes at once |
| The examples are open | the chips fall to 30 percent | 160, glide |
| The total changes | today's `roll()`: old number up and out, new one in | 220, glide |
| A try is kept | the amber difference fades | 220, glide |
| Send | hover scale 1.05; press .94 | 160, pop; 120 |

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
- If the canvas or the panel changes size during a travel (a window resize, a phone turned), the travel finishes
  to the frame it was aiming at and the camera then eases, in 220 ms (glide), to the frame for the new size,
  keeping any zoom. Replayed: the camera ended at exactly the fresh fit.
- A pinch that is held through a travel starts again from the travel's end: its start distance and finger spread
  are reset when the travel ends, so the picture does not jump when zoom comes back.

**A piece's states** (rest, hover, selected, lifted, refused, landing, new, locked), how a finger tells a piece
from the camera, turn, lock, undo and the catalog of things that fit are specified in `docs/design/05-arrange.md`,
with pictures `docs/design/pictures/05-*`. A piece is marked only by the light under it; hover never redraws the
house; nothing settles while a piece is held. Red light does not read on a lamp-lit floor, so a refusal is darkness.

**Built on the variant page:** hover, floor, room, back (links, Escape and a tap on empty ground), the travel
curve, the strings' fades, the drag rule, the refit and pinch rules above, and stills of waiting and of the
finished room. **Specified here, not built:** the wall tween (the variant rebuilds
walls in one step), the breathe, and every row from "Pick up a piece" down to "Total changes".

Reduced motion: camera and scene changes take 1 ms, the house simply settles (no 280 ms fade); waiting shows a still
dimmed room and the text steps. The build sequence is replaced by a 220 ms fade to the finished house.

## 6. Checklist for the builder

- Brief 04 has its own builder's document, `docs/design/04-house.md`: scope, the showroom's furnishing as data,
  what moves into `web/` and what replaces the stand-ins, the pictures and numbers to prove it. Read it first.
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
  The opening is `A-opening-strip.jpg` (the variant with `?open`): dark house, lights from the top floor down, rest.
  The floor above lifts out like a lid, the other rooms' lamps drop early, the path in the dock changes at the
  start. `A-moving-vs-settled.jpg` shows one view while turning and at rest: the pools must match.
- Replay the stranded-floor case: go into a floor, press Escape, drag 60 ms later. Both floors must end down.
- Measure frame time with `__kit.bench()` (batches that end in a pixel read), never with `gl.finish()`.
- To open the variant: from the repo root run `python3 -m http.server 8941`, then open
  `http://localhost:8941/.design/variants/direction/A/index.html`. It needs the repo root because it loads
  `web/core.js`, `web/sample-scan.json`, `web/catalog.json` and `node_modules/three`.

## 7. The round 2 list: what was done with each

The critics' list carried into brief 04 (`factory/briefs/04-house.md`, note 12:40). "Built" means in the variant
and in the pictures.

| Item | Done | Where |
|---|---|---|
| Red-orange bloom blobs | Built. Threshold on luminance keeping the colour; mip levels 2 to 4 only, weights 1, 0.61, 0.14; strength 0.2 × 1.1. Looked at full size at the default azimuth, 130 and 40: no halo crosses a kerb, slab edge or pane | Settle renderer |
| Clipped hot spots | Built, but at 0.6 m, not the 0.35 m suggested: 0.35 still clipped the wall caps and the toilet. Lamp fill, the moving cone and the spot samples all treat a nearer surface as 0.6 m away, and albedo is capped at 0.8 | Light rig |
| Lamp lights limited to the visible floor | Not taken as written. Lamps on the floor below are seen through the gap in the house view, and switching lights per floor pops during a travel. Instead the room-box test is a real branch, so a fragment pays only for its own room's lamps. With the basement the house costs 2.3 ms at 2880x1800 (it was 10.5) | Light rig, cost table |
| `bench()` ends in `readPixels` | Built. Every figure in this document was measured that way | Cost table |
| Outside faces near black | Built: a small sky fill on faces turned outward (`sky.out`) | Light rig |
| TV wall under the upper slab | Built: gap 5.2 m and house elevation 31 degrees. The TV and the wall above it clear the slab in the default view | Model, camera |
| Cobalt plinth | Built: `#a8998c`, a warm stone | Model |
| Detached warm patches on the ground | Built: the ground takes moon and sky only; the plinth takes shadowed spot samples and no point light | Light rig |
| White speckles on dark slab faces | Built: slab edges sit 1 cm inside the wall face and inside walls stop 12 mm short of an outer face. Seen gone in the pictures; not counted pixel by pixel at 1x | Model |
| Kids' room carried by one lamp | Built: a bedside table with a warm lamp between the beds. Unfocused shade glow is 11 percent | Light rig |
| Under 820 px tall, one prompt | Built | Layout |
| Skipped rooms | Built: one swap prompt and "Makeovers skip this room. You can still swap a piece." Uses `Core.furnishable`. (In brief 04, before swapping exists, see `docs/design/04-house.md`) | Layout |
| "+N" becomes a pill "2 more" | Built | Phone layout |
| One home per item in the phone title row | Built for what exists; the rest written in `flow.md` | Phone layout |
| Floor view at 390 touches the edge, tags collide | Built: the plinth is part of the lowest floor's fit, and room tags step apart | Camera, labels |
| Refit after a travel if the size changed | Built and replayed | Motion |
| Pinch start reset at travel end | Built | Motion |
| Tap on empty ground | Built: up one level | Motion |
| 3D · Plan switch | Stated: it does not exist in brief 04; the plan stays in the workbench | `flow.md` screen 2 |
| "6 rooms" is 5 | Fixed in `flow.md` | |
| 44 px touch area on phone pills | Built: 32 px pills with a 44 px hit area | Phone layout |
| Focus ring not amber | Built: 2 px ink | Tokens |
| Banding on the plinth at azimuth 40 (found while fixing) | Softer, not gone: sky samples now outnumber moon samples 3 to 1 and the lamp shadow map is 2048. A faint structure remains at full size | Settle renderer |

## 8. Start and build (brief 06)

The full spec is `docs/design/06-generate.md`, with pictures `docs/design/pictures/06-*`. What binds later screens:

- **One choice, never a gate.** The path's first step carries a small switch (⇅). It opens a menu over the dock:
  "Sample house", "Your own scan" (or the opened scan's name), and "Open another scan" once one is open. It is also
  the way back and forth. Nothing covers the showroom: the start step is one card in the slot.
- **The house in view is the house.** Every count, the total, the composer and the hand-over act on it.
- **A scan is never dressed.** Its pieces are its own, all "yours". Its light is its own lamps, plus the ceiling light
  in every room without a lamp (a TV alone does not count).
- **The build** (7.5 s for the sample scan, never over 9 s, 3.5 s for one room): slabs lift off a pile (700, travel,
  top first, 150 apart); outlines draw in cream line, 0.07 m wide, 300 a room; walls rise (500, pop, lowest floor
  first); pieces drop from 0.35 m (360, pop, 60 apart); one dark beat (400); lights on, top floor first (600, glide,
  90 apart). One camera move for the whole of it (travel), ending exactly on the house view, so there is no cut.
  Only transforms move; no geometry is rebuilt. Skip ends it in 220 ms. Reduced motion: a 220 ms fade to the lit house.
- **A refusal is a sentence and two ways on**: the first sentence in `--no`, "Try another file" and "Use the sample
  scan" under it, the sample house untouched.
- **Staged things say so**: the phone scan carries the tag "Sample" for as long as it plays.

## 9. HouseOS (brief 14)

The product is called **HouseOS** (one string, `Core.NAME`). There is no rail. The interface is five floating
things, specified in `docs/design/14-ui.md` with pictures `docs/design/pictures/14-b-*` and the variant
`.design/variants/14-b/`: the mark (top left), the dock (bottom centre: floor stack and path | the lamp, then "Try a sofa" | undo, redo and
the list), the room chips (one row per floor above the dock), the slot (top right, one card at a time; a sheet
over the dock under 1024 px) and the bar on a picked piece. Where that file and sections 3, 5 and 8 above disagree
about where a control lives, it wins. The bar follows the piece only in frames the house is already drawing, so
the house still draws nothing at rest. Floor tags are no longer drawn in the scene; room tags at floor level stay.
The lamp and its line: `docs/design/07-ask.md`.

**Ask never waits for a room.** A request that names none goes to the room in view; from the whole house to the living room; with
one floor in view to the living room if it is there, else that floor's largest room; in a house with no living room to the
largest. Only rooms a makeover can change count. The line says so before it is sent ("In the living room"), and "Another room"
beside it opens the list. A room named in the words always wins.

**A shop's link lives in the dock, beside the lamp.** Nothing stands over the house but the mark, the sound button and Share,
at any level and any width; the camera keeps 50 px free for them, with a server or without.

- **The button:** link icon, "Try a sofa", and under it "Paste a link from any shop" where there is room (from 1101 px in one
  row, and in the two-row dock over 720 px). In the two-row dock it is at the right of the second row, across from undo and
  redo, and the list is on the first row with the path. On a phone on its side only the icon shows.
- **The line** opens where the rooms are, as wide and as low as Ask's, without its lamplight: what the link will be tried
  against, the examples, the field. One of the two lines is open at a time. Its button, Escape or a press elsewhere closes it.
- **A first visit** is told once, in the quiet line over the rooms: "Drag to turn. Paste a sofa link to see if it fits." The
  second sentence stays on the house until the line has been opened. The button's edge lights twice as it arrives. No headline.
- **The answer** is a card in the slot, as before.
