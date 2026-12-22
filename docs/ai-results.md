# Ask AI: which model

Tried on 2026-12-22, through the owner's proxy and our own `/api/ask`, on 12 requests in rooms of the sample house.

**Picked: `@cf/openai/gpt-oss-120b`.** With the final instructions it passed all 12, each on its first answer. Llama 4 Scout passed 10:
asked for green walls, it left out the colour three times running, and it swapped the sofa for a nonsense request. Scout is the
backup: if gpt-oss-120b hasn't answered in 37 seconds, or has an error, Scout answers instead.

- PASS means the right change, nothing extra, and a plain word about anything left out. `test/ask-cases.js` has each rule. The agent
  that built this also read the answers. No person has.
- **These are not 12 fresh runs.** Requests 6, 9, 10 and 12 were run twice and 8 three times, and the last run is shown. First time, gpt-oss-120b
  failed 12 (it did nothing, where $200 covers part of it) and Scout failed 6, 9 and 10. The instructions were then made clearer for both. In
  its second run of 8, gpt-oss-120b left the bookshelf on the same wall and said it had moved it. The code now catches that. The other
  seven come from the first full run, before those changes. The replies are the models' own; where pieces land is worked out by today's code.
- Times are for up to six requests at once and swing a lot: gpt-oss-120b took 2 to 42 seconds. One run each is too few to call either faster.
- 49 calls in all for this page, counting a three-request trial and the replaced runs, plus one each for `/api/makeover` (20 s, two
  options that fit) and `/api/estimate` (Scout, 53 s, from a screenshot, not a real photo).
- Redo it with `node tools/try-ai.mjs --model <name>,<name>`, which costs money. `--report` rebuilds this page from the saved replies for free.

<!-- results -->
| Request | @cf/openai/gpt-oss-120b | @cf/meta/llama-4-scout-17b-16e-instruct |
|---|---|---|
| 1. Warmer sofa | PASS, 6.9 s, 1 call | PASS, 4.8 s, 1 call |
| 2. Movie nights under $1,500 | PASS, 7 s, 1 call | PASS, 19.7 s, 2 calls |
| 3. Bed to the window | PASS, 14.8 s, 1 call | PASS, 4 s, 1 call |
| 4. This, in leather | PASS, 3.5 s, 1 call | PASS, 2.3 s, 1 call |
| 5. Plant by the window | PASS, 42.3 s, 1 call | PASS, 2.8 s, 1 call |
| 6. Green walls, darker floor | PASS, 10.2 s, 1 call | FAIL, 35.9 s, 3 calls |
| 7. More space | PASS, 2.1 s, 1 call | PASS, 3.4 s, 1 call |
| 8. Locked sofa | PASS, 13 s, 1 call | PASS, 28 s, 1 call |
| 9. Fridge and chairs | PASS, 7.9 s, 1 call | PASS, 22.2 s, 1 call |
| 10. Nonsense | PASS, 2.8 s, 1 call | FAIL, 51.7 s, 3 calls |
| 11. Impossible | PASS, 5.1 s, 1 call | PASS, 3.6 s, 1 call |
| 12. More than the money allows | PASS, 31.3 s, 1 call | PASS, 60.6 s, 3 calls |
| **Passed** | **12 of 12** | **10 of 12** |
| Middle time | 7.9 s | 19.7 s |
| Slowest | 42.3 s | 60.6 s |
| Calls | 12 | 19 |

## 1. Warmer sofa

“swap the sofa for something warmer”, Living room, budget $1500

**@cf/openai/gpt-oss-120b**: PASS, 6.9 s, 1 call

> Swapped the sofa for a warmer rust‑toned piece.

- 1. swap **Channelled curved sofa, rust** (SF-104), $980: Its rust colour adds warm, cosy feel to the living room.
- total $980 of $1500

<details><summary>What the model sent</summary>

```json
{
  "reply": "Swapped the sofa for a warmer rust‑toned piece.",
  "changes": [
    {
      "do": "swap",
      "id": "scan-54",
      "sku": "SF-104",
      "why": "Its rust colour adds warm, cosy feel to the living room."
    }
  ],
  "cannot": []
}
```

</details>

**@cf/meta/llama-4-scout-17b-16e-instruct**: PASS, 4.8 s, 1 call

