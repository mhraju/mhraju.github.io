"""Update Card Manager BD FX snapshots from Bangladesh Bank's public rate page.

Rates are Bangladesh Bank reference bid/ask figures, NOT card transaction rates.
Uses structural table parsing first and a scoped text fallback. Keeps each
currency's own source date; never labels old EUR/GBP rates as today's rates.
"""
from __future__ import annotations

import argparse
from datetime import date, datetime, timezone
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import time
from zoneinfo import ZoneInfo

import requests
from bs4 import BeautifulSoup

SOURCE = 'https://www.bb.org.bd/en/index.php/econdata/exchangerate'
OUT = Path(__file__).resolve().parents[1] / 'data' / 'currency-rates.json'
CURRENCIES = ('USD', 'EUR', 'GBP')
NUMBER = r'(\d{1,3}(?:,\d{3})*(?:\.\d{1,6})?)'
HEADING_A = re.compile(r'A\s*\.\s*USD\s*/\s*BDT\s+Exchange\s+Rate', re.I)
HEADING_B = re.compile(r'B\s*\.\s*Cross\s+Rates', re.I)


def published_date(text: str) -> str:
    match = re.search(
        r'Exchange\s+Rate\s+of\s+Taka\s*[\(（]\s*([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(20\d{2})\s*[\)）]',
        text, re.I,
    )
    if match:
        month, day, year = match.groups()
        for fmt in ('%d %b %Y', '%d %B %Y'):
            try:
                return datetime.strptime(f'{day} {month} {year}', fmt).date().isoformat()
            except ValueError:
                continue
    match = re.search(
        r'FX\s+Rate\s+Sheet\s+effective\s+for\s+(\d{1,2})/(\d{1,2})/(20\d{2})',
        text, re.I,
    )
    if match:
        day, month, year = map(int, match.groups())
        return date(year, month, day).isoformat()
    raise ValueError('Bangladesh Bank publication date was not found')


def _valid_pair(currency: str, bid: str, ask: str, dated: str) -> dict:
    buy, sell = float(bid.replace(',', '')), float(ask.replace(',', ''))
    if not (0 < buy <= sell < 1000):
        raise ValueError(f'Invalid {currency} bid/ask values')
    return {'currency': currency, 'buy': buy, 'sell': sell, 'source_date': dated}


def _table_candidates(soup: BeautifulSoup, dated: str) -> dict[str, dict]:
    """Read TR/TD currency rows, avoiding unrelated navigation and formatting."""
    usd_candidates: list[dict] = []
    cross_candidates: list[dict[str, dict]] = []

    for table in soup.find_all('table'):
        items: dict[str, dict] = {}
        table_text = table.get_text(' ', strip=True)
        for tr in table.find_all('tr'):
            cells = tr.find_all(['th', 'td'], recursive=False)
            if len(cells) < 3:
                continue
            label = re.sub(r'\s+', ' ', cells[0].get_text(' ', strip=True)).strip().upper()
            if label not in CURRENCIES:
                continue
            # Read the adjacent bid/ask cells only: ignore a fourth WAR column.
            bid = cells[1].get_text(' ', strip=True).replace(' ', '')
            ask = cells[2].get_text(' ', strip=True).replace(' ', '')
            if re.fullmatch(NUMBER, bid) and re.fullmatch(NUMBER, ask):
                try:
                    items[label] = _valid_pair(label, bid, ask, dated)
                except ValueError:
                    continue
        if not items:
            continue
        if 'USD' in items and ('EUR' not in items and 'GBP' not in items):
            usd_candidates.append(items['USD'])
        # The real Cross Rates table contains EUR and GBP together. This avoids
        # accidentally reading another unrelated table elsewhere on the page.
        if 'EUR' in items and 'GBP' in items:
            cross_candidates.append(items)
        elif HEADING_B.search(table_text) and ('EUR' in items or 'GBP' in items):
            cross_candidates.append(items)
    found = {}
    if len(usd_candidates) == 1:
        found['USD'] = usd_candidates[0]
    if len(cross_candidates) == 1:
        for code in ('EUR', 'GBP'):
            if code in cross_candidates[0]:
                found[code] = cross_candidates[0][code]
    return found


def _text_candidates(text: str, dated: str) -> dict[str, dict]:
    """Fallback for Bangladesh Bank table markup that lacks conventional TR tags."""
    a, b = HEADING_A.search(text), HEADING_B.search(text)
    if not a or not b or b.start() <= a.end():
        raise ValueError('Official USD/BDT and Cross Rates headings are missing')
    chunks = {
        'USD': text[a.end():b.start()],
        'EUR': re.split(r'\b(?:Contact|Related Links|Useful Links)\b', text[b.end():], maxsplit=1, flags=re.I)[0],
    }
    chunks['GBP'] = chunks['EUR']
    found = {}
    for code, chunk in chunks.items():
        # Prevent columns such as 1. USD / BDT from leaking into another section.
        match = re.search(r'(?<![A-Za-z])' + code + r'(?![A-Za-z])\s+' + NUMBER + r'\s+' + NUMBER, chunk, re.I)
        if match:
            found[code] = _valid_pair(code, match.group(1), match.group(2), dated)
    return found


