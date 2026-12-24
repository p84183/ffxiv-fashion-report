"""Post to Discord when the market tax rates change on the watched worlds.

Usage: DISCORD_WEBHOOK_URL=... [SITE_URL=...] [TAX_WORLDS=4030,4032] \
       python scripts/notify_tax.py <state.json>

Reads the same Universalis endpoint as the site's 市場稅率 tab. <state.json>
keeps the last rates announced; a message goes out only when they differ.
A world whose rates are all 0 (nobody has uploaded them) or that fails to load
is left out of the comparison, so a bad fetch never sends a false update.
Without DISCORD_WEBHOOK_URL it only prints what it would send and saves nothing.
With DISCORD_RESEND=1 it posts even when nothing changed (dev/test runs).
"""
import json
import os
import sys
import urllib.request

import jsonfile

UNIVERSALIS = 'https://universalis.app/api/v2'
# Same order and names as TAX_CITIES in site/app.js.
CITIES = [
    ('Limsa Lominsa', '利姆薩·羅敏薩'), ('Gridania', '格里達尼亞'), ("Ul'dah", '烏爾達哈'),
    ('Ishgard', '伊修加爾德'), ('Kugane', '黃金港'), ('Crystarium', '水晶都'),
    ('Old Sharlayan', '舊薩雷安'), ('Tuliyollal', '圖萊尤拉'),
]
DEFAULT_WORLDS = '4030,4032'   # 利維坦, 奧汀: same defaults as the site
NORMAL = 5                     # the usual market tax; anything lower is a reduction


def get(path):
    req = urllib.request.Request(f'{UNIVERSALIS}/{path}', headers={'User-Agent': 'ffxiv-fashion-report'})
    return json.loads(urllib.request.urlopen(req, timeout=30).read())


def describe(rates, old):
    """One line per city with a reduction or a change ('5% → 3%'); the rest is summed up.
    Reduced cities are bold and the cheapest one(s) underlined."""
    lines, rest = [], 0
    low = min(rates[k] for k, _ in CITIES)
    for key, name in CITIES:
        v, was = rates[key], (old or {}).get(key)
        changed = was is not None and was != v
        if v >= NORMAL and not changed:
            rest += 1
            continue
        text = f'{was}% → {v}%' if changed else f'{v}%'
        if v < NORMAL:   # reduced: bold; the cheapest city (or cities) also underlined
            name = f'**__{name}__**' if v == low else f'**{name}**'
        lines.append(f'{name} {text}')
    if not lines:
        return f'所有城市 {NORMAL}%（沒有減稅）'
    if rest:
        lines.append(f'其他城市 {NORMAL}%')
    return '\n'.join(lines)


def main():
    state_path = sys.argv[1]
    url = os.environ.get('DISCORD_WEBHOOK_URL')
    site = os.environ.get('SITE_URL', '').rstrip('/')
    worlds = [int(w) for w in (os.environ.get('TAX_WORLDS') or DEFAULT_WORLDS).split(',') if w.strip()]
    state = json.load(open(state_path, encoding='utf-8')) if os.path.exists(state_path) else {}
    known = state.get('rates', {})

    try:
        names = {w['id']: w['name'] for w in get('worlds')}
    except Exception as err:   # names are cosmetic; fall back to the ids
        print(f'world names unavailable: {err}')
        names = {}

    fresh, failed = {}, []
    for w in worlds:
        try:
            r = get(f'tax-rates?world={w}')
        except Exception as err:
            print(f'world {w}: fetch failed ({err}); keeping its last rates')
            failed.append(str(w))
            continue
        if not all(isinstance(r.get(k), (int, float)) for k, _ in CITIES) or not any(r[k] for k, _ in CITIES):
            print(f'world {w}: no uploaded rates; skipped')
            continue
        fresh[str(w)] = {k: r[k] for k, _ in CITIES}

    changed = [w for w in fresh if fresh[w] != known.get(w)]
    if not changed and not (fresh and os.environ.get('DISCORD_RESEND') == '1'):
        print('tax rates unchanged' if fresh else 'no tax rates available')
        return failed

    first = not known
    fields = [{'name': names.get(int(w), w) + ('（有變動）' if w in changed and not first else ''),
               'value': describe(fresh[w], None if first else known.get(w))[:1024], 'inline': True}
              for w in fresh]
    link = f'{site}/#tax' if site else None
    payload = {
        'username': 'FFXIV 小幫手・市場稅率',
        'embeds': [{
            'title': '市場稅率更新',
            **({'url': link} if link else {}),
            'description': '資料來自 Universalis（玩家上傳），請以遊戲內為準。'
                           + (f'\n全部伺服器的稅率：{link}' if link else ''),
            'color': 0x2E7D32,
            'fields': fields,
        }],
    }
    body = json.dumps(payload, ensure_ascii=False)
    if not url:
        print('DISCORD_WEBHOOK_URL not set; would send:\n' + body)
        return failed
    req = urllib.request.Request(url.split('?')[0], data=body.encode('utf-8'),
                                 headers={'Content-Type': 'application/json', 'User-Agent': 'ffxiv-fashion-report'})
    urllib.request.urlopen(req, timeout=30).read()
    # Worlds that failed this time keep their last known rates.
    jsonfile.save(state_path, {'rates': {**known, **fresh}}, ensure_ascii=False, sort_keys=True, indent=1)
    print(f'sent tax update for worlds {", ".join(changed)}')
    return failed


if __name__ == '__main__':
    sys.exit(1 if main() else 0)   # a failed world fails the step, so the dev channel hears of it