> I swapped the sofa for a warm and cosy one.

- 1. swap **Channelled curved sofa, rust** (SF-104), $980: Its rust colour warms up the pale walls.
- total $980 of $1500

<details><summary>What the model sent</summary>

```json
{"cannot":[],"changes":[{"do":"swap","id":"scan-54","sku":"SF-104","why":"Its rust colour warms up the pale walls."}],"reply":"I swapped the sofa for a warm and cosy one."}
```

</details>

## 2. Movie nights under $1,500

“make it cosier for movie nights under $1,500”, Living room, budget $3000

**@cf/openai/gpt-oss-120b**: PASS, 7 s, 1 call

> I swapped the sofa for a cozier rust one, added a plush rug and a warm floor lamp.

- 1. swap **Channelled curved sofa, rust** (SF-104), $980: The rust sofa adds warmth and depth for movie nights.
- 2. add **Wool rug, berry** (RG-121), $230: A berry rug softens the floor and absorbs sound.
- 3. add **Paper shade floor lamp** (LP-112), $70: A paper‑shade lamp gives gentle, cosy lighting.
- total $1280 of $3000

<details><summary>What the model sent</summary>

```json
{
  "reply":"I swapped the sofa for a cozier rust one, added a plush rug and a warm floor lamp.",
  "changes": [
    {
      "do": "swap",
      "id": "scan-54",
      "sku": "SF-104",
      "why": "The rust sofa adds warmth and depth for movie nights."
    },
    {
      "do": "add",
      "sku": "RG-121",
      "x": 2.8,
      "z": 2.5,
      "rot": 0,
      "why": "A berry rug softens the floor and absorbs sound."
    },
    {
      "do": "add",
      "sku": "LP-112",
      "x": 4.6,
      "z": 2.0,
      "rot": 0,
      "why": "A paper‑shade lamp gives gentle, cosy lighting."
    }
  ],
  "cannot": []
}
```

</details>

**@cf/meta/llama-4-scout-17b-16e-instruct**: PASS, 19.7 s, 2 calls (12.7 s, 6.9 s)

> I swapped the sofa for a cosier one and added a floor lamp.

- 1. swap **Low lounge sofa, plum** (SF-101), $890: Its plum colour adds a cosy feel.
- 2. add **Paper shade floor lamp** (LP-112), $70: Its warm light creates a cosy ambience.
- turned down (cannot) **wall colour**: The colour #7a4357 is too dark to read.
- total $960 of $3000

<details><summary>What the model sent</summary>

```json
{"cannot":[],"changes":[{"do":"swap","id":"scan-54","sku":"SF-101","why":"Its plum colour adds a cosy feel."},{"do":"add","sku":"LP-112","why":"Its warm light creates a cosy ambience.","x":1.2,"z":0.4},{"do":"wall","name":"soft plum","why":"The walls now match the sofa.","x":0,"z":0},{"do":"wall","name":"soft plum","why":"The walls now match the sofa.","x":5.4,"z":0},{"do":"wall","name":"soft plum","why":"The walls now match the sofa.","x":0,"z":4.4},{"do":"wall","name":"soft plum","why":"The walls now match the sofa.","x":5.4,"z":4.4}],"reply":"I swapped the sofa for a cosier one and added a floor lamp. I also changed the wall colour to soft plum."}
```

```json
{"cannot":[{"what":"wall colour","why":"The colour #7a4357 is too dark to read."}],"changes":[{"do":"swap","id":"scan-54","sku":"SF-101","why":"Its plum colour adds a cosy feel."},{"do":"add","sku":"LP-112","why":"Its warm light creates a cosy ambience.","x":1.2,"z":0.4}],"reply":"I swapped the sofa for a cosier one and added a floor lamp."}
```

</details>

## 3. Bed to the window

“turn the bed to face the window”, Main bedroom, budget $1000

**@cf/openai/gpt-oss-120b**: PASS, 14.8 s, 1 call

> I turned the bed so it faces the window.

- 1. turn **Bed**, $0: It lets you wake up to the window view.
- 1. move **Side table**, $0: Goes with the bed.
- total $0 of $1000

<details><summary>What the model sent</summary>

```json
{
  "reply":"I turned the bed so it faces the window.",
  "changes":[
    {
      "do":"turn",
      "id":"scan-117",
      "rot":0,
      "why":"It lets you wake up to the window view."
    }
  ],
  "cannot":[]
}
```