def parse_official_page(markup: str) -> tuple[str, list[dict]]:
    soup = BeautifulSoup(markup, 'html.parser')
    for tag in soup(['script', 'style', 'noscript']):
        tag.decompose()
    text = soup.get_text(' ', strip=True)
    dated = published_date(text)
    # Require the two official sections, even if we found number-like rows.
    if not HEADING_A.search(text) or not HEADING_B.search(text):
        raise ValueError('Required Bangladesh Bank rate headings missing')
    found = _table_candidates(soup, dated)
    fallback = _text_candidates(text, dated)
    for code in CURRENCIES:
        if code not in found and code in fallback:
            found[code] = fallback[code]
    if 'USD' not in found:
        raise ValueError('Official USD rate could not be verified')
    return dated, [found[code] for code in CURRENCIES if code in found]


def refresh(output: Path = OUT, html: str | None = None) -> None:
    if html is None:
        # Best-effort cache busting; cannot force the publisher to publish new data.
        response = requests.get(
            SOURCE,
            params={'cm_refresh': str(int(time.time()))},
            timeout=30,
            headers={
                'User-Agent': 'Mozilla/5.0 (compatible; CardManagerBD/1.0; public FX rates)',
                'Cache-Control': 'no-cache, no-store, max-age=0',
                'Pragma': 'no-cache',
                'Accept': 'text/html,application/xhtml+xml',
            },
        )
        response.raise_for_status()
        response.encoding = response.apparent_encoding or response.encoding
        html = response.text
        print(f'HTTP {response.status_code}; fetched {response.url}', flush=True)
        for name in ('Date', 'Age', 'X-Cache', 'CF-Cache-Status', 'Last-Modified'):
            if response.headers.get(name):
                print(f'HTTP {name}: {response.headers[name]}', flush=True)
    source_day, extracted = parse_official_page(html)
    today = datetime.now(ZoneInfo('Asia/Dhaka')).date()
    print(f'Bangladesh Bank publication: {source_day}; Bangladesh date: {today}; '
          f'extracted: {[r["currency"] for r in extracted]}', flush=True)
    if date.fromisoformat(source_day) < today:
        print(f'::notice::Source returned {source_day}, older than today ({today}). '
              'Official rates may not have been published or response may be cached.', flush=True)
    if date.fromisoformat(source_day) > today:
        raise ValueError('Source date is in the future')

    previous = {}
    if output.exists():
        previous = json.loads(output.read_text(encoding='utf-8'))
    if previous.get('source') == 'Bangladesh Bank':
        if previous.get('source_date') and previous['source_date'] > source_day:
            raise ValueError(f'Official response {source_day} is older than saved snapshot {previous["source_date"]}; snapshot preserved')
        saved_by_code = {r['currency']: r for r in previous.get('rates', []) if isinstance(r, dict) and r.get('currency') in CURRENCIES}
    else:
        saved_by_code = {}

    if previous.get('source_date') == source_day:
        print(f'Publication date unchanged ({source_day}); checking values.', flush=True)
    incoming = {r['currency']: r for r in extracted}
    merged = []
    for code in CURRENCIES:
        new = incoming.get(code)
        old = saved_by_code.get(code)
        old_date = old.get('source_date') if old else None
        if new and (not old_date or new['source_date'] >= old_date):
            merged.append(new)
        elif old and old.get('buy') is not None and old.get('sell') is not None and old_date:
            # Never assign today's date to retained older currency values.
            merged.append({k: old[k] for k in ('currency', 'buy', 'sell', 'source_date')})
        else:
            merged.append({'currency': code, 'buy': None, 'sell': None, 'source_date': None})

    available = sum(r['buy'] is not None and r['sell'] is not None for r in merged)
    payload = {
        'source': 'Bangladesh Bank',
        'source_url': SOURCE,
        'rate_type': 'USD/BDT interbank bid/ask; BDT cross rates bid/ask',
        'unit': 'BDT per 1 unit of foreign currency',
        'source_date': source_day,
        'checked_at': datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'status': 'official_source_checked' if available == 3 and all(r['source_date'] == source_day for r in merged) else 'partial_official_source_checked',
        'rates': merged,
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_path = tempfile.mkstemp(dir=output.parent, prefix='.bb-rates-', suffix='.json')
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as file:
            json.dump(payload, file, ensure_ascii=False, indent=2)
            file.write('\n')
        os.replace(temp_path, output)
    finally:
        if os.path.exists(temp_path):
            os.unlink(temp_path)
    print(f'Bangladesh Bank {source_day}: {available}/3 currency pairs stored ({len(extracted)} extracted from current page)')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Refresh Bangladesh Bank public exchange rates')
    parser.add_argument('--out', type=Path, default=OUT)
    args = parser.parse_args()
    try:
        refresh(args.out)
    except Exception as exc:
        print(f'Bangladesh Bank refresh failed; last snapshot preserved: {exc}', file=sys.stderr)
        sys.exit(1)
