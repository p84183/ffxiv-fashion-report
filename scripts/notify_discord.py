"""Post the latest week's combos to a Discord webhook when something new comes in.

Usage: DISCORD_WEBHOOK_URL=... [SITE_URL=...] python scripts/notify_discord.py <data_dir> <state.json>

Sends once when a new week's hints appear (Tuesday) and once more when that
week's dye answers arrive (Friday). <state.json> remembers what was sent.
Does nothing when DISCORD_WEBHOOK_URL is unset.
"""
import hashlib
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

    fields = []
    has_plan = False
    if has_dyes:
        # Easiest 80: one gold piece plus exact dyes (+2 each), as planDye() in site/app.js.
        # Rank dyes by the 繁中 server's per-colour dye: the CN 7.5 dye item is the same
        # for most colours, so ranking by it just picked slots in order.
        dye_ease = lambda d: ease(items.get(str(d.get('item_tw') or d['item'])))
        dyes = sorted(week['dyes'], key=dye_ease)
        # Every hinted slot is tried as the gold piece, as planDye() does: the plan whose
        # hardest step is easiest wins, then the easiest overall. The gold piece's own
        # slot takes its dye only when that item can be dyed.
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
            ok = [d for d in dyes if it.get('dye') or d['slot'] != g['slot']][:need]
            if len(ok) < need:
                continue
            steps = [tw_ease(it)] + [dye_ease(d) for d in ok]
            cost = (max(steps), sum(steps))
            if plan is None or cost < plan[0]:
                plan = (cost, g, it, ok, need)
        if plan:
            _, gear, gear_item, chosen, need = plan
            lines = [f'**{SLOT_LABEL[gear["slot"]]}**（{gear["hint"]}）穿 {gear_item["n"]} — {how(gear_item)}']
            # Same warning as the site: ease() 10 and up means no gil shop sells it.
            hard = lambda d: ease(items.get(str(d.get('item_tw') or d['item']))) >= 10
            lines += [f'**{SLOT_LABEL.get(d["slot"], d["slot"])}** {"這件直接" if d["slot"] == gear["slot"] else "任意可染色裝備"}染 {d.get("tw") or d["color"]}（{d.get("note_tw") or "取得方式不明"}）'
                      + ('⚠ 非金幣商店' if hard(d) else '') for d in chosen]
            fields.append({'name': f'最簡單 80 分：1 件裝備 + {need} 個染色（{" + ".join([str(base), str(pts(gear))] + ["2"] * need)} = {base + pts(gear) + 2 * need} 分）',
                           'value': '\n'.join(lines)[:1024]})
            has_plan = True

    lines80 = [f'**{SLOT_LABEL[s["slot"]]}**（{s["hint"]}）：{best(s)["n"]} — {how(best(s))}' for s in pick]
    fields.append({'name': f'不染色 80 分：{len(pick)} 件金牌（{" + ".join([str(base)] + [str(pts(s)) for s in pick])} = {score} 分）',
                   'value': '\n'.join(lines80) or '尚無資料'})

    full = []
    for s in week['slots']:
        names = [items[str(i)]['n'] for i in s['items'][:4] if str(i) in items]
        more = f' 等 {len(s["items"])} 件' if len(s['items']) > 4 else ''
        full.append(f'**{SLOT_LABEL[s["slot"]]}**（{s["hint"]}）：{"、".join(names) or "尚無資料"}{more}')
    fields.append({'name': '滿分搭配：各部位金牌裝備', 'value': '\n'.join(full)[:1024]})

    if week.get('easy80') and not has_plan:  # otherwise it repeats the 最簡單 80 分 field
        fields.append({'name': '攻略組的簡易 80 分', 'value': week['easy80'][:1024]})
    if has_dyes:
        dyes = [f'**{SLOT_LABEL.get(d["slot"], d["slot"])}**：{d["shade"]}系 +1／{d.get("tw") or d["color"]} +2' for d in week['dyes']]
        fields.append({'name': '染色答案', 'value': '\n'.join(dyes)[:1024]})
    else:
        fields.append({'name': '染色答案', 'value': '尚未公布（通常週五至週六出），出來後會再通知一次'})
        if week.get('dye_guess'):
            guess = [f'**{SLOT_LABEL.get(g["slot"], g["slot"])}**（{g["hint"]}）：{g["shade"]}系 +1'
                     f'（往期 {g["hits"]}/{g["total"]}）'
                     + (f'｜精準色預測 {g["color"].get("tw") or g["color"]["color"]} +2' if g.get('color') else '')
                     for g in week['dye_guess']]
            chk = week.get('dye_check') or {}
            title = '染色推測（色系看往期同提示，精準色依每週輪替推算'
            title += f'，第 {chk["from"]} 期起回測 {chk["hits"]}/{chk["total"]}）' if chk.get('total') else '）'
            fields.append({'name': title, 'value': '\n'.join(guess)[:1024]})

    link = f'{site}/#{week["period"]}' if site else None
    payload = {
        'username': '時尚品鑑',
        'embeds': [{
            'title': f'第 {week["period"]} 期｜{week["theme"]}{suffix}',
            **({'url': link} if link else {}),
            'description': f'國服 {week["date"]} 起的一週｜染色名稱與取得方式為台港澳版',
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
