"""Turn the raw deduction sheet into site/data/weeks.json.

Usage: python scripts/build_weeks.py <sheet_dir> <data_dir>

Reads <data_dir>/items.json and writes <data_dir>/weeks.json plus
<data_dir>/week-items.json (only the items the weeks reference, so the weekly
view loads without the full item database).

The history tab lists every week as two rows: the hint row (period, theme and the
keyword shown for each slot) and the answer row (the gear names that earned a gold
mark). Answer names are free text in Simplified Chinese ("隆卡XX战甲/铠甲/长衣",
"星绒治愈/咏咒长手套 ..."), so each one is expanded and matched against the item
database to get item IDs.
"""
import datetime
import html
import json
import os
import re
import sys

from opencc import OpenCC

TO_TW = OpenCC('s2tw').convert
TO_CN = OpenCC('tw2s').convert

SLOTS = [
    # sheet column, key, item-db slot
    (3, 'head', '頭部'),
    (4, 'body', '身體'),
    (5, 'hands', '手部'),
    (6, 'legs', '腿部'),
    (7, 'feet', '腳部'),
    (8, 'ears', '耳飾'),
    (9, 'neck', '項鍊'),
    (10, 'wrist', '手鐲'),
    (11, 'ringR', '戒指'),
    (12, 'ringL', '戒指'),
]
HISTORY_TAB = 'BB08J2'
CURRENT_TAB = 'dewveu'
FIRST_ROW = 11                          # first row after the history header
FIRST_CN_PERIOD = 16                    # the sheet's own note: CN period 1 = global week 16
FIRST_CN_DATE = datetime.date(2018, 5, 15)
DYE_CHANGE_PERIOD = 430                 # CN guides switch to the 7.5 dye vendors around here
# Each colour family's dyes (stain ids) in the order the weekly exact-dye answer walks
# through them, one step per period. Fits every answer from period 400 on; the
# families changed size at older patches. The 霓虹黃/霓虹綠/金屬鈷鐵綠/金屬黑暗藍
# entries (98, 99, 124, 125) never showed up in a guide but are needed for the fit.
DYE_FAMILIES = {
    '白': [1, 93, 101, 112],
    '灰': [2, 3, 4, 5],
    '黑': [6, 92, 102],
    '紅': [7, 8, 9, 10, 11, 12, 13, 14, 15, 86, 87, 95, 96, 103, 104, 114, 122, 123],
    '棕': [*range(16, 34), 97, 105, 115],
    '黃': [*range(34, 43), 88, 89, 94, 98, 113, 116],
    '綠': [*range(43, 60), 99, 106, 107, 117, 124],
    '藍': [*range(60, 77), 90, 91, 100, 108, 109, 118, 119, 125],
    '紫': [*range(77, 86), 110, 111, 120, 121],
}
ROTATION_CHECK_FROM = 400               # periods the dye rotation is checked against
WILDCARD = re.compile(r'XX|xx|ＸＸ|X(?=色)|\*')
BRACKETS = re.compile(r'[（(【\[][^）)】\]]*[）)】\]]')


def text(v):
    return '' if v is None else str(v).replace('\xa0', ' ').strip()


def load_items(path):
    items = json.load(open(path, encoding='utf-8'))
    by_slot = {}
    for iid, it in items.items():
        # ~1,600 older items have no 简中 name in the data; without a fallback an answer
        # like 棉布腿套 only substring-matched 以太棉布腿套 (week 455).
        name = it.get('zh') or (TO_CN(it['n']) if it.get('n') else None)
        if name and it.get('s'):
            by_slot.setdefault(it['s'], []).append((name, int(iid)))
    return items, by_slot


def pattern(name):
    parts = WILDCARD.split(name)
    return '.*'.join(re.escape(p) for p in parts)


def find(names, pat, anchored=True):
    rx = re.compile(f'^{pat}$' if anchored else pat)
    return [iid for name, iid in names if rx.search(name)]


