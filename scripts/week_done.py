"""Tell the scheduled workflow whether this week is already complete.

Usage: python scripts/week_done.py <data_dir> <discord-state.json>
Prints done=true or done=false (for $GITHUB_OUTPUT).

A week is complete once the site has all its dye answers (weapon plus the five
armour slots) and Discord has been told about them. Until then every scheduled
run does the full update; after that the runs skip straight to the end until
the next weekly reset (Tuesday 16:00 UTC+8).
"""
import datetime
import json
import os
import sys

FIRST_CN_PERIOD = 16                                   # same as build_weeks.py
FIRST_RESET = datetime.datetime(2018, 5, 15, 8, tzinfo=datetime.timezone.utc)
DYE_SLOTS = 6                                          # weapon + head, body, hands, legs, feet


def current_period(now):
    return FIRST_CN_PERIOD + (now - FIRST_RESET) // datetime.timedelta(weeks=1)


def main():
    data_dir, state_path = sys.argv[1:3]
    period = current_period(datetime.datetime.now(datetime.timezone.utc))
    weeks = json.load(open(f'{data_dir}/weeks.json', encoding='utf-8'))['weeks']
    state = json.load(open(state_path, encoding='utf-8')) if os.path.exists(state_path) else {}
    top = weeks[0] if weeks else {}
    done = top.get('period', 0) >= period and len(top.get('dyes') or []) >= DYE_SLOTS \
        and state.get('period') == top['period'] and state.get('dyes')
    print(f'done={"true" if done else "false"}')
    print(f'week {period}: site has {top.get("period")} with {len(top.get("dyes") or [])} dyes, '
          f'Discord state {state.get("period")}/{state.get("dyes")}', file=sys.stderr)


if __name__ == '__main__':
    main()
