"""Conservative bank-owned source monitor. No invented or auto-inferred financial terms.

- Fetches only allowlisted official issuer pages.
- Checks that previously verified offer terms remain visible.
- Preserves reviewed descriptions; changed terms go to review queue.
- Expires old offers automatically; never silently extends an end date.
- Detects newly listed bank cards and creates candidates for review.
"""
import argparse
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
import requests
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'
SOURCES = ROOT / 'scripts' / 'sources.json'
HEADERS = {'User-Agent': 'CardManagerBDSourceMonitor/1.0 (+https://mhraju.github.io/card-offers.html)'}
ALLOWED = {'bracbank.com', 'ebl.com.bd'}

def load(path):
    return json.loads(path.read_text(encoding='utf-8'))

def save(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

def allowed_url(url):
    parsed = urlparse(url)
    host = (parsed.hostname or '').lower()
    return parsed.scheme == 'https' and any(host == domain or host.endswith('.' + domain) for domain in ALLOWED)

def fetch(url):
    if not allowed_url(url):
        raise ValueError('Source host is not allowlisted: ' + url)
    response = requests.get(url, headers=HEADERS, timeout=18, allow_redirects=True)
    response.raise_for_status()
    if not allowed_url(response.url):
        raise ValueError('Redirected to an unapproved domain')
    if len(response.content) > 4_000_000:
        raise ValueError('Response too large')
    if 'html' not in response.headers.get('Content-Type', '').lower():
        raise ValueError('Not an HTML source')
    return response.text

def clean_html(html):
    soup = BeautifulSoup(html, 'html.parser')
    for tag in soup(['script', 'style', 'noscript', 'svg']): tag.decompose()
    text = ' '.join(soup.stripped_strings)
    return re.sub(r'\s+', ' ', text), soup

def normalized(s):
    return re.sub(r'[^a-z0-9]+', '', s.lower())

def offer_status(source, text):
    # Strictly monitor the manually verified text and date window; do not guess
    # that a date extension or a changed condition is approved.
    normalized_text = normalized(text)
    if any(normalized(term) not in normalized_text for term in source['terms']):
        return 'needs_review'
    if datetime.now(timezone.utc).date().isoformat() > source['endDate']:
        return 'expired'
    return 'verified'

def catalog_candidates(soup, known):
    # Heading-only discovery. Never auto-fill annual fee, rate or credit limit.
    seen = set()
    for h in soup.select('h2,h3,h4,h5'):
        name = ' '.join(h.stripped_strings)
        if not (8 <= len(name) <= 100 and 'credit card' in name.lower()): continue
        key = normalized(name)
        if key in known or key in seen: continue
        seen.add(key)
        yield {'name':name,'bank':'Eastern Bank PLC','source':'https://www.ebl.com.bd/retail/EBL-Cards','status':'needs_review'}

def collect(fetcher=fetch):
    config = load(SOURCES)['sources']
    cards = load(DATA / 'cards.json')
    offers = load(DATA / 'offers.json')
    existing = {o['id']: o for o in offers['offers']}
    candidates = []
    errors = []
    checked = []
    known = {normalized(c['name']) for c in cards['cards']}
    today = datetime.now(timezone.utc).date().isoformat()
    for source in config:
        try:
            html = fetcher(source['url'])
            text, soup = clean_html(html)
            checked.append({'id':source['id'],'url':source['url'],'checkedAt':today,'sha256':hashlib.sha256(html.encode()).hexdigest()})
            if source['kind'] == 'offer':
                status = offer_status(source, text)
                if status == 'needs_review':
                    candidates.append({'id':source['id'],'status':'needs_review','reason':'Published source no longer contains all expected terms','source':source['url']})
                elif status == 'verified':
                    # Only existing, manually verified offers may be published.
                    if source['id'] in existing:
                        existing[source['id']]['verifiedAt'] = today
                        existing[source['id']]['status'] = 'verified'
                    else:
                        candidates.append({'id':source['id'],'status':'needs_review','reason':'New offer must be reviewed before publishing','source':source['url']})
            elif source['kind'] == 'catalog':
                candidates.extend(catalog_candidates(soup, known))
        except Exception as exc:
            errors.append({'id':source['id'],'url':source['url'],'error':str(exc)[:240]})
    # Existing records remain in JSON for audit, but frontend excludes expired.
    # Source errors never cause an old record to be stamped as newly verified.
    for o in offers['offers']:
        if o.get('endDate') and o['endDate'] < today:
            o['status'] = 'expired'
        elif any(c.get('id') == o['id'] and c.get('status') == 'needs_review' for c in candidates):
            o['status'] = 'needs_review'
    offers['updated'] = today
    save(DATA / 'offers.json', offers)
    save(DATA / 'source-status.json', {'checkedAt':today,'checked':checked,'errors':errors,'reviewCount':len(candidates)})
    save(DATA / 'review-queue.json', {'updated':today,'candidates':candidates})
    return len(errors)

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--strict',action='store_true',help='Return nonzero if any source failed')
    args = parser.parse_args()
    failures = collect()
    print('Collection finished; source failures:', failures)
    if args.strict and failures: raise SystemExit(1)