def expand(token):
    """'半熊革御敌/制敌衬裤' -> ['半熊革御敌衬裤', '半熊革制敌衬裤'] candidates.

    The shared prefix/suffix isn't marked, so return every split; the caller keeps
    the one whose names exist.
    """
    parts = [p for p in token.split('/') if p]
    if len(parts) < 2:
        return [[token]]
    first, last, mids = parts[0], parts[-1], parts[1:-1]
    options = []
    for i in range(len(last) + 1):            # suffix shared by all = last[i:]
        suffix = last[i:]
        for j in range(len(first) + 1):       # prefix shared by all = first[:j]
            prefix = first[:j]
            names = [first + suffix] + [prefix + m + suffix for m in mids] + [prefix + last]
            options.append(names)
    return options


def match_token(token, names):
    # Some names carry a bracket themselves (金狼之手【钢】 vs 金狼之手): an exact
    # match on the full token wins before brackets are stripped as notes.
    raw = token.strip('/ ，,、')
    if BRACKETS.search(raw) and '/' not in raw:
        exact = find(names, re.escape(raw))
        if exact:
            return exact
    token = BRACKETS.sub('', token).strip('/ ，,、')
    if not token or len(token) < 2:
        return []
    best = []
    for option in expand(token):
        hits = [find(names, pattern(n)) for n in option]
        found = sum(1 for h in hits if h)
        if found > len([h for h in best if h]):
            best = hits
            if found == len(option):
                break
    ids = [i for h in best for i in h]
    if not ids:
        # Fall back to a substring match on each part, e.g. 'X色风信子头花'.
        for part in token.split('/'):
            if len(part) >= 3:
                ids += find(names, pattern(part), anchored=False)
    return list(dict.fromkeys(ids))


def match_answer(answer, names):
    ids = []
    for token in re.split(r'[\s│|丨]+', answer):
        ids += match_token(token, names)
    return list(dict.fromkeys(ids))


def infer_from_hint(hint, names):
    """Last resort for a hint nobody has answered yet: items whose name contains it."""
    if len(hint) < 2:
        return []
    return find(names, re.escape(hint), anchored=False)


# ---- bilibili weekly videos (游玩C哩酱): per-slot answers and the dye guide ----

VIDEO_SLOTS = [  # label keyword in the video text -> slot key; order matters (手腕/手镯/左手戒指 before 手)
    ('武', 'weapon'), ('头', 'head'), ('身', 'body'), ('腕', 'wrist'), ('镯', 'wrist'), ('手饰', 'wrist'),
    ('左', 'ringL'), ('右', 'ringR'), ('戒', 'ringR'), ('指', 'ringR'), ('手', 'hands'),
    ('腿', 'legs'), ('脚', 'feet'), ('耳', 'ears'), ('颈', 'neck'), ('项', 'neck'),
]
DESC_BLOCK = re.compile(r'【([^】]+)】\s*\*?\s*提示内容[:：]\s*([^\n]*)\n(.*?)(?=\n\s*\n|\n【|\n-\s*(?:\n|$)|$)', re.S)
# 头部：紫-莲花粉（NPC霞，216g）   (newer)
DYE_LINE = re.compile(r'^\s*([^：:\s]{1,6})[：:]\s*([^-－—\s]+)\s*[-－—]\s*([^（(\s]+)\s*(?:[（(](.*?)[）)]?)?\s*$')
# 头部 黑色 煤烟黑染剂（鸟人蛮族216金）   (older)
DYE_LINE_OLD = re.compile(r'^\s*(\S{1,6})\s+(\S{1,3}色)\s+([^（(\s]+?)(?:染剂)?\s*(?:[（(](.*?)[）)]?|\s+(.*))?\s*$')


def video_slot(label):
    for kw, key in VIDEO_SLOTS:
        if kw in label:
            return key
    return None


