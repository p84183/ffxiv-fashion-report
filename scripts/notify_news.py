"""Summarise the 繁中 official site's announcements for the site and Discord.

Usage: DISCORD_WEBHOOK_URL=... [SITE_URL=...] \
       python scripts/notify_news.py <state.json> <site/data/news.json>

Reads the first two pages of https://www.ffxiv.com.tw/web/news/news_list.aspx
plus the first page of the 維護 category, and opens each maintenance post to read
its 維護時間. Writes the recent posts to news.json (only when something changed,
so an idle run commits nothing) and posts to Discord:
  - once for posts it hasn't seen before (the very first run only lists the
    game maintenances still ahead, instead of replaying the whole page);
  - once more when a game maintenance starts within the next REMIND_HOURS.
Pinned posts (guides, old notices) are left out. Without DISCORD_WEBHOOK_URL it
prints what it would send and leaves <state.json> alone.
"""
import datetime as dt
import html
import json
import os
import re
import sys
import urllib.request

import jsonfile

BASE = 'https://www.ffxiv.com.tw/web/news/'
LISTS = ['news_list.aspx', 'news_list.aspx?page=2', 'news_list.aspx?category=3']
TZ = dt.timezone(dt.timedelta(hours=8))   # the official site writes Taiwan time
CATEGORY = {'event': '活動', 'update': '更新', 'maintain': '維護', 'other': '其他'}
KEEP = 20            # posts kept in news.json
REMIND_HOURS = 24    # remind about a maintenance starting within this many hours
WEEKDAY = '一二三四五六日'


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (ffxiv-fashion-report)'})
    return urllib.request.urlopen(req, timeout=30).read().decode('utf-8')


def text(fragment):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', fragment))).strip()


def parse_list(page):
    """Each row: <div class="item"> … news_id, type <cat>, title (link), publish_date."""
    posts = []
    for block in page.split('<div class="item">')[1:]:
        m = re.search(r'class="news_id">(\d+)<.*?class="type (\w+)".*?class="title[^"]*">(.*?)</div>'
                      r'.*?class="publish_date">([^<]*)<', block, re.S)
        if not m:
            continue
        num, cat, title_html, date = m.groups()
        code = re.search(r'news_content\.aspx\?id=(\w+)', title_html)
        if not code:
            continue
        posts.append({
            'num': int(num), 'id': code.group(1), 'cat': cat,
            'title': text(re.sub(r'<span class="badge[^"]*">.*?</span>', '', title_html)),
            'date': date.strip().replace('/', '-'),
            'pinned': 'badge top' in title_html,
        })
    return posts


def body_text(page):
    """The post's own text: between the view counter and 回列表."""
    page = re.sub(r'<script.*?</script>|<style.*?</style>', '', page, flags=re.S)
    m = re.search(r'閱覽數(.*?)回列表', text(page))
    return m.group(1) if m else ''


TIME_RE = re.compile(r'維護時間\s*(\d{1,2})/(\d{1,2})\s*(\d{1,2})[:：](\d{2})\s*[~～\-－]\s*'
                     r'(?:(\d{1,2})/(\d{1,2})\s*)?(\d{1,2})[:：](\d{2})')


def maintenance(body, published):
    """維護時間 MM/DD HH:MM ~ [MM/DD] HH:MM → ISO start/end in Taiwan time."""
    m = TIME_RE.search(body)
    if not m:
        return None
    mo, d, h, mi, mo2, d2, h2, mi2 = m.groups()
    pub = dt.date.fromisoformat(published)

    def at(month, day, hour, minute):
        year = pub.year + (1 if int(month) < pub.month - 6 else 0)   # posted in Dec for Jan
        return dt.datetime(year, int(month), int(day), int(hour), int(minute), tzinfo=TZ)

    start = at(mo, d, h, mi)
    end = at(mo2 or mo, d2 or d, h2, mi2)
    if end <= start:
        end += dt.timedelta(days=1)   # runs past midnight without saying the date
    out = {'start': start.isoformat(), 'end': end.isoformat()}
    patch = re.search(r'更新至\s*(\d+\.\d+)\s*版', body)   # 「本次將更新至 7.3 版本」
    if patch:
        out['patch'] = patch.group(1)   # read by build_jobs.py: when the game moves to a new patch
    return out


def when(m):
    s, e = dt.datetime.fromisoformat(m['start']), dt.datetime.fromisoformat(m['end'])
    day = f'{s.month}/{s.day}（{WEEKDAY[s.weekday()]}）'
    end = f'{e:%H:%M}' if e.date() == s.date() else f'{e.month}/{e.day} {e:%H:%M}'
    return f'{day}{s:%H:%M}–{end}'


def is_game(post):
    """官網維護 only takes the website and shop down; the game stays up."""
    return '官網' not in post['title']


