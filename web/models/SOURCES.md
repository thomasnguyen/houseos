# Where the models come from

**Shapes.** All 35 pieces were modelled for this project by our own script, `tools/make-models.mjs` (shapes in
`tools/models/pieces.mjs`). No downloaded meshes are in here, so there is nothing to credit. We release them as
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

Why not a ready-made pack: we compared Poly Haven, Kenney and Quaternius first. Poly Haven's furniture is lovely but
nearly all antique, with no modern sofa, bed, floor lamp or rug. The other two are blockier than the look we need.

**Surfaces.** Four CC0 textures from Poly Haven, downloaded 2026-12-22, resized; the wood ones are also turned to grey so
the catalog colour can tint them. Licence for all four: [CC0 1.0](https://polyhaven.com/license).

| File | Source | Made by us from |
| --- | --- | --- |
| `tex/oak.jpg` | https://polyhaven.com/a/oak_veneer_01 | colour map |
| `tex/walnut.jpg` | https://polyhaven.com/a/walnut_veneer | colour map |
| `tex/weave.jpg` | https://polyhaven.com/a/rough_linen | normal map |
| `tex/boucle.jpg` | https://polyhaven.com/a/wool_boucle | normal map |

**Names, sizes and prices** are made up. No real product is copied or for sale.

**What glows.** Lamps and the TV keep the glowing part as its own mesh, always called `glow` (material `glow`, with
`userData.light` set to `lamp` or `screen`). Everything else is under `body`. `catalog.json` gives each one a
`light: { mesh, kind, at, size }`: the centre and size of the glow in the model's own metres, front to +Z. The TV's screen has
UVs from 0 to 1 across its face, so a picture or video texture (`flipY = false`) fits it exactly.

| Model | Glow |
| --- | --- |
| `lp-111.glb` | Opal glass globe |
| `lp-112.glb` | Paper shade |
| `lp-113.glb` | Bulb inside the metal shade, lights downwards |
| `tv-131.glb` | Screen |

| Model | Piece (source: our script, CC0) |
| --- | --- |
| `sf-101.glb` | Low lounge sofa, plum |
| `sf-102.glb` | Slim two-seater, oat |
| `sf-103.glb` | Three-seater, slate |
| `sf-104.glb` | Channelled curved sofa, rust |
| `ac-201.glb` | Shell armchair, mustard |
| `ac-202.glb` | Boucle swivel chair |
| `ac-203.glb` | Leather club chair |
| `ch-301.glb` | Oak dining chair |
| `ch-302.glb` | Black metal chair |
| `ch-303.glb` | Desk chair, grey |
| `ct-401.glb` | Pebble coffee table, walnut |
| `ct-402.glb` | Small oak coffee table |
| `ct-403.glb` | Glass and steel coffee table |
| `dt-501.glb` | Oak table for four |
| `dt-502.glb` | Table for six, walnut |
| `dt-503.glb` | Cafe table for two |
| `dk-601.glb` | Compact desk, ash |
| `dk-602.glb` | Wide desk, black and oak |
| `sh-701.glb` | Tall open shelf, oak |
| `sh-702.glb` | Wide bookcase, black |
| `sb-801.glb` | Low media unit, walnut |
| `sb-802.glb` | White sideboard |
| `bd-901.glb` | Upholstered queen bed |
| `bd-902.glb` | Oak platform bed, full |
| `bd-903.glb` | Curved linen bed, king |
| `ns-951.glb` | Round side table, burgundy |
| `lp-111.glb` | Arc floor lamp |
| `lp-112.glb` | Paper shade floor lamp |
| `lp-113.glb` | Brass reading lamp |
| `rg-121.glb` | Wool rug, berry |
| `rg-122.glb` | Flatweave rug, sand |
| `rg-123.glb` | Striped rug, blue |
| `tv-131.glb` | 55-inch TV |
| `pl-141.glb` | Rubber plant in pot |
| `pl-142.glb` | Small olive tree |
