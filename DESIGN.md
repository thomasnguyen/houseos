# Design: Lights on

Binding on every later screen and variant. Chosen on 2026-12-22 by two critics from three built directions
(`.design/decisions.md`, sheet `docs/design/pictures/taste-sheet.png`). The owner's own reference for this look is
`.design/reference/owner-likes-night-room.png`; the picture to beat stays `.design/reference/beat-this.png`.

The working page is `.design/variants/direction/A/index.html` (theme in `A/theme.js`, scene code in `A/house-kit.js`).
Every number below is taken from those files. Where this document and that code disagree, this document wins; where
this document is silent, copy the code. The furniture there is stand-in geometry: port the look, not the stand-ins.

## 1. The idea

**The house at night, lit only by its own lamps and screens.** A dark blue surround, a small scale model on a pale
plinth, and every bit of light has a colour and a source you can point at: a paper lamp, a pendant over the table, the
pink glow behind the TV, a blue desk lamp in the kids' room, a cold mirror light in the bathroom, a little moon.

**Signature move: focus is light.** Nothing in the product is selected with an outline, a pin or a highlight colour.
Going into a room brings that room's lamps to full and lets every other room fall to 16 percent. Resting on a room's
name in the list does the same at 40 percent. While the AI works, the room's lamps drop and breathe. A new piece
lands and a lamp comes up on it. If a state can be shown by turning a light up or down, do that.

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
  --ink-3: rgba(244, 234, 217, .52);       /* captions, units, quotes */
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

**Words.** Sentence case. "Ask for a change", "Start from your own scan", "yours" for scanned pieces, a price for
catalog pieces, "Sample catalog, prices are made up" wherever a price shows. Money `$2,279`. Sizes `2.10 × 0.92 m`,
areas `23.8 m²`. No exclamation marks.

## 3. Layout

**Desktop (1440x900 is the design size).** The canvas is full-bleed. Over it:
- A scrim, left edge, 440 px wide: `linear-gradient(90deg, rgba(8,9,14,.72) 0, rgba(8,9,14,.5) 62%, transparent)`.
- The rail (no background, no border), top to bottom: wordmark "House makeover" with the quiet tag "Sample showroom";
  back links (hidden at house level; "Sample house" at floor level; "Sample house › Main floor" at room level), 22 px
  above the title; title; sub line; the list (floors with rooms, or the room's pieces) which scrolls and fades out
  over its last 28 px; the composer; three example prompts in curly quotes; a hairline; total and sample note;
  "Start from your own scan" with an arrow that moves 3 px on hover.
- Composer: 16 px radius, fill `--surface`, 1 px border `rgba(244,234,217,.1)` (`.5` when focused), blur 14 px,
  padding 6 px with 14 px on the left. Send button 40 px square, 11 px radius, fill `--ink`, arrow `#15161f`,
  press scale .94 in 120 ms.
- Floor tags in the scene, to the right of each floor's right corner: name 13/600 plus "4 rooms" 12 in `--ink-3`,
  with a 10 px hairline leader. Shown at house level only.
- Room tags at floor level: pill, 12/600, fill `rgba(12,13,20,.62)`, blur 6 px, centred over the room at 1.5 m.
- The house is centred in the free area: tell the camera the panel covers 350 px on the left and 10 px on the other
  three sides (see `inset` in the page) and shift the projection, do not move the canvas.

**Phone (390x844).** Canvas full-bleed; the house sits in the area above the sheet. The panel is a bottom sheet:
full width, radius 22 px on the top corners, fill `--sheet`, 1 px top border `--line`. Rows: back links (only below
house level), title left with the sub line right, a sideways-scrolling chip row (two floor chips at house level,
room chips with their light dot at floor and room level), the composer, the three prompts as full lines that may
wrap, then the total on the left and "Start from your own scan" on the right. No floor tags in the scene on the
phone. The sheet is about 330 px tall at house level and must never pass 46 percent of the height.

## 4. The model

Units are metres. x and z come from the house file, y is up. three r160, physical light units (the default).

**Stack.** Each floor is a group. Floor k sits at `y = k * (2.8 + 4.5)`: storey 2.8 plus a 4.5 gap, so the lower
floor's rooms show under the one above. With three or more floors use a gap of 3.4. Showroom: the two above-ground
floors. The house is centred on the origin.

**Slab** under every floor: 0.30 thick, as large as the floor's outline plus 0.16 on each side, colour `#2c304a`.
**Plinth** under the lowest slab: outline plus 1.25 on each side, 0.18 high, 0.05 rounded edge, colour `#8d8794`,
roughness .9. It is pale on purpose: it catches the moon and the light that spills out of the rooms.
**Ground**: a disc of radius 30 at the plinth's base, colour `#3a3f5c`, roughness 1, with a radial alpha (opaque to
16 percent of the radius, fading to nothing at the rim) so it melts into the backdrop.
**Backdrop**: vertical gradient `#0c0e17` (top) to `#08090e`.
**Strings**: three 1 px vertical lines, `#efe4d0` at 22 percent, from the lower slab to the underside of the upper
slab at the three corners farthest from the camera. House level only; hidden while floors travel.