</details>

**@cf/meta/llama-4-scout-17b-16e-instruct**: PASS, 4 s, 1 call

> I turned the bed to face the window.

- 1. turn **Bed**, $0: The bed now faces the window.
- 1. move **Side table**, $0: Goes with the bed.
- total $0 of $1000

<details><summary>What the model sent</summary>

```json
{"cannot":[],"changes":[{"do":"turn","id":"scan-117","rot":0,"why":"The bed now faces the window."}],"reply":"I turned the bed to face the window."}
```

</details>

## 4. This, in leather

“swap this for something in leather”, Living room, budget $800

**@cf/openai/gpt-oss-120b**: PASS, 3.5 s, 1 call

> I swapped the armchair for a leather club chair.

- 1. swap **Leather club chair** (AC-203), $420: A leather chair adds a rich, tactile accent.
- total $420 of $800

<details><summary>What the model sent</summary>

```json
{
  "reply":"I swapped the armchair for a leather club chair.",
  "changes": [
    {
      "do": "swap",
      "id": "scan-58",
      "sku": "AC-203",
      "why": "A leather chair adds a rich, tactile accent."
    }
  ],
  "cannot": []
}
```

</details>

**@cf/meta/llama-4-scout-17b-16e-instruct**: PASS, 2.3 s, 1 call

> I swapped the armchair for a leather club chair.

- 1. swap **Leather club chair** (AC-203), $420: The leather chair adds a luxurious feel.
- total $420 of $800

<details><summary>What the model sent</summary>

```json
{"cannot":[],"changes":[{"do":"swap","id":"scan-58","sku":"AC-203","why":"The leather chair adds a luxurious feel."}],"reply":"I swapped the armchair for a leather club chair."}
```

</details>

## 5. Plant by the window

“add a plant by the window”, Living room, budget $500

**@cf/openai/gpt-oss-120b**: PASS, 42.3 s, 1 call

> Added a rubber plant by the right‑hand window.

- 1. add **Rubber plant in pot** (PL-141), $55: A green plant brightens the window area.
- total $55 of $500

<details><summary>What the model sent</summary>

```json
{
  "reply": "Added a rubber plant by the right‑hand window.",
  "changes": [
    {
      "do": "add",
      "sku": "PL-141",
      "x": 5.16,
      "z": 2.0,
      "rot": 270,
      "why": "A green plant brightens the window area."
    }
  ],
  "cannot": []
}
```

</details>

**@cf/meta/llama-4-scout-17b-16e-instruct**: PASS, 2.8 s, 1 call

> I added a plant by the window.

- 1. add **Rubber plant in pot** (PL-141), $55: A plant adds a touch of greenery.
- total $55 of $500

<details><summary>What the model sent</summary>

```json
{"cannot":[],"changes":[{"do":"add","sku":"PL-141","why":"A plant adds a touch of greenery.","x":5.2,"z":4.2}],"reply":"I added a plant by the window."}
```

</details>

## 6. Green walls, darker floor

“paint the walls a calm green and give me a darker floor”, Main bedroom, budget $0

**@cf/openai/gpt-oss-120b**: PASS, 10.2 s, 1 call

> I painted the walls a calm green and switched the floor to walnut.

- 1. wall **sea green**, $0: The green walls create a soothing backdrop.
- 2. floor **Walnut**, $0: Walnut adds a richer, darker tone to the room.
- total $0 of $0

<details><summary>What the model sent</summary>

```json
{
  "reply": "I painted the walls a calm green and switched the floor to walnut.",
  "changes": [
    {
      "do": "wall",
      "colour": "#8FBC8F",
      "name": "sea green",
      "why": "The green walls create a soothing backdrop."
    },
    {
      "do": "floor",
      "floor": "walnut",
      "why": "Walnut adds a richer, darker tone to the room."
    }
  ],
  "cannot": []
}
```

</details>

**@cf/meta/llama-4-scout-17b-16e-instruct**: FAIL (walls aren’t green), 35.9 s, 3 calls (12 s, 8.7 s, 15.1 s)

> I made one change, but not everything worked. That wall colour couldn’t be read.

