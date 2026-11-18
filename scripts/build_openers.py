"""Turn scripts/openers.py into site/data/jobs/openers.json with the 繁中 skills.

Usage: python scripts/build_openers.py <teamcraft json dir> <site/data dir>

Run after build_jobs.py. Each English name is looked up among the job's own skills
(site/data/jobs/<ABBR>.json) by Teamcraft's actions.json; role actions (即刻詠唱 etc.)
fall back to all actions. A job whose opener names a skill the 繁中 data doesn't have
is left out (and printed), so a later patch can't show a step that no longer exists.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from openers import OPENERS, page  # noqa: E402

ROLE_ACTIONS = {'Swiftcast': 7561, 'True North': 7546, 'Peloton': 7557}
SPECIAL = {'POTION': '爆發藥', 'STEP': '舞步'}


def main():
    tc, site = sys.argv[1:3]
    en = json.load(open(os.path.join(tc, 'actions.json'), encoding='utf-8'))
    tw = json.load(open(os.path.join(tc, 'tw', 'tw-actions.json'), encoding='utf-8'))
    idx = json.load(open(os.path.join(site, 'jobs', 'index.json'), encoding='utf-8'))
    out = {}
    for abbr, o in OPENERS.items():
        job = json.load(open(os.path.join(site, 'jobs', f'{abbr}.json'), encoding='utf-8'))
        ids = {}
        for a in job['actions']:
            name = en.get(str(a['id']), {}).get('en')
            if name:
                ids.setdefault(name.lower(), a['id'])
        missing = []

        def tok(name):
            if name in SPECIAL:
                return {'n': SPECIAL[name]}
            alts = []
            for part in name.split('|'):
                if part.lower() in ids:
                    alts.append(ids[part.lower()])
                elif part in ROLE_ACTIONS and tw.get(str(ROLE_ACTIONS[part]), {}).get('tw'):
                    alts.append({'n': tw[str(ROLE_ACTIONS[part])]['tw']})
                else:
                    missing.append(part)
            return alts[0] if len(alts) == 1 else {'or': alts}

        entry = {'patch': o['img'], 'src': page(abbr), 'pre': [tok(n) for n in o['pre']],
                 'steps': [[tok(g), [tok(w) for w in ws]] for g, ws in o['steps']]}
        if missing:
            print(f'{abbr}: not in the 繁中 {idx["patch"]} skills, opener left out: {", ".join(sorted(set(missing)))}')
            continue
        out[abbr] = entry
    with open(os.path.join(site, 'jobs', 'openers.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print(f'wrote openers for {len(out)} jobs')


if __name__ == '__main__':
    main()
