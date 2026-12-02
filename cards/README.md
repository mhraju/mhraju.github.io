# Card Manager BD — expanded directory and UI (December 2026)

## Upload to `mhraju.github.io/cards/`

Upload **the contents of this folder** to `/cards/` in your existing `mhraju.github.io` repository, keeping the directory structure. Do not overwrite unrelated root-level assets or your existing `index.html`.

URLs:
- `https://mhraju.github.io/cards/offer.html`
- `https://mhraju.github.io/cards/compare.html`

Legacy aliases `card-offers.html` and `card-compare.html` are also included inside `/cards/`.

## Data coverage and provenance

- `data/issuers.json`: expanded **issuer directory**, using Bangladesh Bank's August 2026 card-service issuer statistics as a baseline: https://www.bb.org.bd/pub/monthly/creditcard/august%2C%202026_upload.pdf#page=19 . **Not a claim of 46 individually verified product catalogs.** Institution names and reorganizations may have changed since the publication.
- `data/cards.json`: only the six previously documented EBL product entries; unknown financial values remain null. These are not a complete catalog.
- `data/offers.json`: two previously documented BRAC campaigns, shown only while within their verified date range.
- `assets/card-placeholder.svg`: clearly labeled **illustration**, not an actual issuer card image. For real product images, add a verified issuer-owned HTTPS image URL as `imageUrl` to the relevant card record; ensure reuse is permitted. The interface automatically falls back to illustration.

## Automation

Existing `.github/workflows/update-data.yml` and `scripts/collect.py` are retained. They monitor the three configured sources and flag changes for review. They **do not automatically scrape all banks or publish unverified card terms**. Add each new official bank URL and source-specific extractor only after verifying page access, terms and image rights.

**Important when deploying in `/cards/`:** GitHub Actions workflows must reside at the **repository root** `.github/workflows/`, not `/cards/.github/workflows/`. The existing collector assumes its data and scripts are adjacent to the script, so it can work in `/cards/` after updating the workflow paths to `cards/scripts/...`, `cards/tests/...`, `cards/data/...`.

The provided workflow has been rewritten for the `/cards/` subdirectory and must be copied separately to the repository-root `.github/workflows/update-card-data.yml`.

## Limitations

No live bank scraping or deployment was executed as part of this UI update. Existing offer terms and card listings need regular verification. Do not claim comprehensive bank/product coverage based on the issuer directory count.