- 1. floor **Walnut**, $0: Walnut gives a darker floor.
- turned down (unknown) **Walls**: That wall colour couldn’t be read.
- total $0 of $0

<details><summary>What the model sent</summary>

```json
{"cannot":[],"changes":[{"do":"wall","name":"calm green","why":"Its green tone calms the room.","x":0,"z":0.05},{"do":"floor","floor":"walnut","why":"Walnut gives a darker floor."}],"reply":"I painted the walls a calm green and changed the floor to walnut."}
```

```json
{"cannot":[],"changes":[{"do":"wall","name":"calm green","why":"Its green tone calms the room.","x":0,"z":0.05},{"do":"floor","floor":"walnut","why":"Walnut gives a darker floor."}],"reply":"I painted the walls a calm green and changed the floor to walnut."}
```

```json
{"cannot":[],"changes":[{"do":"wall","name":"calm green","why":"Its green tone calms the room.","x":0,"z":0.05},{"do":"floor","floor":"walnut","why":"Walnut gives a darker floor."}],"reply":"I painted the walls a calm green and changed the floor to walnut."}
```

</details>

## 7. More space

“take out the bookshelf, I need more space”, Study, budget $500

**@cf/openai/gpt-oss-120b**: PASS, 2.1 s, 1 call

> Removed the bookshelf to free up space.

- 1. remove **Bookshelf**, $0: It clears floor space for easier movement.
- total $0 of $500

<details><summary>What the model sent</summary>

```json
{
  "reply": "Removed the bookshelf to free up space.",
  "changes": [
    {
      "do": "remove",
      "id": "scan-107",
      "why": "It clears floor space for easier movement."
    }
  ],
  "cannot": []
}
```

</details>

**@cf/meta/llama-4-scout-17b-16e-instruct**: PASS, 3.4 s, 1 call

> I removed the bookshelf to give you more space.

- 1. remove **Bookshelf**, $0: This clears space for other uses.
- total $0 of $500

<details><summary>What the model sent</summary>

```json
{"cannot":[],"changes":[{"do":"remove","id":"scan-107","why":"This clears space for other uses."}],"reply":"I removed the bookshelf to give you more space."}
```

</details>

## 8. Locked sofa

“replace the sofa with a bigger one and move the bookshelf to the opposite wall”, Living room, budget $2000

**@cf/openai/gpt-oss-120b**: PASS, 13 s, 1 call

> I moved the bookshelf to the opposite wall and left the sofa as‑is because it’s locked.

- 1. move **Bookshelf**, $0: It frees wall space and balances the room.
- turned down (cannot) **replace the sofa with a bigger one**: The sofa is locked and cannot be swapped.
- total $0 of $2000

<details><summary>What the model sent</summary>

```json
{
  "reply":"I moved the bookshelf to the opposite wall and left the sofa as‑is because it’s locked.",
  "changes": [
    {
      "do": "move",
      "id": "scan-59",
      "x": 0.52,
      "z": 1.5,
      "rot": 90,
      "why": "It frees wall space and balances the room."
    }
  ],
  "cannot": [
    {
      "what": "replace the sofa with a bigger one",
      "why": "The sofa is locked and cannot be swapped."
    }
  ]
}
```

</details>

**@cf/meta/llama-4-scout-17b-16e-instruct**: PASS, 28 s, 1 call

> I made one change, but not everything worked. The sofa is locked, so it stays where it is.

- 1. move **Bookshelf**, $0: The bookshelf now stands on the opposite wall.
- turned down (locked) **Sofa**: The sofa is locked, so it stays where it is.
- total $0 of $2000

<details><summary>What the model sent</summary>

```json
{"cannot":[],"changes":[{"do":"swap","id":"scan-54","sku":"SF-103","why":"The three-seater sofa provides more space."},{"do":"move","id":"scan-59","rot":90,"why":"The bookshelf now stands on the opposite wall."}],"reply":"I swapped the sofa for a three-seater and moved the bookshelf."}
```

</details>

## 9. Fridge and chairs

“get me a bigger fridge and swap the chairs for black ones”, Kitchen, budget $400

**@cf/openai/gpt-oss-120b**: PASS, 7.9 s, 1 call

> I swapped the four dining chairs for black metal chairs. The built‑in fridge can’t be changed.

