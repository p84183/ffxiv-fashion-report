"""Post the latest week's combos to a Discord webhook when something new comes in.

Usage: DISCORD_WEBHOOK_URL=... [SITE_URL=...] python scripts/notify_discord.py <data_dir> <state.json>

Sends once when a new week's hints appear (Tuesday) and once more when that
week's dye answers arrive (Friday). <state.json> remembers what was sent.
Does nothing when DISCORD_WEBHOOK_URL is unset. With DISCORD_RESEND=1 it ignores
<state.json> and posts the latest week as a new message.
"""
import hashlib
import itertools
import json
import math
import os
import sys
import urllib.request

SLOT_LABEL = {
    'weapon': '武器', 'head': '頭部', 'body': '身體', 'hands': '手部', 'legs': '腿部', 'feet': '腳部',
    'ears': '耳飾', 'neck': '項鍊', 'wrist': '手鐲', 'ringR': '右手戒指', 'ringL': '左手戒指',
}
ACCESSORY = {'ears', 'neck', 'wrist', 'ringR', 'ringL'}
SRC_KIND = {'shop': '商店', 'craft': '製作', 'inst': '副本', 'quest': '任務', 'drop': '掉落',
            'venture': '雇員探險', 'mog': '商城', 'ach': '成就', 'other': '其他',
            'trade': '兌換', 'reclaim': '補領'}
# Same as site/app.js: these NPCs only sell back items already earned elsewhere.
RECLAIM = {'失物管理人', '報酬管理人', '古董商'}


def src_kind(s):
    if s['t'] != 'shop':
        return s['t']
    if s.get('npc') and all(n[0] in RECLAIM for n in s['npc']):
        return 'reclaim'
    return 'shop' if all(c[0] == '金幣' for c in s.get('cost') or []) else 'trade'


def ease(item):
    """Same ranking as site/app.js: gil shops, crafting, then everything harder."""
    best = 99
    for s in (item or {}).get('src', []):
        k = src_kind(s)
        if k == 'shop':
            cost = s.get('cost') or []
            v = 1 + min(9, math.log10(1 + (cost[0][1] if cost else 0))) / 10
        elif k in ('trade', 'reclaim'):
            v = 20 if k == 'trade' else 35
        else:
            v = {'craft': 10, 'quest': 25, 'venture': 25, 'inst': 30, 'drop': 30, 'ach': 40, 'mog': 45}.get(s['t'], 50)
        best = min(best, v)
    return best


# Same as CITY_PLACES in site/app.js: the three starting cities.
CITY_PLACES = {'利姆薩・羅敏薩上層甲板', '利姆薩・羅敏薩下層甲板', '格里達尼亞新街', '格里達尼亞舊街', '烏爾達哈現世回廊', '烏爾達哈來生回廊'}


def dye_rank(item):
    """Same as dyeRank() in site/app.js: a gil-shop dye sold in the main cities beats
    one only a single far-off vendor has, even at the same price."""
    e = ease(item)
    in_city = any(src_kind(s) == 'shop' and any(len(n) > 1 and n[1] in CITY_PLACES for n in s.get('npc') or [])
                  for s in (item or {}).get('src', []))
    return e + 0.5 if e < 10 and not in_city else e


def tw_ease(item):
    """Items the TW/HK/Macau servers don't have yet go last."""
    return ease(item) + (1000 if (item or {}).get('notw') else 0)


def how(item):
    for s in sorted(item.get('src', []), key=lambda s: ease({'src': [s]})):
        if s['t'] == 'shop':
            npc = (s.get('npc') or [[]])[0]
            cost = '、'.join(f'{c[0]}×{c[1]:,}' for c in s.get('cost') or [])
            where = f'{npc[0]}（{npc[1]}）' if len(npc) > 1 else (npc[0] if npc else '')
            label = SRC_KIND[src_kind(s)]
            tail = '（需先從任務、成就等拿過）' if src_kind(s) == 'reclaim' else ''
            return f'{label} {where} {cost}'.strip() + tail
        if s['t'] == 'craft':
            return f'製作 {s["job"]} Lv{s["lv"]}'
        return f'{SRC_KIND.get(s["t"], s["t"])} {s.get("name", "")}'.strip()
    return '取得方式不明'