def parse_desc(desc):
    """{slot: {'hint', 'names': [...], 'lines': [...]}} from a video description."""
    out = {}
    for label, hint, body in DESC_BLOCK.findall(desc or ''):
        key = video_slot(label)
        if not key:
            continue
        # Before Friday the video only guesses; it says so with a ※...推测...※ line.
        lines = [ln.strip() for ln in body.splitlines()
                 if ln.strip() and not ln.strip().startswith('——') and '※' not in ln]
        names = [re.split(r'[（(\s]', ln, maxsplit=1)[0].strip() for ln in lines]
        hint = re.split(r'[（(]', hint, maxsplit=1)[0].strip()
        out[key] = {'hint': hint, 'names': [n for n in names if n], 'lines': lines,
                    'guess': '推测' in body and '※' in body}
    return out


DYE_ALIAS = {'无暇白': '无瑕白', '虹膜紫': '鸢尾紫', '红宝石红': '宝石红'}  # typos in old comments


def parse_dye(comment, dyes_by_zh):
    if not comment:
        return [], ''
    comment = html.unescape(comment)
    dyes, seen = [], set()
    for ln in comment.splitlines():
        m = DYE_LINE.match(ln)
        if m:
            label, shade, color, note = m.groups()
        else:
            m = DYE_LINE_OLD.match(ln)
            if not m:
                continue
            label, shade, color, note, note2 = m.groups()
            shade, note = shade.rstrip('色'), note or note2
        key = video_slot(label)
        if not key or key in seen:
            continue
        color = DYE_ALIAS.get(color.removesuffix('染剂'), color.removesuffix('染剂'))
        d = dyes_by_zh.get(color)
        if not d:
            continue  # typo'd or free-text line, not a colour we can show
        seen.add(key)
        dyes.append({'slot': key, 'shade': shade, 'color': color, 'hex': d.get('hex'),
                     'item': d.get('item'), 'stain': d.get('id'), 'note': (note or '').strip(),
                     'tw': d.get('n'), 'item_tw': d.get('item_tw')})
    # The 80-point tips run from the first "80分" heading to the closing reminders.
    easy, on = [], False
    for ln in comment.splitlines():
        t = ln.strip()
        if not on:
            on = '80分' in t and ('简易' in t or '攻略' in t)
            if on and not t.startswith('【'):
                continue
        elif any(k in t for k in ('不及格', '请注意', '两件正解')):
            break
        if on and t and t != '-':
            easy.append(t)
    return dyes, '\n'.join(easy)


CURRENT_LABELS = [('头', 'head'), ('身', 'body'), ('手部', 'hands'), ('腿', 'legs'), ('脚', 'feet'),
                  ('耳', 'ears'), ('项', 'neck'), ('颈', 'neck'), ('腕', 'wrist'), ('手镯', 'wrist'),
                  ('左', 'ringL'), ('戒', 'ringR')]


def current_slot(label):
    return next((key for k, key in CURRENT_LABELS if k in label), None)


def period_date(period):
    return (FIRST_CN_DATE + datetime.timedelta(weeks=period - FIRST_CN_PERIOD)).isoformat()