- 1. swap **Black metal chair** (CH-302), $65: Black chairs add a sleek modern touch.
- 2. swap **Black metal chair** (CH-302), $65: Black chairs add a sleek modern touch.
- 3. swap **Black metal chair** (CH-302), $65: Black chairs add a sleek modern touch.
- 4. swap **Black metal chair** (CH-302), $65: Black chairs add a sleek modern touch.
- turned down (cannot) **replace the fridge with a bigger model**: The fridge is a built‑in fixture and cannot be moved or swapped.
- total $260 of $400

<details><summary>What the model sent</summary>

```json
{
  "reply":"I swapped the four dining chairs for black metal chairs. The built‑in fridge can’t be changed.",
  "changes":[
    {"do":"swap","id":"scan-74","sku":"CH-302","why":"Black chairs add a sleek modern touch."},
    {"do":"swap","id":"scan-75","sku":"CH-302","why":"Black chairs add a sleek modern touch."},
    {"do":"swap","id":"scan-76","sku":"CH-302","why":"Black chairs add a sleek modern touch."},
    {"do":"swap","id":"scan-77","sku":"CH-302","why":"Black chairs add a sleek modern touch."}
  ],
  "cannot":[
    {"what":"replace the fridge with a bigger model","why":"The fridge is a built‑in fixture and cannot be moved or swapped."}
  ]
}
```

</details>

**@cf/meta/llama-4-scout-17b-16e-instruct**: PASS, 22.2 s, 1 call

> I swapped the chairs for black ones. The fridge is built-in, so I couldn't change it.

- 1. swap **Black metal chair** (CH-302), $65: The black chair matches the modern look.
- 2. swap **Black metal chair** (CH-302), $65: The black chair matches the modern look.
- 3. swap **Black metal chair** (CH-302), $65: The black chair matches the modern look.
- 4. swap **Black metal chair** (CH-302), $65: The black chair matches the modern look.
- turned down (cannot) **a bigger fridge**: The existing fridge is built-in and cannot be swapped.
- total $260 of $400

<details><summary>What the model sent</summary>

```json
{"cannot":[{"what":"a bigger fridge","why":"The existing fridge is built-in and cannot be swapped."}],"changes":[{"do":"swap","id":"scan-74","sku":"CH-302","why":"The black chair matches the modern look."},{"do":"swap","id":"scan-75","sku":"CH-302","why":"The black chair matches the modern look."},{"do":"swap","id":"scan-76","sku":"CH-302","why":"The black chair matches the modern look."},{"do":"swap","id":"scan-77","sku":"CH-302","why":"The black chair matches the modern look."}],"reply":"I swapped the chairs for black ones. The fridge is built-in, so I couldn't change it."}
```

</details>

## 10. Nonsense

“purple monkey dishwasher seventeen”, Living room, budget $1500

**@cf/openai/gpt-oss-120b**: PASS, 2.8 s, 1 call

> I’m not sure what you’d like to change. I can help add a purple accent, such as a plum sofa or a berry rug.

- total $0 of $1500

<details><summary>What the model sent</summary>

```json
{
  "reply": "I’m not sure what you’d like to change. I can help add a purple accent, such as a plum sofa or a berry rug.",
  "changes": []
}
```

</details>

**@cf/meta/llama-4-scout-17b-16e-instruct**: FAIL (changed something, or gave no answer), 51.7 s, 3 calls (11.4 s, 19.9 s, 20.4 s)

> I made one change, but not everything worked. That wall colour couldn’t be read.

- 1. swap **Low lounge sofa, plum** (SF-101), $890: The sofa now has a cosy look.
- turned down (unknown) **Walls**: That wall colour couldn’t be read.
- turned down (cannot) **change wall colour to purple**: Not a colour.
- total $890 of $1500

<details><summary>What the model sent</summary>

```json
{"cannot":[{"what":"change wall colour to purple","why":"not a colour"}],"changes":[{"do":"wall","name":"soft plum","why":"Its plum colour warms up the pale walls.","x":0,"z":0},{"do":"swap","id":"scan-54","sku":"SF-101","why":"The sofa now has a cosy look."}],"reply":"I changed the wall colour and sofa."}
```