**Walls follow the camera.** For every room edge:
- Outside wall (no neighbouring room behind it at 25, 50 and 75 percent of its length; `Core.behind`): 0.16 thick,
  drawn outward from the room's edge. Wall between rooms: half the gap to the neighbour (0.06 in the sample).
- Height: an outside wall whose outward direction points away from the camera
  (`outward · cameraDirectionXZ < -0.12`) stands the full room height (2.5). Other outside walls are a 0.5 kerb.
  Walls between rooms are 1.1.
- Re-evaluate when an orbit or a camera move ends. Animate each wall's top to its new height in 250 ms with
  `--ease-glide` (rebuild that floor's wall mesh per frame while it moves; it is one small mesh). The variant
  rebuilds in one step; the app must not pop.
- Every wall extends by its own thickness past both ends to close corners, and starts 0.03 below the floor so no
  light leaks under it. End faces at outside corners take the outside colour (otherwise two faces fight).
- Doors and openings are gaps (a lintel above 2.03 or 2.1 where the wall is tall enough). Windows keep the wall
  below the sill, a lintel above, a frame of 0.035 members proud of both faces by 0.012 with one centre mullion, and
  a pane. A door leaf 0.04 thick stands open at 78 degrees into the room, cut to the wall's height; drawn once per
  doorway (skip ids starting `copy-`).
- Colours: inside face = the room's wall colour; top and jambs `#efe4d0` (one cream band on every cut, at one
  thickness); outside face `#343957`; window frames `#efe4d0`; door `#e6d8c0`; glass `#0d1326` at 62 percent
  opacity, roughness .08, no depth write, no shadow.
- One merged mesh per floor for walls (vertex colours, roughness .95) and one for glass.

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