def main():
    sheet_dir, data_dir = sys.argv[1:3]
    items_path = f'{data_dir}/items.json'
    hist = json.load(open(f'{sheet_dir}/{HISTORY_TAB}.json', encoding='utf-8'))
    cur = json.load(open(f'{sheet_dir}/{CURRENT_TAB}.json', encoding='utf-8'))
    items, by_slot = load_items(items_path)

    # Hint rows have a theme in column C; the next non-empty row holds the answers.
    # Above the newest week sit hidden placeholder rows: future themes with no hints
    # yet, the nearest one being next week's. Real weeks start at the first row with hints.
    theme_rows = [r for r in range(FIRST_ROW, 1100) if text(hist.get(str(r), {}).get('2'))]
    has_hints = lambda r: any(text(hist[str(r)].get(str(col))) for col, _, _ in SLOTS)
    first = next((n for n, r in enumerate(theme_rows) if has_hints(r)), 0)
    hint_rows = theme_rows[first:]
    next_theme = text(hist[str(theme_rows[first - 1])].get('2')) if first else ''
    cur_period = int(text(cur.get('1', {}).get('5')) or 0)

    # Only the oldest rows carry a period number, and the current-week tab moves on to
    # the next period before the history tab gets its row, so count up from the bottom.
    periods, p = {}, 0
    for r in reversed(hint_rows):
        p = int(text(hist[str(r)].get('1')) or 0) or p + 1
        periods[r] = p

    weeks = []
    for n, r in enumerate(hint_rows):
        row = hist[str(r)]
        period = periods[r]
        if period < FIRST_CN_PERIOD:
            continue                             # global-only weeks, English names
        nxt = hint_rows[n + 1] if n + 1 < len(hint_rows) else r + 2
        ans_row = {}
        for rr in range(r + 1, nxt):
            ans_row.update({k: v for k, v in hist.get(str(rr), {}).items() if text(v)})
        slots = []
        for col, key, db_slot in SLOTS:
            hint = text(row.get(str(col)))
            if not hint:
                continue
            answer = text(ans_row.get(str(col)))
            slots.append({
                'slot': key,
                'hint': hint,
                'answer': answer,
                'items': match_answer(answer, by_slot.get(db_slot, [])) if answer else [],
            })
        weeks.append({'period': period, 'date': period_date(period),
                      'theme': text(row.get('2')), 'slots': slots})

    # A new week shows up in the current-week tab first: per slot, a label row
    # ("头部防具") followed by "本期提示" with the hint.
    if weeks and cur_period > weeks[0]['period']:
        slots = []
        for r in range(len(cur) + 40):
            row = cur.get(str(r), {})
            if text(row.get('1')) != '本期提示' or not text(row.get('2')):
                continue
            key = current_slot(text(cur.get(str(r - 1), {}).get('1')))
            if key and all(x['slot'] != key for x in slots):
                slots.append({'slot': key, 'hint': text(row.get('2')), 'answer': '', 'items': []})
        if slots:
            theme = next_theme or '主题未公布'
            weeks.append({'period': cur_period, 'date': period_date(cur_period), 'theme': theme, 'slots': slots})

    weeks.sort(key=lambda w: -w['period'])
    # Either tab can be updated first; the newer of the two is this week.
    latest = max(cur_period, weeks[0]['period'] if weeks else 0)

    # Fill gaps from the weekly video: slots the sheet left empty or never listed,
    # plus each week's acquisition notes and dye guide.
    videos_path = f'{os.path.dirname(sheet_dir.rstrip("/"))}/bilibili/videos.json'
    videos = json.load(open(videos_path, encoding='utf-8')) if os.path.exists(videos_path) else {}
    dyes_by_zh = {d['zh']: d for d in json.load(open(f'{data_dir}/dyes.json', encoding='utf-8')) if d.get('zh')}
    db_slot_of = {k: d for _, k, d in SLOTS}
    for w in weeks:
        v = videos.get(str(w['period']))
        if not v:
            continue
        w['video'] = v['bvid']
        parsed = parse_desc(v.get('desc'))
        for key, blk in parsed.items():
            if key not in db_slot_of:
                continue
            slot = next((x for x in w['slots'] if x['slot'] == key), None)
            if slot is None:
                slot = {'slot': key, 'hint': blk['hint'], 'answer': '', 'items': []}
                w['slots'].append(slot)
            if not slot['items'] and blk['names'] and not blk['guess']:
                ids = []
                for n in blk['names']:
                    ids += match_answer(n.replace(' ', ''), by_slot.get(db_slot_of[key], []))
                if ids:
                    slot['items'] = list(dict.fromkeys(ids))
                    slot['answer'] = ' '.join(blk['names'])
                    slot['video'] = True
        order = [k for _, k, _ in SLOTS]
        w['slots'].sort(key=lambda x: order.index(x['slot']))
        w['notes'] = {key: '\n'.join(blk['lines']) for key, blk in parsed.items() if blk['lines']}
        w['dyes'], w['easy80'] = parse_dye(v.get('dye'), dyes_by_zh)

    # The sheet only answers a hint once players have tested it. For any slot still
    # unanswered, borrow the answer from the most recent week with the same hint in
    # the same slot, then fall back to a name search on the hint itself.
    seen = {}
    for w in reversed(weeks):
        for s in w['slots']:
            if s['items']:
                seen[(s['slot'], s['hint'])] = (w['period'], s['answer'], s['items'])
    for w in weeks:
        for s in w['slots']:
            past = [p for p in weeks if p['period'] < w['period']
                    and any(o['slot'] == s['slot'] and o['hint'] == s['hint'] for o in p['slots'])]
            s['seen'] = [p['period'] for p in past][:10]
            if s['items']:
                s['basis'] = 'video' if s.pop('video', False) else 'sheet'
                continue
            prev = seen.get((s['slot'], s['hint']))
            if prev and prev[0] != w['period']:
                s['basis'], s['from'], s['answer'], s['items'] = 'history', prev[0], prev[1], prev[2]
                continue
            db_slot = dict((k, d) for _, k, d in SLOTS)[s['slot']]
            guess = infer_from_hint(s['hint'], by_slot.get(db_slot, []))
            s['basis'], s['items'] = ('guess', guess[:40]) if guess else ('none', [])

    # Notes for the current week ("可选方案" with acquisition hints written by the sheet's editors).
    notes = {}
    for r in range(len(cur) + 40):
        row = cur.get(str(r), {})
        if text(row.get('1')) == '可选方案':
            label = text(cur.get(str(r - 3), {}).get('1'))
            notes[label] = text(row.get('2'))
    rules = text(cur.get('19', {}).get('9'))
    label_slot = {'身体防具': 'body', '头部防具': 'head', '手部防具': 'hands', '腿部防具': 'legs',
                  '脚部防具': 'feet', '耳坠防具': 'ears'}
    if weeks and weeks[0]['period'] == cur_period and not weeks[0].get('notes'):
        weeks[0]['notes'] = {label_slot.get(k, k): v for k, v in notes.items() if v}

    # The sheet is in Simplified Chinese; the site shows Traditional.
    for w in weeks:
        w['theme'] = TO_TW(w['theme'])
        for s in w['slots']:
            s['hint'], s['answer'] = TO_TW(s['hint']), TO_TW(s['answer'])
        if 'notes' in w:
            w['notes'] = {k: TO_TW(v) for k, v in w['notes'].items()}
        for d in w.get('dyes', []):
            d['shade'], d['color'], d['note'] = TO_TW(d['shade']), TO_TW(d['color']), TO_TW(d['note'])
        if w.get('easy80'):
            w['easy80'] = TO_TW(w['easy80'])
    rules = TO_TW(rules)

    # The 繁中 server is on a pre-7.5 patch and still sells the per-colour dyes, so give
    # it the acquisition note the guides used before CN's 7.5 dye change (~period 430).
    before = {}
    for w in sorted(weeks, key=lambda w: w['period']):
        if w['period'] >= DYE_CHANGE_PERIOD:
            break
        for d in w.get('dyes', []):
            if d['note']:
                before[d['stain']] = d['note']
    for w in weeks:
        for d in w.get('dyes', []):
            d['note_tw'] = d['note'] if w['period'] < DYE_CHANGE_PERIOD else before.get(d['stain'], '')

    # Before a week's dye answers come out, guess them. The colour family follows the
    # hint (past weeks with the same hint in the same slot agree ~98% of the time).
    # The exact dye doesn't: each family steps one dye per week through DYE_FAMILIES
    # and wraps around, and every slot of that family takes the same dye that week.
    dyes_by_id = {d['id']: d for d in json.load(open(f'{data_dir}/dyes.json', encoding='utf-8'))}
    last_entry = {}
    for w in sorted(weeks, key=lambda w: w['period']):
        for d in w.get('dyes', []):
            last_entry[d['stain']] = d

    def dye_entry(stain):
        if stain in last_entry:
            d = last_entry[stain]
            return {k: d[k] for k in ('color', 'hex', 'item', 'stain', 'note', 'tw', 'item_tw', 'note_tw') if k in d}
        d = dyes_by_id[stain]
        return {'color': TO_TW(d['zh']), 'hex': d.get('hex'), 'item': d.get('item'), 'stain': stain,
                'note': '', 'tw': d.get('n'), 'item_tw': d.get('item_tw'), 'note_tw': ''}

    def rotate(period, shade):
        """The family's dye for this period, from the latest earlier week that had one."""
        fam = DYE_FAMILIES.get(shade)
        if not fam:
            return None
        for p in weeks:                                  # newest first
            if p['period'] >= period:
                continue
            for d in p.get('dyes', []):
                if d['shade'] == shade and d['stain'] in fam:
                    return fam[(fam.index(d['stain']) + period - p['period']) % len(fam)], p['period']
        return None

    hits = tested = 0
    for w in weeks:
        if w.get('dyes') and w['period'] >= ROTATION_CHECK_FROM:
            for d in w['dyes']:
                r = rotate(w['period'], d['shade'])
                if r:
                    tested += 1
                    hits += r[0] == d['stain']

    for w in weeks:
        if w.get('dyes'):
            continue
        guess = []
        for s in w['slots']:
            past = [d for p in weeks if p['period'] < w['period'] and p.get('dyes')
                    and any(o['slot'] == s['slot'] and o['hint'] == s['hint'] for o in p['slots'])
                    for d in p['dyes'] if d['slot'] == s['slot']]
            if not past:
                continue
            shades = {}
            for d in past:
                shades[d['shade']] = shades.get(d['shade'], 0) + 1
            shade = max(shades, key=shades.get)
            r = rotate(w['period'], shade)
            guess.append({'slot': s['slot'], 'hint': s['hint'], 'shade': shade,
                          'hits': shades[shade], 'total': len(past),
                          'color': {**dye_entry(r[0]), 'slot': s['slot'], 'shade': shade} if r else None})
        families = []
        for shade in DYE_FAMILIES:
            r = rotate(w['period'], shade)
            if r:
                families.append({**dye_entry(r[0]), 'shade': shade})
        if guess or families:
            w['dye_guess'] = guess
            w['dye_families'] = families
            w['dye_check'] = {'hits': hits, 'total': tested, 'from': ROTATION_CHECK_FROM}

    used = sorted({i for w in weeks for s in w['slots'] for i in s['items']})
    dye_items = {i for d in json.load(open(f'{data_dir}/dyes.json', encoding='utf-8'))
                 for i in (d.get('item'), d.get('item_tw')) if i}
    subset = sorted(set(used) | dye_items)
    out = {
        'generated': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='minutes'),
        'latest': latest,
        'rules': rules,
        'weeks': weeks,
    }
    with open(f'{data_dir}/weeks.json', 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    with open(f'{data_dir}/week-items.json', 'w', encoding='utf-8') as f:
        json.dump({str(i): items[str(i)] for i in subset if str(i) in items}, f, ensure_ascii=False, separators=(',', ':'))

    total = sum(1 for w in weeks for s in w['slots'])
    by_basis = {}
    for w in weeks:
        for s in w['slots']:
            by_basis[s['basis']] = by_basis.get(s['basis'], 0) + 1
    print(f'{len(weeks)} weeks, {total} slots, {len(used)} distinct items; basis: {by_basis}')


if __name__ == '__main__':
    main()
