"""Publish Bangladesh Bank's official USD/BDT and cross-currency bid/ask rates.

Run via GitHub Actions. Fail closed if the official rate table/date cannot be verified;
never replace an existing, newer published snapshot with older or partial data.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone, date
from zoneinfo import ZoneInfo
from pathlib import Path
import json
import os
import re
import sys
import tempfile

import requests
from bs4 import BeautifulSoup

SOURCE = 'https://www.bb.org.bd/en/index.php/econdata/exchangerate'
OUT = Path(__file__).resolve().parents[1] / 'data' / 'currency-rates.json'
CURRENCIES = ('USD', 'EUR', 'GBP')
RATE = r'(\d{1,3}(?:,\d{3})*\.\d{2,6})'


def published_date(text: str) -> str:
    m = re.search(r'Exchange\s+Rate\s+of\s+Taka\s*\(\s*([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(20\d{2})\s*\)', text, re.I)
    if m:
        name, day, year = m.groups()
        for fmt in ('%d %b %Y', '%d %B %Y'):
            try:
                return datetime.strptime(f'{day} {name} {year}', fmt).date().isoformat()
            except ValueError:
                pass
    m = re.search(r'FX\s+Rate\s+Sheet\s+effective\s+for\s+(\d{1,2})/(\d{1,2})/(20\d{2})', text, re.I)
    if m:
        day, month, year = map(int, m.groups())
        return date(year, month, day).isoformat()
    raise ValueError('Could not identify the dated Bangladesh Bank publication')


def parse_official_page(markup: str) -> tuple[str, list[dict]]:
    soup = BeautifulSoup(markup, 'html.parser')
    for tag in soup(['script', 'style', 'noscript']):
        tag.decompose()
    text = ' '.join(soup.stripped_strings)
    dated = published_date(text)

    # Match the table sections rather than unrelated menu, news, or archive text.
    start = re.search(r'A\.\s*USD\s*/\s*BDT\s+Exchange\s+Rate', text, re.I)
    cross = re.search(r'B\.\s*Cross\s+Rates', text, re.I)
    if not start or not cross or cross.start() <= start.end():
        raise ValueError('USD and cross-rate table headings missing')
    usd_chunk = text[start.end():cross.start()]
    cross_chunk = text[cross.end():]
    # Stop at footnotes/navigation after the rate table, if present.
    cross_chunk = re.split(r'\b(?:Contact|Related Links|Useful Links)\b', cross_chunk, maxsplit=1, flags=re.I)[0]

    result = []
    for currency in CURRENCIES:
        section = usd_chunk if currency == 'USD' else cross_chunk
        m = re.search(r'\b' + currency + r'\b\s+' + RATE + r'\s+' + RATE, section, re.I)
        if not m:
            raise ValueError(f'Official {currency} bid and ask values missing')
        bid, ask = (float(x.replace(',', '')) for x in m.groups())
        if not (0 < bid < 1000 and 0 < ask < 1000 and bid <= ask):
            raise ValueError(f'Invalid {currency} bid/ask values')
        result.append({'currency': currency, 'buy': bid, 'sell': ask, 'source_date': dated})
    return dated, result


def refresh(output: Path = OUT, html: str | None = None) -> None:
    if html is None:
        response = requests.get(SOURCE, timeout=30, headers={
            'User-Agent': 'CardManagerBD/1.0 (public Bangladesh Bank FX rates; GitHub Pages)',
            'Cache-Control':'no-cache, no-store, max-age=0', 'Pragma':'no-cache'})
        response.raise_for_status()
        response.encoding = response.apparent_encoding or response.encoding
        html = response.text
    source_day, rates = parse_official_page(html)
    if date.fromisoformat(source_day) > datetime.now(ZoneInfo('Asia/Dhaka')).date():
        raise ValueError('Source publication date is unexpectedly in the future')
    if output.exists():
        existing = json.loads(output.read_text(encoding='utf-8'))
        old_date = existing.get('source_date')
        if old_date and old_date > source_day and existing.get('source') == 'Bangladesh Bank':
            raise ValueError('Source is older than the already published Bangladesh Bank data')
    payload = {
        'source': 'Bangladesh Bank',
        'source_url': SOURCE,
        'rate_type': 'USD/BDT interbank bid/ask; other BDT cross rates bid/ask',
        'unit': 'BDT per 1 unit of foreign currency',
        'source_date': source_day,
        'checked_at': datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'status': 'official_source_checked',
        'rates': rates,
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_path = tempfile.mkstemp(dir=output.parent, prefix='.bb-rates-', suffix='.json')
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
            f.write('\n')
        os.replace(temp_path, output)
    finally:
        if os.path.exists(temp_path):
            os.unlink(temp_path)
    print(f'Published Bangladesh Bank FX rates dated {source_day}: {len(rates)} currencies')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=Path, default=OUT)
    args = parser.parse_args()
    try:
        refresh(args.out)
    except Exception as exc:
        print(f'Bangladesh Bank rate refresh skipped; last snapshot preserved: {exc}', file=sys.stderr)
        sys.exit(1)
