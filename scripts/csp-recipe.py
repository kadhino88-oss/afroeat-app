"""Offline audit of a generated Expo Web export and strict CSP recipe.

This never edits the production vercel.json or sends any HTTP requests.
The hash allowlist is pinned, not dynamically expanded from arbitrary HTML.
"""
from pathlib import Path
from html.parser import HTMLParser
from collections import Counter
import argparse, base64, hashlib, json, re
from urllib.parse import urlsplit, unquote

HYDRATE = '67fhrP0+BkBqmgGGXTtgiVO/9EQs3QruYNU/7fnRkI8='
JSON_LD = {
    'sCgL33g6znbD9sDwZ+I0WwTHPV0k7OKqHW5AH9tOEtY=',
    'NWIPYgOGIbJv/yKnWPTiNPsr8WSS4g7fncXDGOlvlLY=',
}
PINNED_HASHES = [HYDRATE, *sorted(JSON_LD)]
# Hosted Checkout redirects; no Stripe external script occurs in the static
# export. The narrow Stripe product allowlist anticipates legitimate frames
# and vendor scripts. Merchant image hosts must remain dynamic.
POLICY = "; ".join([
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self' https://checkout.stripe.com",
    "script-src 'self' " + " ".join("'sha256-" + h + "'" for h in PINNED_HASHES)
    + " https://checkout.stripe.com https://js.stripe.com https://*.js.stripe.com",
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' https://afroeat-api-staging.vercel.app https://afroeat-api-test.vercel.app https://api.stripe.com https://checkout.stripe.com https://router.project-osrm.org https://tile.openstreetmap.org",
    "frame-src https://checkout.stripe.com https://js.stripe.com https://*.js.stripe.com https://hooks.stripe.com",
    "media-src 'self' blob: https:",
    "manifest-src 'self'",
    "worker-src 'self' blob:",
    "upgrade-insecure-requests",
])

def hash_bytes(text):
    return base64.b64encode(hashlib.sha256(text.encode('utf-8')).digest()).decode('ascii')

class ScriptInventory(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.scripts, self.events = [], []
        self.current = None
    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name.lower().startswith('on'):
                self.events.append((tag, name))
            if name in ('href', 'src', 'action', 'formaction', 'xlink:href') and value and re.match(r'^javascript:', re.sub(r'[\x00-\x20]', '', value), re.I):
                self.events.append((tag, 'javascript-url'))
        if tag == 'script':
            self.current = [dict(attrs), '']
    def handle_data(self, data):
        if self.current:
            self.current[1] += data
    def handle_endtag(self, tag):
        if tag == 'script' and self.current:
            self.scripts.append(self.current)
            self.current = None

def inspect_export(root):
    root = Path(root).resolve()
    html_files = sorted(root.rglob('*.html'))
    if not html_files:
        raise ValueError('No HTML from an actual export')
    counts = Counter()
    errors = []
    scripts = set()
    hashes = Counter()
    for path in html_files:
        label = path.relative_to(root).as_posix()
        parser = ScriptInventory()
        parser.feed(path.read_text(encoding='utf-8'))
        if parser.current is not None:
            errors.append(label + ': unterminated script')
        if parser.events:
            errors.append(label + ': inline event or javascript URL')
        local_count = 0
        for attrs, body in parser.scripts:
            kind = attrs.get('type') or 'classic'
            if attrs.get('src'):
                src = attrs['src']
                u = urlsplit(src)
                # Expo emits static same-origin chunk paths, not arbitrary scripts.
                path_part = unquote(u.path)
                file = (root / path_part.lstrip('/')).resolve()
                if (u.scheme or u.netloc or not path_part.startswith('/_expo/static/js/web/') or not file.is_relative_to(root)
                        or not file.is_relative_to(root / '_expo/static/js/web')
                        or not file.is_file() or not file.name.endswith('.js') or body.strip()):
                    errors.append(label + ': unexpected or missing script source')
                else:
                    counts['local_external'] += 1
                    local_count += 1
                    scripts.add(path_part)
                continue
            digest = hash_bytes(body)
            hashes[digest] += 1
            if kind == 'application/ld+json':
                counts['json_ld'] += 1
                try:
                    json.loads(body)
                except Exception:
                    errors.append(label + ': malformed JSON-LD')
                if digest not in JSON_LD:
                    errors.append(label + ': unexpected JSON-LD hash')
            elif kind in ('classic','text/javascript','application/javascript'):
                counts['inline_executable'] += 1
                if digest != HYDRATE:
                    errors.append(label + ': unapproved inline executable hash')
            else:
                errors.append(label + ': unexpected script type')
        if local_count == 0:
            errors.append(label + ': missing Expo chunk')
    return {
        'html_files': len(html_files),
        'script_counts': dict(counts),
        'local_distinct_chunks': len(scripts),
        'inline_hash_counts': dict(hashes),
        'errors': errors,
        'policy': POLICY,
    }

def candidate_config(config):
    # Create a separate recipe copy; never write the real project config.
    copy = json.loads(json.dumps(config))
    found = 0
    for rule in copy.get('headers', []):
        for header in rule.get('headers', []):
            if header.get('key') == 'Content-Security-Policy':
                header['value'] = POLICY
                found += 1
    if found != 1:
        raise ValueError('Expected precisely one enforced header to replace')
    return copy

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('dist')
    ap.add_argument('--base-config', default='vercel.json')
    ap.add_argument('--candidate-config')
    args = ap.parse_args()
    result = inspect_export(args.dist)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    if result['errors']:
        raise SystemExit(1)
    if args.candidate_config:
        dest = Path(args.candidate_config).resolve()
        if dest == Path(args.base_config).resolve():
            raise ValueError('Refusing to overwrite the original configuration')
        dest.write_text(json.dumps(candidate_config(json.loads(Path(args.base_config).read_text())), indent=2) + '\n')