| View | Azimuth | Elevation | Target | Fit radius | Distance at 1440x900 | at 390x844 |
|---|---|---|---|---|---|---|
| House | 222 | 27 | (0, stack height / 2 - 0.9, 0) | 0.98 × half the stack's diagonal (phone 0.80) | 42.5 | 73.1 |
| Floor | 222 | 44 | (0, floor y + 0.5, 0) | 0.90 × (half the plan diagonal + 1.5) (phone 0.78) | 32.7 | 59.6 |
| Room | 214 | 38 | (room centre, floor y + 0.55) | 0.86 × (half the room's diagonal + 0.7) (phone 0.80) | 17.5 | 34.2 |

Distance = radius / sin(half-angle), using the smaller of the free area's vertical and horizontal half-angles
(`fitDist` in the kit). "Stack diagonal" is `hypot(half plan diagonal + 1.5, stack height / 2)`; for the sample that
is a 9.8 high stack and a 9.2 by 7.6 plan. Azimuth 222 is chosen for the showroom so the TV wall and the bed wall
are tall back walls; a scanned house starts at the azimuth that puts its two longest outside walls at the back.

Orbit: drag turns (0.32 degrees per px across, 0.22 up and down, elevation kept between 18 and 78). Wheel and pinch
zoom between 6 m and 1.6 × the fitted distance. A drag under 4 px is a tap. Tap a room at house level to go to its
floor, at floor level to go into the room. Escape, the back links, or a tap on empty ground go up one level.

### Light rig

| Light | Type | Value |
|---|---|---|
| Moon | Directional, the only one that casts while things move | from azimuth 248, elevation 40; `#9db8ff`; intensity 0.7; shadow map 2048, orthographic box sized to the house's bounding sphere, bias -0.0015, normalBias 0.08, `PCFSoftShadowMap` |
| Sky | Hemisphere | sky `#4560c4`, ground `#3a3340`; intensity 0.34 while moving, 0.10 while settling |
| Lamp | Point, no shadow, decay 2 | `#ffb056`, 9 cd × the lamp's power, distance 7.5. Power: floor lamp and pendant 1.0, mirror light 0.8, table lamp 0.7, bedside 0.55, a small coloured desk lamp 0.4 |
| Screen | Point, no shadow, decay 2 | TV `#ff7a6a` at 2.6 cd, laptop `#ff8a2a` at 2.6 × 0.35; distance 6; placed 0.12 in front of the screen |
| TV glow | Point, no shadow | `#ff3f86`, 7 cd, distance 5, 0.12 above the top edge of the TV, in the TV's plane |

Lamp colours in the showroom: warm `#ffb056` everywhere, kids' desk lamp `#4f9bff`, study desk lamp `#ff9a3c`,
bathroom mirror light `#d6e8ff`. Every furnished room has at least one source. The sample showroom has 15 sources.
Exposure 1.45, AgX tone mapping, sRGB output.

### The settle renderer: how it looks baked without a bake

The owner's reference room is baked in Blender. Ours is built from a scan and the furniture moves, so the softness
is made live, in two modes that share one pipeline (`frame()` in the kit).

1. **While anything moves** (orbit, camera travel, a drag, a piece landing): one frame per display frame into a
   half-float target with 4x MSAA. Moon with shadow, hemisphere at 0.34, every lamp and screen as an unshadowed
   point light. Then a full-screen pass tone maps it to the screen.
2. **When everything stops**: 96 samples, 3 per display frame, each into a half-float target without MSAA and
   blended into an accumulation target with weight `1 / (n + 1)`. In each sample exactly one light casts a shadow:
   - sample 4k: the **moon**, jittered inside a 3 degree disc, intensity × 4;
   - sample 4k + 2: one **direction of sky**, cosine-weighted over the hemisphere (never below 8 degrees),
     `#4560c4`, intensity 0.5 × 4. Averaged, this is sky light with real occlusion;
   - odd samples: **one lamp or screen**, in turn, as a shadowed spot light at its real position (jittered ±0.05 m),
     aimed down for lamps and out of the screen for screens: lamps 22 cd × power with a 76 degree half-angle, screens
     7 cd with 62, penumbra 1, decay 2, distance × 1.6, shadow map 1024, bias -0.0015, normalBias 0.02. Its intensity
     is multiplied by 96 / (the number of samples that source gets). Meanwhile every point light stays on at 30
     percent (screens 35) so the walls above the lamp keep their glow.
   The camera is jittered by up to half a pixel per sample, which is the anti-aliasing. The picture on screen is
   `mix(moving frame, accumulation, smoothstep((n - 4) / 14))`, so the settled image develops out of the moving one
   with no cut. After the last sample nothing is drawn until something changes.
3. **Finish pass** (same shader, both modes): bloom from the target's own mip chain (levels 2 to 6, four taps each,
   threshold 0.9, strength 0.9 × 0.2), vignette 0.30, grain 0.035, then tone mapping and colour space.
4. **While a piece is dragged** it stays in mode 1: its shadow is the moon's only, its lamp (if it is a lamp) moves
   with it as a point light, which is the nice part. On release it lands, then the house settles in about half a
   second. A swap, a wall recolour and a lamp dimming all end in a settle.
5. **Only what is visible** takes part: floors that have lifted away do not cast, and their lamps are skipped.

**What it costs** (measured in this session on this Mac, Apple M5 Pro, headless Chrome with Metal, stand-in furniture):

| Measure | Budget (`perf`) | Measured |
|---|---|---|
| Frames drawn when nothing moves | 0 | 0 in one idle second |
| Draw calls, whole house | under 450 | 97 (floor view 56, room view 44) |
| Frame while orbiting | under 8.3 ms | House 1.1 ms at 1440x900 and 4.1 ms at 2880x1800; floor view 1.2 and 3.5; room view 1.1 and 3.7 (40 frames back to back, then a pixel read, middle of three runs) |
| Settle | no budget | 96 samples in 33 frames, 0.55 s; every frame held 60 Hz |
| First house on screen, local | under 1.5 s | 0.72 s to the settled picture, with stand-ins. Not measured with GLB models |
| Triangles | none | 95,628 |

The phone figure (0.9 to 1.3 ms at 390x844 at 3x) was emulated on the same desktop GPU and says nothing about a phone. On
a phone use 48 samples at 2 per frame, a 1024 moon map, and drop bloom levels 5 and 6. If the frame budget is
missed, cut in this order: samples to 64, MSAA to 2x, point lights limited to the visible floor.

The moon's shadow map is redrawn every moving frame in the variant. In the app redraw it only when a caster moved
(the camera turning does not count).

### Real GLB models: how to light and material them

- Scale to the catalog's `w`, `d`, `h`; front faces +Z; origin on the floor at the centre. One merged mesh per piece
  where the model has one material, never more than three draw calls a piece. `castShadow` and `receiveShadow` on.
- Keep each model's base colour texture (sRGB, mipmaps, anisotropy 4). Drop normal and occlusion maps: the settle
  pass does that work and they cost memory.
