"""Sanity-check site/data/weeks.json before it is committed or announced.

Usage: python scripts/check_weeks.py <sheet_dir> <data_dir>

build_weeks.py numbers weeks by counting rows up from the bottom of the history
tab, so one missing or extra theme row shifts every newer week by one (the way
457's hints once went out labelled as 456). This cross-checks the numbering
against sources that carry their own period number: the current-week tab and the
weekly videos. Exits non-zero, so the workflow stops before Discord and the
commit, when they disagree.
"""
import datetime
import json
import os
import sys

from opencc import OpenCC

sys.path.insert(0, os.path.dirname(__file__))
from build_weeks import CURRENT_TAB, current_slot, parse_desc, text  # noqa: E402

TO_TW = OpenCC('s2tw').convert
RECENT = 8  # weeks to compare against the videos


def norm(hint):
    return TO_TW(hint.split('—')[0].split('（')[0].strip())


def main():
    sheet_dir, data_dir = sys.argv[1:3]
    data = json.load(open(f'{data_dir}/weeks.json', encoding='utf-8'))
    cur = json.load(open(f'{sheet_dir}/{CURRENT_TAB}.json', encoding='utf-8'))
    videos_path = f'{os.path.dirname(sheet_dir.rstrip("/"))}/bilibili/videos.json'
    videos = json.load(open(videos_path, encoding='utf-8')) if os.path.exists(videos_path) else {}
    weeks, latest = data['weeks'], data['latest']
    errors = []

    periods = [w['period'] for w in weeks]
    gaps = [(a, b) for a, b in zip(periods, periods[1:]) if a - b != 1]
    if gaps:
        errors.append(f'periods are not consecutive: {gaps[:5]}')

    top = weeks[0]
    today = datetime.datetime.now(datetime.timezone.utc).date()
    if datetime.date.fromisoformat(top['date']) > today:
        errors.append(f'newest week {top["period"]} starts {top["date"]}, after today ({today})')
    if not latest <= top['period'] <= latest + 1:
        errors.append(f'newest week is {top["period"]} but the current-week tab says {latest}')

    # The current-week tab's hints, labelled with its own period number.
    cur_hints = {}
    for r in range(len(cur) + 40):
        row = cur.get(str(r), {})
        if text(row.get('1')) == '本期提示' and text(row.get('2')):
            key = current_slot(text(cur.get(str(r - 1), {}).get('1')))
            if key:
                cur_hints.setdefault(key, norm(text(row.get('2'))))
    week = next((w for w in weeks if w['period'] == latest), None)
    if week and cur_hints:
        site = {s['slot']: norm(s['hint']) for s in week['slots']}
        diff = {k: (v, site.get(k)) for k, v in cur_hints.items() if site.get(k) != v}
        if diff:
            errors.append(f'week {latest} hints differ from the current-week tab: {diff}')

    # Each video's title carries its period; its hints should match that week's.
    for w in weeks[:RECENT]:
        v = videos.get(str(w['period']))
        if not v:
            continue
        vid = {k: norm(b['hint']) for k, b in parse_desc(v.get('desc')).items() if k != 'weapon' and b['hint']}
        site = {s['slot']: norm(s['hint']) for s in w['slots']}
        shared = [k for k in vid if k in site]
        same = [k for k in shared if vid[k] == site[k]]
        if shared and len(same) * 2 < len(shared):
            errors.append(f'week {w["period"]} hints differ from video {v["bvid"]}: '
                          f'{ {k: (vid[k], site[k]) for k in shared if k not in same} }')

    for e in errors:
        print(f'::error::{e}')
    if errors:
        sys.exit(1)
    print(f'weeks.json looks consistent (newest {top["period"]}, current-week tab {latest})')


if __name__ == '__main__':
    main()
