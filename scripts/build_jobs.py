"""Build the site's 職業技能 data: every combat job's actions, combos and patch changes.

Usage: python scripts/build_jobs.py <datamining-cn git repo> <teamcraft json dir> <site/data dir>

- Names and descriptions come from Teamcraft's 繁中 (tw/) files, i.e. the 繁中 client.
- Levels, combos, cast/recast times and charges come from thewakingsands/ffxiv-datamining-cn
  (Action.csv), taken at the commit of the same patch as the 繁中 data: the repo's
  history labels commits "patch 7.3" etc., and the patch whose skill descriptions
  match the 繁中 ones best is the one the 繁中 data is on. (The mainland server is a
  year ahead, so its newest files would be wrong for 繁中.)
- Changes: the same files at the previous labelled patch, compared action by action.
  Description changes are shown with the 繁中 wording where the lines line up.

The repo only needs history and blobs for a few files:
  git clone --filter=blob:none --no-checkout https://github.com/thewakingsands/ffxiv-datamining-cn.git
Writes <site/data>/jobs/index.json and one <ABBR>.json per job.
"""
import csv
import difflib
import io
import json
import os
import re
import subprocess
import sys

from opencc import OpenCC

TO_TW = OpenCC('s2tw').convert
ICON_BASE = 'https://v2.xivapi.com'
LEVEL = 100            # descriptions are shown for a max-level character
CATEGORY = {'2': '魔法', '3': '戰技', '4': '能力'}
GCD_GROUP = '58'       # CooldownGroup shared by every weaponskill and spell
# The csv headers of ClassJob.csv drift between versions, so roles are listed here.
ROLE = {**dict.fromkeys([19, 21, 32, 37], '防護職業'), **dict.fromkeys([24, 28, 33, 40], '治療職業'),
        **dict.fromkeys([20, 22, 30, 34, 39, 41], '近戰職業'), **dict.fromkeys([23, 31, 38], '遠程物理職業'),
        **dict.fromkeys([25, 27, 35, 42], '遠程魔法職業')}
# Combat jobs by ClassJob id, in the game's own order; 36 (青魔道士) is a limited job and left out.
JOBS = [19, 21, 32, 37, 24, 28, 33, 40, 20, 22, 30, 34, 39, 41, 23, 31, 38, 25, 27, 35, 42]
ABBR = {19: 'PLD', 20: 'MNK', 21: 'WAR', 22: 'DRG', 23: 'BRD', 24: 'WHM', 25: 'BLM', 27: 'SMN',
        28: 'SCH', 30: 'NIN', 31: 'MCH', 32: 'DRK', 33: 'AST', 34: 'SAM', 35: 'RDM', 37: 'GNB',
        38: 'DNC', 39: 'RPR', 40: 'SGE', 41: 'VPR', 42: 'PCT'}


def git(repo, *args):
    return subprocess.run(['git', '-C', repo, *args], check=True, capture_output=True, text=True).stdout


def table(repo, commit, name):
    """A datamining CSV at a commit → (header, {id: row})."""
    rows = list(csv.reader(io.StringIO(git(repo, 'show', f'{commit}:{name}').lstrip('﻿'))))
    return rows[1], {r[0]: r for r in rows[3:]}


def col(header, name):
    return header.index(name)


def patches(repo):
    """[(patch, commit)] oldest first, from commit messages like "ver 2025.09.03 patch 7.3"."""
    out = []
    for line in git(repo, 'log', '--format=%h %s', '--', 'ActionTransient.csv').splitlines():
        m = re.search(r'patch (\d+\.\d+)', line)
        if m:
            out.append((m.group(1), line.split()[0]))
    return sorted(out, key=lambda p: float(p[0]))   # 7.05 < 7.1 < 7.11 < 7.2 < 7.25


def cond(c, job, lv):
    m = re.fullmatch(r'(Equal|GreaterThanOrEqualTo)\(PlayerParameter\((\d+)\),(\d+)\)', c)
    if not m:
        raise ValueError(f'unknown condition {c}')
    op, param, v = m.group(1), int(m.group(2)), int(m.group(3))
    x = job if param == 68 else lv      # 68 = the player's job; 69/72 = levels
    return x == v if op == 'Equal' else x >= v