def main():
    url = os.environ.get('DISCORD_WEBHOOK_URL')
    if not url:
        print('DISCORD_WEBHOOK_URL not set; skipping')
        return
    data_dir, state_path = sys.argv[1:3]
    weeks = json.load(open(f'{data_dir}/weeks.json', encoding='utf-8'))
    items = json.load(open(f'{data_dir}/week-items.json', encoding='utf-8'))
    site = os.environ.get('SITE_URL', '').rstrip('/')
    state = json.load(open(state_path, encoding='utf-8')) if os.path.exists(state_path) else {}
    if os.environ.get('DISCORD_RESEND') == '1':
        state = {}

    week = weeks['weeks'][0]
    has_dyes = bool(week.get('dyes'))
    # A new week or newly arrived dye answers get a new message; anything else that
    # changes later (theme, answers filled in) edits the message already sent.
    same = state.get('period') == week['period']
    edit = same and (state.get('dyes') or not has_dyes)
    if edit and not state.get('id'):
        print(f'week {week["period"]} already sent')
        return
    suffix = state.get('suffix', '') if edit else ('（染色答案更新）' if same else '')

    def best(slot):
        ids = sorted(slot['items'], key=lambda i: tw_ease(items.get(str(i))))
        return items.get(str(ids[0])) if ids else None

    base = 70 if any(s['slot'] in ACCESSORY for s in week['slots']) else 68
    pts = lambda s: 6 if s['slot'] in ACCESSORY else 8
    # Same order as plan80() in site/app.js: easiest first, armour (+8) before accessories on ties.
    usable = sorted((s for s in week['slots'] if s['items']), key=lambda s: (tw_ease(best(s)), -pts(s)))
    pick, score = [], base
    for s in usable:
        if score >= 80:
            break
        pick.append(s)
        score += pts(s)

    # Lead with the easiest 80-point plan; everything else is a line or two, with the
    # full-score combos left to the site.
    label = lambda k: SLOT_LABEL.get(k, k)
    fields = []
    has_plan = False
    if has_dyes:
        # Easiest 80: one gold piece plus exact dyes (+2 each), as planDye() in site/app.js.
        # Rank dyes by the 繁中 server's per-colour dye: the CN 7.5 dye item is the same
        # for most colours, so ranking by it just picked slots in order.
        dye_id = lambda d: str(d.get('item_tw') or d['item'])
        dye_ease = lambda d: dye_rank(items.get(dye_id(d)))

        def pick_set(pool, n):
            """Same as pickSet() in planDye(): hardest dye first, then the total, where a
            gil-shop dye counts once per kind plus a little per extra slot and any other
            dye costs its full rank per slot."""
            top = None
            for combo in itertools.combinations(pool, n):
                kinds = {dye_id(d): dye_ease(d) for d in combo}
                cheap = [v for v in kinds.values() if v < 10]
                cost = (max(kinds.values(), default=0),
                        sum(dye_ease(d) for d in combo if dye_ease(d) >= 10) + sum(cheap)
                        + 0.2 * (sum(1 for d in combo if dye_ease(d) < 10) - len(cheap)))
                if top is None or cost < top[0]:
                    top = (cost, list(combo))
            return top

        plan = None
        tries = []
        for g in (s for s in week['slots'] if s['items']):
            # The easiest item and the easiest dyeable one, as planDye() does.
            ranked = [items[str(i)] for i in sorted(g['items'], key=lambda i: tw_ease(items.get(str(i)))) if str(i) in items]
            if not ranked:
                continue
            dyeable = next((x for x in ranked if x.get('dye')), None)
            tries += [(g, ranked[0])] + ([(g, dyeable)] if dyeable and dyeable is not ranked[0] else [])
        for g, it in tries:
            need = max(0, math.ceil((80 - base - pts(g)) / 2))
            pool = [d for d in week['dyes'] if it.get('dye') or d['slot'] != g['slot']]
            got = pick_set(pool, need)
            if got is None:
                continue
            ok = got[1]
            e = tw_ease(it)
            cost = (max(e, got[0][0]), e + got[0][1])
            if plan is None or cost < plan[0]:
                plan = (cost, g, it, ok, need, pool)
        if plan:
            _, gear, gear_item, chosen, need, pool = plan
            lines = [f'**{label(gear["slot"])}** 穿 {gear_item["n"]} — {how(gear_item)}']
            # Same warning as the site: ease() 10 and up means no gil shop sells it.
            hard = lambda d: ease(items.get(str(d.get('item_tw') or d['item']))) >= 10
            # As dyeLines() on the site: slots that take the same dye become one "pick any n" line.
            done = set()
            for d in chosen:
                key = d.get('stain')  # by colour, as dyeLines() does
                if key in done:
                    continue
                picked = [x for x in chosen if x.get('stain') == key]
                options = [x for x in pool if x.get('stain') == key]
                tail = f'**{d.get("tw") or d["color"]}**（{d.get("note_tw") or "取得方式不明"}）' + ('⚠ 非金幣商店' if hard(d) else '')
                done.add(key)
                if len(options) <= len(picked):
                    lines += [f'**{label(x["slot"])}** {"這件直接" if x["slot"] == gear["slot"] else "任意可染色裝備"}染 ' + tail for x in picked]
                    continue
                own = f'（{label(gear["slot"])}可以直接染上面那件）' if any(x['slot'] == gear['slot'] for x in options) else ''
                lines.append(f'**{"／".join(label(x["slot"]) for x in options)}** 任選 {len(picked)} 個部位，穿任意可染色裝備染 ' + tail + own)
            fields.append({'name': f'✅ 最簡單 80 分：{" + ".join([str(base), str(pts(gear))] + ["2"] * need)} = {base + pts(gear) + 2 * need} 分',
                           'value': '\n'.join(lines)[:1024]})
            has_plan = True

    lines80 = [f'**{label(s["slot"])}** 穿 {best(s)["n"]} — {how(best(s))}' for s in pick]
    name80 = f'{" + ".join([str(base)] + [str(pts(s)) for s in pick])} = {score} 分'
    fields.append({'name': f'或者不染色，穿 {len(pick)} 件金牌：{name80}' if has_plan else f'✅ 最簡單 80 分：穿 {len(pick)} 件金牌，{name80}',
                   'value': '\n'.join(lines80) or '尚無資料'})

    if week.get('easy80') and not has_plan:  # otherwise it repeats the plan above
        fields.append({'name': '攻略組的簡易 80 分', 'value': week['easy80'][:1024]})
    if has_dyes:
        fields.append({'name': '染色答案（+2 精準色）',
                       'value': '｜'.join(f'{label(d["slot"])} {d.get("tw") or d["color"]}' for d in week['dyes'])[:1024]})
    else:
        value = '還沒公布（通常週五至週六出），出來後會再通知一次。'
        if week.get('dye_guess'):
            chk = week.get('dye_check') or {}
            value += ('\n預測' + (f'（往期回測 {chk["hits"]}/{chk["total"]} 命中）' if chk.get('total') else '') + '：'
                      + '｜'.join(f'{label(g["slot"])} ' + ((g.get('color') or {}).get('tw') or f'{g["shade"]}系')
                                 for g in week['dye_guess']))
        fields.append({'name': '染色答案', 'value': value[:1024]})

    link = f'{site}/#{week["period"]}' if site else None
    payload = {
        'username': 'FFXIV 小幫手・時尚品鑑',
        'embeds': [{
            'title': f'第 {week["period"]} 期｜{week["theme"]}{suffix}',
            **({'url': link} if link else {}),
            'description': f'國服 {week["date"]} 起的一週｜染劑為台港澳版'
                           + (f'\n滿分搭配、各裝備取得方式：{link}' if link else ''),
            'color': 0x8A5A1E,
            'fields': fields,
        }],
    }
    body = json.dumps(payload, ensure_ascii=False, sort_keys=True)
    digest = hashlib.sha256(body.encode('utf-8')).hexdigest()[:16]
    if edit and state.get('hash') == digest:
        print(f'week {week["period"]} already sent, unchanged')
        return
    base = url.split('?')[0]
    if edit:
        req = urllib.request.Request(f'{base}/messages/{state["id"]}', data=body.encode('utf-8'), method='PATCH',
                                     headers={'Content-Type': 'application/json', 'User-Agent': 'ffxiv-fashion-report'})
        urllib.request.urlopen(req, timeout=30).read()
        msg_id = state['id']
    else:
        req = urllib.request.Request(f'{base}?wait=true', data=body.encode('utf-8'),
                                     headers={'Content-Type': 'application/json', 'User-Agent': 'ffxiv-fashion-report'})
        msg_id = json.loads(urllib.request.urlopen(req, timeout=30).read() or b'{}').get('id')
    with open(state_path, 'w', encoding='utf-8') as f:
        json.dump({'period': week['period'], 'dyes': has_dyes, 'id': msg_id, 'hash': digest, 'suffix': suffix}, f)
    print(f'{"edited" if edit else "sent"} week {week["period"]} (dyes: {has_dyes})')


if __name__ == '__main__':
    main()
