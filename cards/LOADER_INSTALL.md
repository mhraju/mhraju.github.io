# Card Manager BD — Page Loader Integration

The approved animated CSS loader (pink VISA card and green Mastercard circles) is now included on `index.html`, `offer.html`, and `compare.html`.

## Deployment
Copy the contents of the included `cards/` directory to the existing `cards/` directory in your GitHub repository. Keep other repository root files unchanged.

## Files changed
- `cards/index.html`
- `cards/offer.html`
- `cards/compare.html`

## New files
- `cards/page-loader.css`
- `cards/page-loader.js`

The overlay follows `cm-theme` saved in localStorage. It exits when the page load event occurs, with a 4-second safety timeout and a 320ms minimum so it does not flash. It respects reduced-motion preferences, does not require any images, and is self-contained.
