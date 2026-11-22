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


def reduced(rates):
    """'水晶都 3%、舊薩雷安 3%' for the cities below the normal tax, cheapest first."""
    cut = sorted((rates[k], i, name) for i, (k, name) in enumerate(CITIES) if rates[k] < NORMAL)
    return '、'.join(f'{name} {v}%' for v, _, name in cut)


def lowest(rates):
    """'水晶都、舊薩雷安 3%' for the cheapest cities, or None when none is reduced."""
    low = min(rates[k] for k, _ in CITIES)
    if low >= NORMAL:
        return None
    return '、'.join(name for k, name in CITIES if rates[k] == low) + f' {low}%'


def describe(rates, old):
    """What changed since the last post (🟢 lower / 🔴 higher), then where the tax is cut now."""
    lines = []
    for key, name in CITIES:
        v, was = rates[key], (old or {}).get(key)
        if was is not None and was != v:
            lines.append(f'{"🟢" if v < was else "🔴"} {name} {was}% → {v}%')
    now = reduced(rates)
    lines.append(f'目前減稅：{now}' if now else f'目前都沒減稅（{NORMAL}%）')
    return '\n'.join(lines)


def headline(fresh, names):
    """One line for the notification preview: the cheapest city on each world."""
    parts = []
    for w, rates in fresh.items():
        low = lowest(rates)
        parts.append(f'{names.get(int(w), w)} ' + (low or '都沒減稅'))
    return '💰 最低稅：' + '｜'.join(parts)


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

    fresh = {}
    for w in worlds:
        try:
            r = get(f'tax-rates?world={w}')
        except Exception as err:
            print(f'world {w}: fetch failed ({err}); skipped')
            continue
        if not all(isinstance(r.get(k), (int, float)) for k, _ in CITIES) or not any(r[k] for k, _ in CITIES):
            print(f'world {w}: no uploaded rates; skipped')
            continue
        fresh[str(w)] = {k: r[k] for k, _ in CITIES}

    changed = [w for w in fresh if fresh[w] != known.get(w)]
    if not changed and not (fresh and os.environ.get('DISCORD_RESEND') == '1'):
        print('tax rates unchanged' if fresh else 'no tax rates available')
        return

    first = not known
    fields = [{'name': names.get(int(w), w) + ('' if first else '（有變動）' if w in changed else '（沒變）'),
               'value': describe(fresh[w], None if first else known.get(w))[:1024], 'inline': True}
              for w in fresh]
    link = f'{site}/#tax' if site else None
    payload = {
        'username': 'FFXIV 小幫手・市場稅率',
        'content': headline(fresh, names),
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
        return
    req = urllib.request.Request(url.split('?')[0], data=body.encode('utf-8'),
                                 headers={'Content-Type': 'application/json', 'User-Agent': 'ffxiv-fashion-report'})
    urllib.request.urlopen(req, timeout=30).read()
    # Worlds that failed this time keep their last known rates.
    with open(state_path, 'w', encoding='utf-8') as f:
        json.dump({'rates': {**known, **fresh}}, f, ensure_ascii=False, sort_keys=True, indent=1)
    print(f'sent tax update for worlds {", ".join(changed)}')


if __name__ == '__main__':
    main()
