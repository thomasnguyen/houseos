# Automated accessibility checks

On 25 December 2026, `npm run test:accessibility` checked nine local screens with axe-core 4.10.3 and headless Chrome, at 1440 × 900, 390 × 844 and 320 × 640, with reduced motion on and off: 54 states. It found **no violation** of the WCAG 2.0, 2.1 and 2.2 A and AA rules or of axe's best practices, no missing `aria-controls` target, and no page wider than its window. The narrow sizes are a desktop browser's emulation, not a phone.

What it led to: the showroom had no page regions for a screen reader to jump between, and now has; and the link and Ask boxes showed focus only as a slightly lighter shade, and now have a ring.

`npm run test:keyboard` plays the main journey with a keyboard alone at two sizes: reach "Try a sofa", paste a link, get the answer in a live region, keep the sofa, undo it. Every stop has a name and a visible focus.

**Not checked:** nobody has used the app with a screen reader yet. Axe asks for a person's eye on text contrast over the lit, moving house, and on some ARIA values. This is not a claim of WCAG conformance.

Both checks run a local server with the project's Convex stand-in; shops, speech, the AI and the live backend are not asked. They need Google Chrome. `-- --only share` limits the first to matching screens.