- There is no environment map, so metal turns black. Set `metalness = min(metalness, 0.3)` and
  `roughness = clamp(roughness, 0.45, 1)`; glazed ceramics and appliances may go down to 0.30.
- Keep albedo out of the extremes so lamps have something to light: clamp base colour to the range 0.04 to 0.85
  (linear). A pure white model will blow out under a 9 cd lamp at 0.5 m.
- Lamps (`type: lamp`): add the point light at 88 percent of the model's height and make the shade glow. Use a
  material whose name contains `shade`, `bulb` or `light`; if there is none, add the stand-in shade from the kit
  (`FURN.lamp`) scaled to the top quarter of the model. TVs: an unlit quad 2 mm in front of the screen with the
  drawn frame from `theme.js`, plus the two screen lights.
- Rugs do not cast shadows. Plants must have real leaves; a green blob reads as a toy under a low light.
- Showroom curation: tall pieces (over 1.4 m) stand against the two back walls for the default azimuth. The scan is
  never rearranged this way; only the showroom house is.

## 5. Motion

One dialect. All values in ms. Camera moves and scene moves use the same curves as CSS (`bezier()` in the kit).

| Moment | What moves | Duration and curve |
|---|---|---|
| Hover a room in the list | that room's lights to 100 percent, the rest to 40 | 220, glide; back on leave |
| Go into a floor | camera travels; floors above rise 11 m (each higher one 12 percent more) and leave the frame; strings hide at once | 900, glide. Then they stop being drawn |
| Go into a room | camera travels; other rooms' lights to 16 percent, shades to 37 percent | 900, glide |
| Back | the same in reverse; lids come down | 900, glide |
| Walls follow the camera | wall tops to new heights | 250, glide, after the turn ends |
| Pick up a piece | rises 0.08 m; its footprint shows on the floor as a soft cream ring | 160, glide |
| Drag | follows the pointer on the floor plane, one frame behind at most | none |
| Refused spot | the ring turns `--no`; the piece does not enter; on release it travels back | 220, glide |
| Land | drops 0.08 m, squash `scale(1.06, 0.94, 1.06)` at contact, back to 1 | 360 pop, then 220 snap |
| Swap in place | old piece sinks 0.1 m and scales to 0.9 while fading (160, glide); new piece drops from 0.35 m (360, pop) with the landing squash; its lamp, if any, comes up from 0 (600, glide) | total about 760 |
| A piece is new | cream ring under it turns amber and fades | 900, glide, once |
| First open | rooms light one after another, top floor first, 90 apart, each 600 glide, starting 200 after the first frame | about 1,500, once per visit |
| Ask, waiting | the room's lamps fall to 35 percent (500, glide) then breathe between 35 and 50 percent, 2,400 a cycle, until the answer or the 45 s limit | ends with the answer |
| Ask, changes land | one change every 700; each is a swap as above with its sentence appearing in the list (360, pop, 40 stagger) | |
| Ask, done | lamps return to 100 (600, glide); camera eases back to the room view | 600 |
| Total changes | old number slides up and out, new one in | 220, glide |

The variant page has the first four rows working (hover, floor, room, back). The wall tween and everything from
"Pick up a piece" down are specified here and not built yet.

Reduced motion: camera and scene changes take 1 ms, the house simply settles; waiting shows a still dimmed room and
the text steps. The build sequence is replaced by a 220 ms fade to the finished house.

## 6. Checklist for the builder

- Port `createHouseView` from `A/house-kit.js`: `wallGeometry`, `floorGeometry`, the textures, the light plan
  (`planSettle`, `lightsLive`, `lightsSample`), `frame()`, the finish shader, `go()` and `hint()`.
- Port the tokens in section 2 into the first CSS file. Raw values do not ship.
- Keep `?focus=floor:<n>` and `?focus=room:<name>` so pictures of each state can be shot.
- Add shots for house, floor and room at 1440x900 and 390x844 to `tools/shots.json`, and a `film` entry for
  house → floor → room → back.
- Check against `docs/design/pictures/A-house-1440x900.png`, `A-floor-1440x900.png`, `A-room-1440x900.png` and the
  three phone pictures beside them. Same framing, same light, same panel.
- Check the travel against `docs/design/pictures/A-travel-strip.jpg`: twenty frames, read left to right, of house →
  floor → room → back → back, filmed from the variant. The floor above lifts out like a lid, the other rooms' lamps
  drop, the title in the rail changes with the camera.
- To open the variant: from the repo root run `python3 -m http.server 8931`, then open
  `http://localhost:8931/.design/variants/direction/A/index.html`. It needs the repo root because it loads
  `web/core.js`, `web/sample-scan.json` and `node_modules/three`. Add `?bare` for the house without the panel.
