"""Collect 游玩C哩酱's weekly Fashion Report videos from bilibili.

Usage: python scripts/fetch_bilibili.py <out_dir> [--all]

The sheet's editors post a video every week whose description lists each slot's
answers with where to get them, and whose pinned/own comment carries the dye guide
(【全部位染色攻略】: per slot, the colour family for +1 and the exact colour for +2).
The sheet itself has no dye answers, so this is where they come from.

Writes <out_dir>/videos.json as {period: {bvid, aid, title, pubdate, desc, dye}}.
Without --all only the newest page of videos is checked; weeks already cached with
a dye comment are skipped either way once the video is a week old.
"""
import http.cookiejar
import json
import os
import re
import sys
import time
import urllib.request

MID = 15503317
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
TITLE = re.compile(r'时尚品鉴.*?第\s*(\d+)\s*期')
DYE_MARK = '染色攻略'

jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def get(url, tries=5):
    delay = 3
    for _ in range(tries):
        req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json'})
        try:
            body = opener.open(req, timeout=30).read().decode('utf-8')
            data = json.loads(body)
            if data.get('code') == 0:
                return data['data']
            if data.get('code') == -404:
                return None
            print(f'  {url}: code {data.get("code")} {data.get("message")}', file=sys.stderr)
        except Exception as e:  # 412 when rate limited, or a non-JSON block page
            print(f'  {url}: {e}', file=sys.stderr)
        time.sleep(delay)
        delay *= 2
    return None


def list_videos(all_pages):
    out, pn = [], 1
    while True:
        data = get(f'https://api.bilibili.com/x/series/recArchivesByKeywords?mid={MID}&keywords=&ps=50&pn={pn}')
        if not data:
            break
        archives = data.get('archives') or []
        out += archives
        if not all_pages or not archives or pn * 50 >= data['page']['total']:
            break
        pn += 1
        time.sleep(1.5)
    return out


def dye_comment(aid):
    """The uploader's own comment that contains the dye guide, if any."""
    for sort in (1, 0):  # hot first (pinned guide usually tops it), then newest
        data = get(f'https://api.bilibili.com/x/v2/reply?oid={aid}&type=1&sort={sort}&ps=20')
        if not data:
            return None
        top = (data.get('upper') or {}).get('top')
        replies = ([top] if top else []) + (data.get('replies') or [])
        for r in replies:
            if int(r.get('mid', 0)) == MID and DYE_MARK in r['content']['message']:
                return r['content']['message']
        time.sleep(1.2)
    return None


def main():
    out_dir = sys.argv[1]
    all_pages = '--all' in sys.argv
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, 'videos.json')
    cache = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
    cache = {k: v for k, v in cache.items() if '手游' not in v.get('title', '')}

    get('https://api.bilibili.com/x/frontend/finger/spi')  # sets buvid cookies
    videos = list_videos(all_pages)
    print(f'{len(videos)} videos listed')
    view_ok = True
    for v in videos:
        m = TITLE.search(v['title'])
        if not m or '手游' in v['title']:  # the uploader also covers the mobile game
            continue
        period = m.group(1)
        old = cache.get(period)
        # The dye comment can be posted or finished days after the video, so keep
        # rechecking this week's video; older ones won't change.
        age = time.time() - v['pubdate']
        settled = old and age > (7 if old.get('dye') else 14) * 86400
        # bilibili refuses the full-description call from GitHub's machines, so after two weeks
        # a video counts as done even with only the list's 255-character description.
        if old and old.get('bvid') == v['bvid'] and settled and (old.get('full_desc') or age > 14 * 86400):
            continue
        entry = {'bvid': v['bvid'], 'aid': v['aid'], 'title': v['title'], 'pubdate': v['pubdate'],
                 'desc': v.get('desc', '')}
        # The list's desc is cut at 255 chars; keep the full one we have if the view call fails.
        if old and old.get('bvid') == v['bvid'] and old.get('full_desc'):
            entry['desc'], entry['full_desc'] = old['desc'], True
        if view_ok:
            time.sleep(1.2)
            view = get(f'https://api.bilibili.com/x/web-interface/wbi/view?bvid={v["bvid"]}', tries=2)
            if view is None:   # refused once means refused for this run; don't spend ~95 s per video retrying
                view_ok = False
            elif view.get('desc'):
                entry['desc'], entry['full_desc'] = view['desc'], True
        time.sleep(1.2)
        entry['dye'] = dye_comment(v['aid']) or (old or {}).get('dye')
        cache[period] = entry
        print(f'{period}: desc {len(entry["desc"])} chars, dye {"yes" if entry["dye"] else "no"}')
        with open(path, 'w', encoding='utf-8') as f:
            json.dump(dict(sorted(cache.items(), key=lambda kv: -int(kv[0]))), f, ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
