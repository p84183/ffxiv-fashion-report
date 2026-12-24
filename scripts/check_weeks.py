"""Sanity-check site/data/weeks.json before it is committed or announced.

Usage: python scripts/check_weeks.py <source_dir> <data_dir> [--state <state.json>]

The youwanc snapshot carries its own period numbers, but a bad snapshot or a
build bug could still mislabel a week (the way 457's hints once went out
labelled as 456 under the old sheet). This cross-checks weeks.json against the
snapshot's metadata and newest entry, and against the weekly videos, which
carry their own period number. Exits non-zero when they disagree.

With --state (as the scheduled workflow runs it) a disagreement is not an error:
it writes ok=false to $GITHUB_OUTPUT so the workflow keeps the last good data
and skips Discord, and the next scheduled run simply tries again (the youwanc maintainers usually fix the data within a day). Only when it has kept failing for
ALERT_AFTER does it post a single heads-up to the Discord webhook.
"""
import datetime
import json
import os
import sys
import urllib.request

from opencc import OpenCC

sys.path.insert(0, os.path.dirname(__file__))
from build_weeks import SNAPSHOT_FILE, SLOT_KEYS, parse_desc, text  # noqa: E402
from week_done import current_period  # noqa: E402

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
                   f'youwanc 資料修正後會自動恢復。技術細節：{errors[0]}')[:1900]
            # allowed_mentions: the upstream error text must never ping anyone (@everyone etc.)
            body = {'username': 'FFXIV 小幫手・時尚品鑑', 'content': msg, 'allowed_mentions': {'parse': []}}
            req = urllib.request.Request(url, data=json.dumps(body).encode('utf-8'),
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
    source_dir, data_dir = sys.argv[1:3]
    state_path = sys.argv[sys.argv.index('--state') + 1] if '--state' in sys.argv else None
    data = json.load(open(f'{data_dir}/weeks.json', encoding='utf-8'))
    snapshot = json.load(open(f'{source_dir}/{SNAPSHOT_FILE}', encoding='utf-8'))
    videos_path = f'{os.path.dirname(source_dir.rstrip("/"))}/bilibili/videos.json'
    videos = json.load(open(videos_path, encoding='utf-8')) if os.path.exists(videos_path) else {}
    weeks, latest = data['weeks'], data['latest']
    errors = []

    periods = [w['period'] for w in weeks]
    gaps = [(a, b) for a, b in zip(periods, periods[1:]) if a - b != 1]
    if gaps:
        errors.append(f'periods are not consecutive: {gaps[:5]}')

    top = weeks[0]
    now = datetime.datetime.now(datetime.timezone.utc)
    if datetime.date.fromisoformat(top['date']) > now.date():
        errors.append(f'newest week {top["period"]} starts {top["date"]}, after today ({now.date()})')
    # A snapshot that stopped updating still agrees with itself, so check the calendar too.
    if top['period'] < current_period(now):
        errors.append(f'newest week is {top["period"]} but week {current_period(now)} has started; '
                      'the snapshot has not been updated')

    # The snapshot's own numbering: metadata and its newest history entry must
    # agree with each other and with what build_weeks.py produced.
    snap_latest = (snapshot.get('metadata') or {}).get('latestPeriod')
    history = snapshot.get('history') or []
    snap_top = max(history, key=lambda e: e.get('period', 0), default={})
    if snap_latest != snap_top.get('period'):
        errors.append(f'snapshot metadata.latestPeriod is {snap_latest} '
                      f'but its newest entry is {snap_top.get("period")}')
    if latest != snap_latest or top['period'] != snap_latest:
        errors.append(f'newest week is {top["period"]} (latest={latest}) '
                      f'but the snapshot says {snap_latest}')
    snap_hints = {}
    for cn, hint in (snap_top.get('clues') or {}).items():
        if cn not in SLOT_KEYS:
            errors.append(f'snapshot period {snap_top.get("period")} has unknown slot {cn}')
        elif text(hint):
            snap_hints[SLOT_KEYS[cn]] = norm(text(hint))
    if snap_hints:
        site = {s['slot']: norm(s['hint']) for s in top['slots']}
        diff = {k: (v, site.get(k)) for k, v in snap_hints.items() if site.get(k) != v}
        if diff:
            errors.append(f'week {top["period"]} hints differ from the snapshot: {diff}')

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
    print(f'weeks.json looks consistent (newest {top["period"]}, snapshot latest {snap_latest})')


if __name__ == '__main__':
    main()