def line(post):
    tag = CATEGORY.get(post['cat'], '其他')
    extra = ''
    if post.get('maint'):
        extra = f'｜{when(post["maint"])}' + ('' if is_game(post) else '（只有官網，不影響遊戲）')
    return f'【{tag}】[{post["title"]}]({BASE}news_content.aspx?id={post["id"]}){extra}'


def send(url, title, desc, color, link):
    payload = {'username': 'FFXIV 小幫手・官方公告', 'embeds': [{
        'title': title, 'description': desc[:4000], 'color': color, **({'url': link} if link else {}),
    }]}
    body = json.dumps(payload, ensure_ascii=False)
    if not url:
        print('DISCORD_WEBHOOK_URL not set; would send:\n' + body)
        return
    req = urllib.request.Request(url.split('?')[0], data=body.encode('utf-8'),
                                 headers={'Content-Type': 'application/json', 'User-Agent': 'ffxiv-fashion-report'})
    urllib.request.urlopen(req, timeout=30).read()


def main():
    state_path, out_path = sys.argv[1:3]
    url = os.environ.get('DISCORD_WEBHOOK_URL')
    site = os.environ.get('SITE_URL', '').rstrip('/')
    now = dt.datetime.now(TZ)
    state = json.load(open(state_path, encoding='utf-8')) if os.path.exists(state_path) else {}
    old = json.load(open(out_path, encoding='utf-8')) if os.path.exists(out_path) else {'posts': []}
    known = {p['id']: p for p in old['posts']}

    posts, failed = {}, []
    for path in LISTS:
        try:
            for p in parse_list(get(BASE + path)):
                if not p['pinned']:
                    posts.setdefault(p['id'], p)
        except Exception as err:
            print(f'{path}: fetch failed ({err})')
            failed.append(path)
    if not posts:
        print('no posts read; keeping the last data')
        return True
    if failed:   # keep the last known posts, so a list that failed this time doesn't vanish from the site
        for p in old['posts']:
            posts.setdefault(p['id'], {**p, 'pinned': False})
    recent = sorted(posts.values(), key=lambda p: (p['date'], p['num']), reverse=True)[:KEEP]

    for p in recent:
        del p['pinned']
        if p['cat'] != 'maintain':
            continue
        # A post's time can be corrected later, but re-reading every post each run is
        # wasteful: re-read only maintenances that haven't ended yet.
        was = known.get(p['id'], {})
        prev = was.get('maint')
        if prev and dt.datetime.fromisoformat(prev['end']) < now and was.get('title') == p['title']:
            p['maint'] = prev
            continue
        try:
            m = maintenance(body_text(get(f'{BASE}news_content.aspx?id={p["id"]}')), p['date'])
        except Exception as err:
            print(f'{p["id"]}: post fetch failed ({err})')
            m = prev
        if m:
            p['maint'] = m

    if recent != old['posts']:
        with open(out_path, 'w', encoding='utf-8') as f:
            json.dump({'updated': now.isoformat(timespec='minutes'), 'posts': recent},
                      f, ensure_ascii=False, indent=1)
        print(f'wrote {len(recent)} posts to {out_path}')

    # Remember every post announced (id → publish date) rather than the highest number:
    # numbers are given when a post is drafted, so a later post can carry a lower one.
    seen = dict(state.get('seen', {}))
    cutoff = (now - dt.timedelta(days=90)).date().isoformat()   # older posts are never "new"
    reminded = set(state.get('reminded', []))
    first = not seen
    # The very first run doesn't replay the whole list, only maintenances still ahead.
    fresh = ([p for p in recent if p.get('maint') and is_game(p) and dt.datetime.fromisoformat(p['maint']['end']) > now]
             if first else [p for p in recent if p['id'] not in seen and p['date'] >= cutoff])
    soon = [p for p in recent if p.get('maint') and is_game(p) and p['id'] not in reminded
            and now < dt.datetime.fromisoformat(p['maint']['start']) <= now + dt.timedelta(hours=REMIND_HOURS)]
    link = f'{site}/#news' if site else None

    if fresh:
        send(url, '官網新公告' if not first else '官網近期維護', '\n'.join(line(p) for p in fresh)
             + '\n資料來自 FF14 繁體中文版官網。', 0x1565C0, link)
    for p in soon:
        send(url, '維護提醒', f'**{when(p["maint"])}** 維護，期間無法登入遊戲。\n'
             f'[{p["title"]}]({BASE}news_content.aspx?id={p["id"]})', 0xC62828, link)

    if url:
        # Forget posts past the cutoff; they can't come back as new.
        seen.update({p['id']: p['date'] for p in recent})
        live = {p['id'] for p in recent}   # older reminders no longer matter
        new_state = {'seen': {k: v for k, v in sorted(seen.items()) if v >= cutoff},
                     'reminded': sorted(i for i in reminded | {p['id'] for p in soon} if i in live)}
        if new_state != state:
            state = new_state
            jsonfile.save(state_path, state, ensure_ascii=False, indent=1)
    return failed


if __name__ == '__main__':
    sys.exit(1 if main() else 0)   # a failed list fails the step, so the dev channel hears of it
