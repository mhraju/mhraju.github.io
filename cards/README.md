# Card Manager BD — automated source monitoring and GitHub Pages

## Deployment
Copy the **contents** of this folder into the root of `mhraju.github.io` repository, including hidden `.github/workflows/update-data.yml`. GitHub Settings → Pages → Deploy from branch → `main` / root. These paths then work:
- https://mhraju.github.io/card-offers.html
- https://mhraju.github.io/card-compare.html

## Automation
GitHub Actions runs twice a day (02:17 and 14:17 UTC) and on manual dispatch. It fetches allowlisted **official bank-owned** pages in `scripts/sources.json`, monitors verified promotional conditions, detects newly listed cards, filters expired offers, and writes `data/source-status.json` and `data/review-queue.json`. The workflow commits data if the repository permits Actions write access. Enable **Settings → Actions → General → Workflow permissions → Read and write permissions** if required. GitHub may delay or disable scheduled workflows in inactive repositories.

### Source safety and editorial review
- Existing offers were checked against official BRAC Bank sources on 2026-12-02. No current fee or rate is guessed.
- Only manually reviewed offers with still-matching source terms are published. A changed source is flagged `needs_review` and hidden, not blindly republished.
- Card catalog is seeded from EBL's public card catalog; new card headings are added to the review queue, not automatically displayed as verified financial products.
- To approve a new card, review the issuer page and add it to `data/cards.json` with correct bank/name/network/tier/source. Leave unverified financial figures `null`.
- To approve an offer, check issuer's exact eligibility, merchant, campaign start/end and exclusions. Add a unique ID and fields to `data/offers.json` with `status: verified`, then register its official source and distinctive term tokens in `scripts/sources.json`. A new offer is **not** automatically approved from an arbitrary web page.
- Existing offer dates are never automatically extended; manually review any extension.
- For bank sources that are PDFs, image-only, require JavaScript or block automated requests, use a permitted API/feed or manual review. This version does not bypass bot protection, scrape competitors or guarantee coverage of all Bangladesh banks.
- Respect each site's terms and robots rules before enabling a new source. Reduce fetch frequency if required.

## Run locally
```bash
python -m pip install -r scripts/requirements.txt
python -m unittest discover -s tests -v
python scripts/collect.py
python -m http.server 8000
```
Open http://localhost:8000/card-offers.html and http://localhost:8000/card-compare.html.

## Data privacy
Static pages do not receive local card numbers, CVVs, PINs or any SQLite records from Flutter. They fetch only public JSON. This pipeline is **source monitoring + guarded publishing**, not comprehensive automatic extraction of every offer in Bangladesh. Source status and review queue expose failures and candidates for human verification.
