"""Sanity-check site/data/weeks.json before it is committed or announced.

Usage: python scripts/check_weeks.py <sheet_dir> <data_dir> [--state <state.json>]

build_weeks.py numbers weeks by counting rows up from the bottom of the history
tab, so one missing or extra theme row shifts every newer week by one (the way
457's hints once went out labelled as 456). This cross-checks the numbering
against sources that carry their own period number: the current-week tab and the
weekly videos. Exits non-zero when they disagree.

With --state (as the scheduled workflow runs it) a disagreement is not an error:
it writes ok=false to $GITHUB_OUTPUT so the workflow keeps the last good data
and skips Discord, and the next scheduled run simply tries again (the sheet's
editors usually fix the rows within a day). Only when it has kept failing for
ALERT_AFTER does it post a single heads-up to the Discord webhook.
"""
import datetime
import json
import os
import sys
import urllib.request

from opencc import OpenCC

sys.path.insert(0, os.path.dirname(__file__))
from build_weeks import CURRENT_TAB, current_slot, parse_desc, text  # noqa: E402

TO_TW = OpenCC('s2tw').convert
RECENT = 8  # weeks to compare against the videos
ALERT_AFTER = datetime.timedelta(days=3)


def track(state_path, errors):
    """Remember since when the check has failed; post one Discord note if it lasts."""
    now = datetime.datetime.now(datetime.timezone.utc)
    state = json.load(open(state_path, encoding='utf-8')) if os.path.exists(state_path) else {}
    if not errors:
        state = {}
    else:
        state.setdefault('failing_since', now.isoformat(timespec='minutes'))
        since = datetime.datetime.fromisoformat(state['failing_since'])
        url = os.environ.get('DISCORD_WEBHOOK_URL')
        if now - since >= ALERT_AFTER and not state.get('alerted') and url:
            msg = (f'時尚品鑑資料從 {since:%m/%d} 起核對不過，網站先停在上次正確的資料，'
                   f'表格修正後會自動恢復。技術細節：{errors[0]}')[:1900]
            req = urllib.request.Request(url, data=json.dumps({'username': 'FFXIV 小幫手・時尚品鑑', 'content': msg}).encode('utf-8'),
                                         headers={'Content-Type': 'application/json', 'User-Agent': 'ffxiv-fashion-report'})
            try:
                urllib.request.urlopen(req, timeout=30).read()
                state['alerted'] = True
            except Exception as e:  # try again on the next run
                print(f'::warning::Discord alert failed: {e}')
    with open(state_path, 'w', encoding='utf-8') as f:
        json.dump(state, f)
    out = os.environ.get('GITHUB_OUTPUT')
    if out:
        with open(out, 'a') as f:
            f.write(f'ok={"false" if errors else "true"}\n')


def norm(hint):
    return TO_TW(hint.split('—')[0].split('（')[0].strip())


def main():
    sheet_dir, data_dir = sys.argv[1:3]
    state_path = sys.argv[sys.argv.index('--state') + 1] if '--state' in sys.argv else None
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
    # Compare against the week the tab itself is labelled with: either tab can move
    # to the new week first, so the tab may still show last week while the history
    # tab already has this week's row (as with 458).
    cur_period = int(text(cur.get('1', {}).get('5')) or 0)
    week = next((w for w in weeks if w['period'] == cur_period), None)
    if week and cur_hints:
        site = {s['slot']: norm(s['hint']) for s in week['slots']}
        diff = {k: (v, site.get(k)) for k, v in cur_hints.items() if site.get(k) != v}
        if diff:
            errors.append(f'week {cur_period} hints differ from the current-week tab: {diff}')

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
        print(f'::{"warning" if state_path else "error"}::{e}')
    if state_path:
        track(state_path, errors)
        if errors:
            print('Keeping the last good data; the next scheduled run will try again.')
            return
    if errors:
        sys.exit(1)
    print(f'weeks.json looks consistent (newest {top["period"]}, current-week tab {cur_period})')


if __name__ == '__main__':
    main()
