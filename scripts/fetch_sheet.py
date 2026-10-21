"""Download the FF14 時尚品鑑 deduction sheet from Tencent Docs as raw cell grids.

Usage: python scripts/fetch_sheet.py <out_dir>
Writes <out_dir>/<tab_id>.json as {row: {col: value}} for the tabs in TABS.
"""
import json
import os
import sys
import urllib.request

DOC = 'DY2lCeEpwemZESm5q'
TABS = {'BB08J2': '（电脑端）时尚品鉴', 'dewveu': '（电脑端）本期推测'}
CHUNK = 200


def fetch(tab, start, end):
    url = (f'https://docs.qq.com/dop-api/opendoc?tab={tab}&u=&noEscape=1&enableSmartsheetSplit=1'
           f'&id={DOC}&normal=1&outformat=1&startrow={start}&endrow={end}&wb=1&nowb=0&callback=cb&xsrf=')
    req = urllib.request.Request(url, headers={
        'User-Agent': 'Mozilla/5.0',
        'Referer': f'https://docs.qq.com/sheet/{DOC}',
    })
    text = urllib.request.urlopen(req, timeout=60).read().decode('utf-8')
    return json.loads(text[text.index('(') + 1:text.rindex(')')])


def cells(payload, tab):
    """Pull {(row, col): value} for one tab out of an opendoc payload."""
    out = {}
    for group in payload['clientVars']['collab_client_vars']['initialAttributedText']['text'][0]:
        for op in group:
            c = op['c']
            if op['t'] != 3 or not isinstance(c[0], list) or c[0][0] != tab:
                continue
            _, r0, _, c0, c1 = c[0]
            width = c1 - c0 + 1
            for key, cell in c[1].items():
                if '2' in cell:
                    i = int(key)
                    out[(r0 + i // width, c0 + i % width)] = cell['2'][1]
    return out


def main():
    out_dir = sys.argv[1]
    os.makedirs(out_dir, exist_ok=True)
    for tab in TABS:
        first = fetch(tab, 0, 60)
        max_row = first['clientVars']['collab_client_vars']['maxRow']
        grid = cells(first, tab)
        for start in range(60, max_row, CHUNK):
            grid.update(cells(fetch(tab, start, start + CHUNK), tab))
        if not grid:
            sys.exit(f'tab {tab}: no cells returned; the sheet layout or API may have changed')
        rows = {}
        for (r, c), v in sorted(grid.items()):
            rows.setdefault(str(r), {})[str(c)] = v
        with open(os.path.join(out_dir, f'{tab}.json'), 'w', encoding='utf-8') as f:
            json.dump(rows, f, ensure_ascii=False, indent=0)
        print(f'{tab} ({TABS[tab]}): {max_row} rows, {len(grid)} cells')


if __name__ == '__main__':
    main()
