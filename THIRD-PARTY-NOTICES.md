# Third-party notices

Work by others that is copied into this repository. This file and `web/sound/LICENSE.md` (which goes out with the public copy) say the same.

## Button Sounds (`web/sound/buttons.m4a`)

- **What:** `buttons.m4a`, the press and release sounds of the showroom's buttons. Nothing else we play is a recording.
- **Source:** Button Sounds by Josh W. Comeau, https://buttons.joshwcomeau.com, https://github.com/joshwcomeau/button-sounds
- **Licence:** MIT, reproduced below
- **Downloaded:** 2026-11-26, as lossless 48 kHz WAV files, for another project of ours. The file here is the same one, copied unchanged.

Changed from the originals: each take was cut to 0.35 s with a 12 ms fade, each sound's loudest press set to the same level, mixed to mono and
packed into one file (AAC, 80 kbps, 44.1 kHz). It holds nine sounds: `hi75-soft`, `hi75-space`, `hi75-knob`, `guitar-toggle-on`,
`guitar-toggle-off`, `camera-latch`, `popper-dice`, `popper-empty` and `uhk-medium`. HouseOS plays five: the first two, the two toggles and
`uhk-medium` (the map is in `web/sound.js`).

```
MIT License

Copyright (c) 2026-present Josh Comeau

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

## WorkOS AuthKit (`web/vendor/account.js`)

`@workos-inc/authkit-js` 0.20.5, bundled by `npm run vendor` and otherwise unchanged. https://github.com/workos/authkit-js

```
MIT License

Copyright (c) 2024 WorkOS

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Apple RoomPlan sample scan

`test/apple-home.json` is made from the eleven `capturedRoom.json` files in Apple's sample project
[Merging multiple scans into a single structure](https://developer.apple.com/documentation/roomplan/merging-multiple-scans-into-a-single-structure)
(WWDC23, session 10192), run through our iPhone app's export. It is used in tests only.

Copyright © 2025 Apple Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## The partners' logos

The logos of Convex, Firecrawl, AssemblyAI, Hedra, Sentry, Photon, Supermemory, WorkOS and Revyl (`web/logos`, `docs/readme/logo-*.svg`) belong to those companies. The MIT license of this repository does not cover them. They are here to say what HouseOS is built with; the first five files are the ones on the Build Break site, the others come from each company's own site; Revyl's mark has its name set beside it in our type.
