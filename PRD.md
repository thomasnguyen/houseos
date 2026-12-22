# House makeover app: hackathon PRD

Updated 2026-12-22

## Summary

Scan a whole house with your phone, see every floor as a plan and a stacked 3D model, then ask for a makeover that uses furniture you can actually buy.

The hackathon build covers a house with several rooms and floors, end to end. The moment to land on stage: someone says "make this house cosier for movie nights, under $5,000", and rooms across the stacked 3D house change together, using real catalog pieces that fit.

The phone measures the house, Claude decides the design, and a standard 3D engine draws it.

## Problem and user

People buy furniture without knowing whether it fits the room or suits what they own. The first user has just moved, or is redoing several rooms on one budget. They want to keep some pieces, replace others and see how the rooms work together before paying.

For the catalog owner, every makeover ends in a list of products, grouped by room and already checked against the customer's real house.

## Demo (three minutes, real house)

1. Play 15 seconds of the scan, going from room to room and up the stairs, then open the saved scan.
2. Show the whole house as stacked floors, then tap one floor and one room.
3. Open that floor's plan with wall lengths.
4. Drag the sofa to another wall. The plan and the 3D view update together.
5. Type "make this house cosier for movie nights, keep my bookshelf, under $5,000".
6. Watch rooms change one by one, with a short reason for each change.
7. Swap the new sofa for another and see the total change.
8. End on the before and after of the whole house, plus the shopping list by room.

## Targets

| Measure | Target |
| --- | --- |
| Two-floor, six-room house scanned | Under 10 minutes |
| Scan finished to house on screen | Under 60 seconds |
| Wall lengths compared with a tape measure | Within 10 cm |
| Rooms on the right floor, next to the right neighbours | All |
| Makeover of one room | Under 45 seconds |
| Makeover of six rooms | Under 2 minutes, with rooms appearing as they finish |
| Overlapping furniture or blocked doors in a proposed layout | None |
| Full demo run without a restart | 5 times in a row |

## Scope

**Must have**

- Scan several rooms in one session, across two or more floors
- Whole house in 3D with stacked floors, and a way to show one floor or one room
- Floor plan for each floor, with dimensions, doors, windows and stairs
- Move and rotate furniture, including from one room to another
- Makeover for one room or the whole house, from a typed request
- One budget shared across the rooms
- Two options to compare
- Swap a piece for a catalog item that fits
- Wall colour and flooring for each room
- Before and after slider
- Shopping list by room, with a total for the house

**If time allows:** resume an interrupted scan, move a room by hand, augmented reality view of a piece, voice requests, photorealistic still.

**Not building:** moving walls, plumbing or electrics; outdoors; checkout; accounts; Android LiDAR. Photos and ordinary video are a rough fallback for a single room.

## Requirements

| Step | What the user can do | Done when | In the proof of concept |
| --- | --- | --- | --- |
| Scan | Scan room after room, redo a bad one, then finish the house | Every room is saved to one house file | Written, not yet run on a device |
| House view | See all floors stacked, then tap a floor or room to focus | Floors line up and no floor hides another | No, one room at a time |
| Floor plan | See each floor from above with measurements, and correct a wrong label | Rooms, doors and stairs are in the right places | One room at a time |
| Rearrange | Drag, rotate, lock and undo, within a room or between rooms | A piece can't go through a wall or onto another piece | Within a room |
| Room makeover | Describe a goal, style and budget for one room | Every option passes the fit check, keeps locked pieces and stays in budget | Yes |
| House makeover | Make one request for the whole house | Rooms share a style, the total stays in budget, and one failed room doesn't stop the rest | Budget split only |
| Swap | Tap a piece and see catalog alternatives | Only items that physically fit are shown, with price and size | Yes |
| Finishes | Change wall colour and flooring for a room | The change shows in 3D and can be undone | Yes |
| Before and after | Slide between the original and the makeover | Both sides use the same camera angle | One room |
| Shopping list | See what's new, what's going and the total | Items are grouped by room and link to the catalog | Yes |

## Technical approach

- **Scan:** Apple RoomPlan on a LiDAR iPhone or iPad, iOS 17 or later. It merges rooms scanned in one unbroken session, including rooms on different floors ([Apple's guide](https://developer.apple.com/documentation/roomplan/scanning-the-rooms-of-a-single-structure)). Safari can't read LiDAR, so a small native app scans and shows the web app.
- **House file:** floors, then rooms, then walls, openings and furniture, in shared coordinates. The format is in `HANDOFF.md`.
- **Claude:** designs one room at a time from the house file, photos and a catalog shortlist, and returns structured changes. It does not measure or render.
- **Fit check:** plain code tests overlaps, doors, walkways and budget. Failures go back to Claude with the reason, up to two retries.
- **Whole-house makeover:** one request per furnished room, three at a time, with a budget share by floor area and the same colour rules. Bathrooms, halls, storage and laundry are left alone. A failed room keeps its layout.
- **Model:** start with Claude Opus 5.6, and compare Claude Fable 5.2 on five test requests.
- **Catalog:** the team's own, with GLB models. Check sizes, orientation and file weight on day 1.

## Build plan: five builders, one week

| Builder | Owns |
| --- | --- |
| 1. Scan | iPhone app, scanning across rooms and floors, resuming after interruptions |
| 2. 3D | Stacked house view, floor and room focus, lighting, speed on phones |
| 3. Editor | Floor plans, moving pieces between rooms, correcting room positions |
| 4. Makeover | Whole-house requests, shared style, budget split, fit check |
| 5. Catalog and demo | Model clean-up, catalog search, shopping list, demo script |

| Day | Working by the end of the day |
| --- | --- |
| 1 | Scanner runs on a phone and saves two rooms. Real catalog models load |
| 2 | Sample house shows as stacked floors. A real two-floor scan opens |
| 3 | Full path works: scan the house, request a makeover, see changed rooms in the house view |
| 4 | Floor plans, moving pieces between rooms, shared budget and style |
| 5 | Before and after for the house, lighting, phone speed. All must-haves done |
| 6 | Test on three different houses, fix bugs, add one stretch goal if stable |
| 7 | No new features. Rehearse, record a backup video, present |

If the day 3 path doesn't work, all five builders fix it before starting day 4.

## Risks

| Risk | Fallback |
| --- | --- |
| Tracking drifts between rooms or on the stairs | Scan slowly with doors open, keep the app in the foreground, let users move a room by hand |
| A call or app switch breaks the scan | Do Not Disturb, and save each room as it finishes |
| Rooms land on the wrong floor | Use height first, then Apple's floor numbers, and let users change it |
| A whole house is slow in 3D on a phone | Combine each piece into one shape, redraw only changed rooms, show one floor while editing |
| House makeover is slow or hits rate limits | Show rooms as they finish, three requests at a time, demo with four rooms |
| Rooms don't look like one house | Same colour rules in every request |
| Catalog models have wrong sizes or are too heavy | Clean 40 to 60 items by hand and demo with only those |
| Scanning or internet fails at the venue | Use a house scanned earlier, a saved makeover and a recorded demo |

## Open questions

- [ ] What format are the catalog's 3D models in, and how large are the files?
- [ ] Does the catalog list dimensions and prices for every item?
- [ ] Which house will be scanned for the demo, and how many floors does it have?
- [ ] Should the budget split follow room size, or should users set it for each room?
- [ ] Who takes each of the five roles?
- [ ] What are the judging criteria, and is code written beforehand allowed?
- [ ] What is the app called?
