"""Download the FF14 時尚品鑑 snapshot from youwanc.com.

Usage: python scripts/fetch_youwanc.py <out_dir>
Writes <out_dir>/public-fashion-snapshot.json, but only after validating its
shape: if the endpoint's schema drifts, this exits non-zero and writes nothing,
so the workflow keeps the last good data instead of building from bad input.
A snapshot older than the one already saved (a CDN rollback) is ignored too.
"""
import json
import os
import sys
import urllib.request

URL = 'https://www.youwanc.com/data/public-fashion-snapshot.json'
FILENAME = 'public-fashion-snapshot.json'
SLOT_NAMES = {'头部', '身体', '手部', '腿部', '脚部',
              '耳坠', '项环', '手饰', '右手戒指', '左手戒指'}
FIRST_CN_PERIOD = 16                    # earlier periods are global-only, English names


def validate(data):
    """Check the snapshot's shape; return (latest_period, period_count).

    Raises ValueError with a human-readable reason on any schema drift.
    """
    if not isinstance(data, dict):
        raise ValueError('snapshot is not a JSON object')
    history = data.get('history')
    if not isinstance(history, list) or not history:
        raise ValueError('snapshot history is missing or empty')
    periods = []
    for entry in history:
        if not isinstance(entry, dict):
            raise ValueError(f'history entry is not an object: {entry!r:.80}')
        period = entry.get('period')
        if not isinstance(period, int) or isinstance(period, bool):
            raise ValueError(f'history entry has no integer period: {entry!r:.80}')
        periods.append(period)
        for field in ('clues', 'answers', 'rawAnswers', 'answerItems'):
            slots = entry.get(field)
            if slots is None:
                continue
            if not isinstance(slots, dict):
                raise ValueError(f'period {period}: {field} is not an object')
            unknown = set(slots) - SLOT_NAMES
            if unknown:
                raise ValueError(f'period {period}: unknown slot(s) in {field}: {sorted(unknown)}')
        if period >= FIRST_CN_PERIOD:
            if not isinstance(entry.get('theme'), str) or not entry['theme'].strip():
                raise ValueError(f'period {period}: missing theme')
            clues = entry.get('clues')
            if not isinstance(clues, dict) or not clues:
                raise ValueError(f'period {period}: missing clues')
            for slot, hint in clues.items():
                if not isinstance(hint, str) or not hint.strip():
                    raise ValueError(f'period {period}: empty clue for {slot}')
    if len(set(periods)) != len(periods):
        raise ValueError('snapshot history has duplicate periods')
    if sorted(periods) != list(range(min(periods), max(periods) + 1)):
        raise ValueError(f'snapshot periods are not consecutive: '
                         f'{min(periods)}..{max(periods)} but {len(periods)} entries')
    metadata = data.get('metadata')
    latest = metadata.get('latestPeriod') if isinstance(metadata, dict) else None
    if latest != max(periods):
        raise ValueError(f'metadata.latestPeriod is {latest!r}, newest history period is {max(periods)}')
    return latest, len(periods)


def main():
    out_dir = sys.argv[1]
    req = urllib.request.Request(URL, headers={
        'User-Agent': 'ffxiv-fashion-report (+https://github.com/p84183/ffxiv-fashion-report)',
        'Accept': 'application/json',
    })
    raw = urllib.request.urlopen(req, timeout=60).read()
    try:
        latest, count = validate(json.loads(raw.decode('utf-8')))
    except (UnicodeDecodeError, json.JSONDecodeError, ValueError) as e:
        sys.exit(f'youwanc snapshot failed validation, keeping last good data: {e}')
    path = os.path.join(out_dir, FILENAME)
    try:
        saved = json.load(open(path, encoding='utf-8'))['metadata']['latestPeriod']
    except (OSError, ValueError, KeyError, TypeError):   # none saved yet, or unreadable: take the new one
        saved = None
    if isinstance(saved, int) and latest < saved:
        print(f'::warning::youwanc snapshot went back to period {latest} (have {saved}); keeping ours')
        return
    os.makedirs(out_dir, exist_ok=True)
    tmp = os.path.join(out_dir, FILENAME + '.tmp')
    with open(tmp, 'wb') as f:
        f.write(raw)
    os.replace(tmp, path)
    print(f'youwanc snapshot: latest period {latest}, {count} periods')


if __name__ == '__main__':
    main()