def render(text, job, lv=LEVEL):
    """Game description markup → plain text for <job> at level <lv>."""
    text = re.sub(r'<(UIForeground|UIGlow)>[0-9A-F]*</\1>', '', text or '').replace('<Indent/>', '')
    out, stack, pos = [], [], 0
    for m in re.finditer(r'<If\((.*?)\)>|<Else/>|</If>', text):
        if all(stack):
            out.append(text[pos:m.start()])
        tag = m.group(0)
        if tag.startswith('<If'):
            stack.append(cond(m.group(1), job, lv))
        elif tag == '<Else/>':
            stack[-1] = not stack[-1]
        else:
            stack.pop()
        pos = m.end()
    out.append(text[pos:])
    return re.sub(r'<[^>]+>', '', ''.join(out)).strip()


def numbers(s):
    return re.findall(r'\d+(?:\.\d+)?', s)


def job_actions(header, actions, cjc):
    """{job: [action row]} for PvE job actions (not role actions, limit breaks, PvP)."""
    c = {k: col(header, k) for k in ('Name', 'ActionCategory', 'ClassJobLevel', 'IsRoleAction', 'IsPvP', 'ClassJobCategory')}
    cjc_head, cjc_rows = cjc
    job_col = {j: cjc_head.index(ABBR[j]) for j in JOBS}
    out = {j: [] for j in JOBS}
    for row in actions.values():
        if (not row[c['Name']] or row[c['IsPvP']] == 'True' or row[c['IsRoleAction']] == 'True'
                or row[c['ActionCategory']] not in CATEGORY or int(row[c['ClassJobLevel']] or 0) < 1):
            continue
        cat = cjc_rows.get(row[c['ClassJobCategory']])
        if not cat:
            continue
        jobs = [j for j in JOBS if cat[job_col[j]] == 'True']
        if 1 <= len(jobs) <= 2:            # 2 = a class shared by two jobs (秘術師 → 召喚士, 學者)
            for j in jobs:
                out[j].append(row)
    return out