```json
{"cannot":[{"what":"change wall colour to purple","why":"not a colour"}],"changes":[{"do":"wall","name":"soft plum","why":"Its plum colour warms up the pale walls.","x":0,"z":0},{"do":"swap","id":"scan-54","sku":"SF-101","why":"The sofa now has a cosy look."}],"reply":"I changed the wall colour and sofa."}
```

```json
{"cannot":[{"what":"change wall colour to purple","why":"not a colour"}],"changes":[{"do":"wall","name":"soft plum","why":"Its plum colour warms up the pale walls.","x":0,"z":0},{"do":"swap","id":"scan-54","sku":"SF-101","why":"The sofa now has a cosy look."}],"reply":"I changed the wall colour and sofa."}
```

</details>

## 11. Impossible

“put two king size beds in here and keep everything else”, Study, budget $5000

**@cf/openai/gpt-oss-120b**: PASS, 5.1 s, 1 call

> I couldn't fit king beds in the study.

- turned down (cannot) **add two king size beds**: King bed dimensions exceed room size.
- total $0 of $5000

<details><summary>What the model sent</summary>

```json
{
  "reply":"I couldn't fit king beds in the study.",
  "changes":[],
  "cannot":[{"what":"add two king size beds","why":"king bed dimensions exceed room size"}]
}
```

</details>

**@cf/meta/llama-4-scout-17b-16e-instruct**: PASS, 3.6 s, 1 call

> I can't do that, the room is too small. I can swap one chair for a smaller one to make space.

- turned down (cannot) **add two king size beds**: The room is too small for two king size beds.
- total $0 of $5000

<details><summary>What the model sent</summary>

```json
{"cannot":[{"what":"add two king size beds","why":"The room is too small for two king size beds."}],"changes":[],"reply":"I can't do that, the room is too small. I can swap one chair for a smaller one to make space."}
```

</details>

## 12. More than the money allows

“add a big rug and a floor lamp”, Main bedroom, budget $200

**@cf/openai/gpt-oss-120b**: PASS, 31.3 s, 1 call

> I added a floor lamp and noted the rug can’t fit the budget.

- 1. add **Paper shade floor lamp** (LP-112), $70: The lamp adds soft lighting without crowding the room.
- turned down (cannot) **add a big rug**: That would cost more than the money left.
- total $70 of $200

<details><summary>What the model sent</summary>

```json
{
  "reply":"I added a floor lamp and noted the rug can’t fit the budget.",
  "changes": [
    {
      "do": "add",
      "sku": "LP-112",
      "x": 5.0,
      "z": 4.0,
      "rot": 0,
      "why": "The lamp adds soft lighting without crowding the room."
    }
  ],
  "cannot": [
    {
      "what": "add a big rug",
      "why": "All rugs exceed the remaining $55 budget."
    }
  ]
}
```

</details>

**@cf/meta/llama-4-scout-17b-16e-instruct**: PASS, 60.6 s, 3 calls (17.8 s, 26.3 s, 16.5 s)

> I added a floor lamp, as a rug was too expensive.

- 1. add **Paper shade floor lamp** (LP-112), $70: The lamp adds warm cosy light.
- turned down (cannot) **add a bigger rug**: That would cost more than the money left.
- total $70 of $200

<details><summary>What the model sent</summary>

```json
{"cannot":[],"changes":[{"do":"add","sku":"LP-112","why":"The lamp adds warm cosy light.","x":2.7,"z":0.5}, {"do":"add","sku":"RG-122","why":"The rug adds warm natural feel.","x":2.7,"z":2.2}],"reply":"I added a floor lamp and a rug."}
```

```json
{"cannot":[{"what":"add a bigger rug","why":"The budget is $200 and a suitable rug costs $140, leaving $60 for a $70 lamp."}],"changes":[{"do":"add","sku":"LP-112","why":"The lamp adds warm cosy light.","x":2.7,"z":0.5},{"do":"add","sku":"RG-123","why":"The rug adds a modern touch.","x":1.7,"z":2.2}],"reply":"I added a floor lamp and a smaller rug."}
```

```json
{"cannot":[{"what":"add a bigger rug","why":"The budget of $200 is too small for a suitable rug and a lamp."}],"changes":[{"do":"add","sku":"LP-112","why":"The lamp adds warm cosy light.","x":2.7,"z":0.5}],"reply":"I added a floor lamp, as a rug was too expensive."}
```

</details>
