"""Post the job skill changes to Discord once per 繁中 patch.

Usage: DISCORD_WEBHOOK_URL=... [SITE_URL=...] \
       python scripts/notify_jobs.py <site/data dir> <state.json>

build_jobs.py writes jobs/index.json with the patch the 繁中 data is on and how many
skills each job had changed since the previous one. When that patch differs from the
one in <state.json>, this sends one message listing the jobs with changes (and, from
news.json, when the 繁中 servers move to the patch). Without DISCORD_WEBHOOK_URL it
prints what it would send and saves nothing.
"""
import datetime as dt
import json
import os
import sys
import urllib.request

WEEKDAY = '一二三四五六日'


def main():
    data, state_path = sys.argv[1:3]
    url = os.environ.get('DISCORD_WEBHOOK_URL')
    site = os.environ.get('SITE_URL', '').rstrip('/')
    idx = json.load(open(os.path.join(data, 'jobs', 'index.json'), encoding='utf-8'))
    state = json.load(open(state_path, encoding='utf-8')) if os.path.exists(state_path) else {}
    if state.get('patch') == idx['patch'] or not idx.get('prev'):
        print(f'patch {idx["patch"]} already announced')
        return

    when = ''
    try:
        posts = json.load(open(os.path.join(data, 'news.json'), encoding='utf-8'))['posts']
        now = dt.datetime.now(dt.timezone.utc)
        for p in posts:
            m = p.get('maint') or {}
            start = m.get('start') and dt.datetime.fromisoformat(m['start'])
            if m.get('patch') == idx['patch'] and start and start > now:
                when = f'台港澳 {start.month}/{start.day}（{WEEKDAY[start.weekday()]}）維護後生效。'
    except (OSError, ValueError, KeyError):
        pass

    changed = [j for j in idx['jobs'] if j['changes']]
    lines = [f'{j["name"]} {j["changes"]} 項' for j in changed]
    same = [j['name'] for j in idx['jobs'] if not j['changes']]
    link = f'{site}/#jobs' if site else None
    desc = (f'{when}有調整的職業：\n' + '、'.join(lines)
            + (f'\n沒有變動：{"、".join(same)}' if same else '')
            + (f'\n每個技能改了什麼：{link}' if link else ''))
    if not changed:
        desc = f'{when}這次沒有職業技能變動。'
    payload = {'username': 'FFXIV 小幫手・職業技能', 'embeds': [{
        'title': f'職業技能調整：{idx["prev"]} → {idx["patch"]}', 'description': desc[:4000],
        'color': 0x6A1B9A, **({'url': link} if link else {}),
    }]}
    body = json.dumps(payload, ensure_ascii=False)
    if not url:
        print('DISCORD_WEBHOOK_URL not set; would send:\n' + body)
        return
    req = urllib.request.Request(url.split('?')[0], data=body.encode('utf-8'),
                                 headers={'Content-Type': 'application/json', 'User-Agent': 'ffxiv-fashion-report'})
    urllib.request.urlopen(req, timeout=30).read()
    with open(state_path, 'w', encoding='utf-8') as f:
        json.dump({'patch': idx['patch']}, f)
    print(f'announced skill changes for patch {idx["patch"]}')


if __name__ == '__main__':
    main()