def main():
    repo, tc, site = sys.argv[1:4]
    load = lambda n: json.load(open(os.path.join(tc, n), encoding='utf-8'))
    tw_names = load('tw/tw-actions.json')
    tw_desc = load('tw/tw-action-descriptions.json')
    job_names = load('tw/tw-job-name.json')
    icons = load('action-icons.json')

    labelled = patches(repo)[-8:]
    # Which patch is the 繁中 data on? Compare the numbers in every job action's description.
    scores = []
    for patch, commit in labelled:
        head, acts = table(repo, commit, 'Action.csv')
        _, trans = table(repo, commit, 'ActionTransient.csv')
        cjc = table(repo, commit, 'ClassJobCategory.csv')
        per_job = job_actions(head, acts, cjc)
        score = total = 0
        for j, rows in per_job.items():
            for r in rows:
                tw = (tw_desc.get(r[0]) or {}).get('tw')
                if tw and r[0] in trans:
                    total += 1
                    score += numbers(render(tw, j)) == numbers(render(trans[r[0]][1], j))
        print(f'patch {patch} ({commit}): {score}/{total} descriptions match the 繁中 data')
        scores.append((score, patch, commit))
    top = max(s for s, _, _ in scores)
    tied = [(p, c) for s, p, c in scores if s == top]
    # Patches that changed no skill numbers (7.3 and 7.35 both match) can't be told apart this
    # way. Take the newest of them that the 繁中 servers have announced (maintenance posts say
    # 「更新至 7.3 版本」, see notify_news.py) or that the site already showed; else the oldest.
    known = []
    try:
        known += [p['maint']['patch'] for p in json.load(open(os.path.join(site, 'news.json'), encoding='utf-8'))['posts']
                  if (p.get('maint') or {}).get('patch')]
    except (OSError, ValueError, KeyError):
        pass
    try:
        known.append(json.load(open(os.path.join(site, 'jobs', 'index.json'), encoding='utf-8'))['patch'])
    except (OSError, ValueError, KeyError):
        pass
    cap = max((float(k) for k in known), default=0)
    patch, commit = ([t for t in tied if float(t[0]) <= cap] or tied[:1])[-1]
    idx = [p for p, _ in labelled].index(patch)
    prev, prev_commit = labelled[idx - 1] if idx else (None, None)
    print(f'繁中 data = patch {patch}; changes from {prev}')

    head, acts = table(repo, commit, 'Action.csv')
    _, trans = table(repo, commit, 'ActionTransient.csv')
    per_job = job_actions(head, acts, table(repo, commit, 'ClassJobCategory.csv'))
    # Traits that turn one action into another at a higher level ("毒咬箭变为烈毒咬箭").
    # A max-level character only has the later one, so the earlier one is marked.
    _, traits = table(repo, commit, 'TraitTransient.csv')
    # Only plain "X变为Y" clauses count: "效果时间内，X变为Y", "发动X后，X变为Y" or a trait with a
    # 发动条件 is a temporary swap (procs, Bahamut/Phoenix, 繪靈法師's hammer combo), not an upgrade.
    # Each trait only applies to its own job (秘術師's 「毁灭变为毁坏」 is 召喚士's, not 學者's).
    # Trait.csv's header drifts from its data, so find the ClassJobCategory column from two
    # known traits (學者's 炎法精通 = category 29, 秘術師's 毁灭精通 = 69).
    _, trait_rows = table(repo, commit, 'Trait.csv')
    cat_col = next((k for k in range(len(trait_rows['214']))
                    if trait_rows['214'][k] == '29' and trait_rows['217'][k] == '69'), None)
    if cat_col is None:
        sys.exit('Trait.csv: cannot find the ClassJobCategory column; check the file')
    cjc_head, cjc_rows = table(repo, commit, 'ClassJobCategory.csv')
    upgrades_cn = {j: set() for j in JOBS}
    for r in traits.values():
        cat = cjc_rows.get(trait_rows.get(r[0], [''] * (cat_col + 1))[cat_col])
        trait_jobs = [j for j in JOBS if cat and cat[cjc_head.index(ABBR[j])] == 'True']
        text = render(r[1], 0)
        if '变为' not in text or '发动条件' in text:
            continue
        for line in text.split('\n'):
            parts = re.split('[，、]', line)
            for k, part in enumerate(parts):
                if '变为' in part and not (k and parts[k - 1].endswith(('内', '中', '时', '后'))):
                    x, _, y = part.partition('变为')
                    for j in trait_jobs:
                        upgrades_cn[j].add((x.strip(), y.strip()))
    if prev_commit:
        old_head, old_acts = table(repo, prev_commit, 'Action.csv')
        _, old_trans = table(repo, prev_commit, 'ActionTransient.csv')
    c = {k: col(head, k) for k in ('ActionCategory', 'ClassJobLevel', 'Action{Combo}', 'Cast<100ms>',
                                  'Recast<100ms>', 'CooldownGroup', 'AdditionalCooldownGroup', 'MaxCharges', 'IsPlayerAction')}
    oc = {k: col(old_head, k) for k in c} if prev_commit else None
    # The csv headers sometimes drift from the data; check them on a known action
    # (先鋒劍: level 1 weaponskill, 2.5s recast) before trusting them.
    for h, rows in [(c, acts)] + ([(oc, old_acts)] if oc else []):
        fb = rows['9']
        if (fb[h['ClassJobLevel']], fb[h['ActionCategory']], fb[h['Recast<100ms>']]) != ('1', '3', '25'):
            sys.exit('Action.csv columns are not where the header says; check the column names')
    _, cj_rows = table(repo, commit, 'ClassJob.csv')

    def fields(row, cols):
        return {
            'lv': int(row[cols['ClassJobLevel']]),
            'cast': int(row[cols['Cast<100ms>']]) / 10,
            'recast': int(row[cols['Recast<100ms>']]) / 10,
            'charges': int(row[cols['MaxCharges']] or 0),
            'combo': int(row[cols['Action{Combo}']] or 0),
        }

    out_dir = os.path.join(site, 'jobs')
    os.makedirs(out_dir, exist_ok=True)
    index = []
    for j in JOBS:
        rows = sorted(per_job[j], key=lambda r: (int(r[c['ClassJobLevel']]), int(r[0])))
        ids = {r[0] for r in rows}
        name = lambda i: (tw_names.get(i) or {}).get('tw') or TO_TW(acts[i][1])
        by_cn = {}
        for r in rows:
            by_cn.setdefault(r[1], []).append(r)
        # A skill can be upgraded more than once (勁風 → 中勁風 at 46 → 天輝 at 72): it turns into the
        # lowest-level one, and each of those into the next.
        lv_of = lambda r: int(r[c['ClassJobLevel']])
        upgrade = {}
        for x in sorted({x for x, _ in upgrades_cn[j]}):
            for xr in by_cn.get(x, []):   # same-name variants all upgrade
                later = sorted({yr[0]: yr for x2, y in upgrades_cn[j] if x2 == x for yr in by_cn.get(y, [])
                                if lv_of(yr) > lv_of(xr)}.values(), key=lambda yr: (lv_of(yr), int(yr[0])))
                for a_, b_ in zip([xr] + later, later):
                    upgrade.setdefault(a_[0], b_)
        actions, changed = [], 0
        for r in rows:
            i = r[0]
            f = fields(r, c)
            gcd = r[c['CooldownGroup']] == GCD_GROUP or r[c['AdditionalCooldownGroup']] == GCD_GROUP
            tw = (tw_desc.get(i) or {}).get('tw')
            desc = render(tw, j) if tw else TO_TW(render(trans.get(i, ['', ''])[1], j))
            a = {'id': int(i), 'n': name(i), 'cat': CATEGORY[r[c['ActionCategory']]], 'gcd': gcd, **f, 'desc': desc}
            if r[c['IsPlayerAction']] != 'True':
                a['alt'] = True      # only appears in place of another skill (can't go on the hotbar)
            if f['combo'] and str(f['combo']) not in ids:
                a['combo'] = 0       # combos from actions that aren't this job's (none expected)
            if i in upgrade:
                u = upgrade[i]
                a['up'] = {'id': int(u[0]), 'n': name(u[0]), 'lv': int(u[c['ClassJobLevel']])}
            icon = icons.get(i)
            if icon:
                a['icon'] = ICON_BASE + icon.replace('_hr1.tex', '.tex')
            # What the previous patch had.
            if prev_commit:
                if i not in old_acts:
                    a['change'] = {'new': True}
                else:
                    of = fields(old_acts[i], oc)
                    diff = {k: [of[k], f[k]] for k in f if of[k] != f[k] and k != 'combo'}
                    if of['combo'] != f['combo']:
                        diff['combo'] = [name(str(of['combo'])) if of['combo'] else '無',
                                         name(str(f['combo'])) if f['combo'] else '無']
                    old_lines = TO_TW(render(old_trans.get(i, ['', ''])[1], j)).split('\n')
                    new_cn = render(trans.get(i, ['', ''])[1], j).split('\n')
                    new_lines = desc.split('\n')
                    lines = []
                    new_tw_cn = [TO_TW(x) for x in new_cn]
                    tw_ok = len(new_cn) == len(new_lines)   # the 繁中 lines line up with the mainland ones
                    # Line up old and new lines (a removed or split line doesn't shift the rest).
                    sm = difflib.SequenceMatcher(None, old_lines, new_tw_cn, autojunk=False)
                    for op, a1, a2, b1, b2 in sm.get_opcodes():
                        if op == 'equal':
                            continue
                        olds, news = old_lines[a1:a2], list(range(b1, b2))
                        if op == 'replace' and len(olds) == len(news):
                            pairs = [([o], [k]) for o, k in zip(olds, news)]
                        else:                       # a line split or merged: compare them joined
                            pairs = [(olds, news)]
                        for os_, ks in pairs:
                            o = '　'.join(os_)
                            n_cn = '　'.join(new_tw_cn[k] for k in ks)
                            n = '　'.join(new_lines[k] for k in ks) if tw_ok else n_cn
                            # Same wording, other numbers: show the old line in 繁中 words too.
                            if o and tw_ok and re.sub(r'\d+', '#', o) == re.sub(r'\d+', '#', n_cn) \
                                    and len(numbers(n)) == len(numbers(o)):
                                nums = iter(re.findall(r'\d+', o))
                                o = re.sub(r'\d+', lambda _: next(nums), n)
                            lines.append([o, n])
                    if diff or lines:
                        a['change'] = {**({'fields': diff} if diff else {}), **({'lines': lines} if lines else {})}
            changed += 'change' in a
            actions.append(a)
        jname = job_names.get(str(j), {}).get('tw') or TO_TW(cj_rows[str(j)][1])
        if len(actions) < 20:   # every job has 30+; fewer means the upstream format changed (the workflow restores the old files)
            sys.exit(f'{ABBR[j]}: only {len(actions)} actions, upstream data changed?')
        data = {'id': j, 'abbr': ABBR[j], 'name': jname, 'actions': actions}
        with open(os.path.join(out_dir, f'{ABBR[j]}.json'), 'w', encoding='utf-8') as fh:
            json.dump(data, fh, ensure_ascii=False, separators=(',', ':'))
        index.append({'id': j, 'abbr': ABBR[j], 'name': jname, 'role': ROLE[j], 'changes': changed})
    with open(os.path.join(out_dir, 'index.json'), 'w', encoding='utf-8') as fh:
        json.dump({'patch': patch, 'prev': prev, 'level': LEVEL, 'jobs': index}, fh, ensure_ascii=False, indent=1)
    print(f'wrote {len(index)} jobs; {sum(e["changes"] for e in index)} actions changed since {prev}')


if __name__ == '__main__':
    main()
