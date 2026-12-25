# Automated accessibility checks

On 24 December 2026, `npm run test:accessibility` checked the local app with axe-core 4.10.3 and headless Chrome 159. It opened the landing page, showroom, Ask panel, product-link panel, Share dialog, view-link replacement confirmation and the measured-room door form at desktop (1440 × 900) and phone (390 × 844) viewport sizes, with reduced motion on and off: 28 combinations. The phone size is a desktop-browser emulation, not a real device.

There were **zero automatically detected violations** among the WCAG 2.0 and 2.1 A/AA rules run. An additional check found no missing `aria-controls` targets in these states. For Ask, the product-link panel and Share, keyboard Enter opened the panel with focus inside and Escape closed it and returned focus; Share used a simulated successful clipboard write; replacement confirmation moved focus to Cancel. Axe marked color contrast for manual review throughout, and ARIA attribute values for manual review in the showroom states; the extra target check does not settle the whole ARIA rule. These results are not a WCAG conformance claim. Screen-reader operation, keyboard journeys beyond existing browser tests, actual phone accessibility, and the contrast of text over the animated and translucent backgrounds still need human review.

The check runs a local web server, blocks outside browser requests, and uses the project's Convex stand-in. Shop pages, speech, the AI and the real hosted backend were not tested. It opens `landing.html` directly because the app's bare address skips its landing page when it detects browser automation.

To repeat, install the development dependencies, make Google Chrome available, then run:

```sh
npm run test:accessibility
```

The command lists violations and axe's incomplete rules for each state and fails if it finds a violation, a missing `aria-controls` target, or a failed keyboard focus check. `npm run test:accessibility -- --only share` runs only the Share states. A clean run does not remove the manual checks above.
