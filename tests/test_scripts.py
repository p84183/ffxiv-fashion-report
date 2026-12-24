"""Pipeline script tests. Run: python -m unittest discover tests"""
import datetime as dt
import json
import os
import sys
import unittest

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
import build_weeks  # noqa: E402
import fetch_youwanc  # noqa: E402
import notify_discord  # noqa: E402
import notify_news  # noqa: E402
import week_done  # noqa: E402


def data(name):
    with open(os.path.join(ROOT, 'site', 'data', name), encoding='utf-8') as f:
        return json.load(f)


class Parsing(unittest.TestCase):
    def test_answer_shorthand(self):
        names = [('半熊革御敌衬裤', 1), ('半熊革制敌衬裤', 2), ('隆卡御敌战甲', 3), ('棉布腿套', 4)]
        self.assertEqual(build_weeks.match_answer('半熊革御敌/制敌衬裤 隆卡XX战甲', names), [1, 2, 3])

    def test_cut_description_drops_last_block(self):
        desc = '【头部】\n提示内容：甲\n道具一（商店）\n\n【身体】\n提示内容：乙\n道具二（兑'
        self.assertEqual(list(build_weeks.parse_desc(desc)), ['head', 'body'])
        self.assertEqual(list(build_weeks.parse_desc(desc, full=False)), ['head'])

    def test_dye_lines(self):
        dyes, _ = build_weeks.parse_dye('头部：紫-莲花粉（NPC霞，216g）', {'莲花粉': {'id': 9}})
        self.assertEqual([(d['slot'], d['stain'], d['note']) for d in dyes], [('head', 9, 'NPC霞，216g')])

    def test_maintenance_over_new_year(self):
        m = notify_news.maintenance('維護時間 01/02 22:00 ~ 06:00', '2026-12-30')
        self.assertEqual((m['start'][:16], m['end'][:16]), ('2027-01-02T22:00', '2027-01-03T06:00'))

    def test_snapshot_gap_rejected(self):
        with self.assertRaises(ValueError):
            fetch_youwanc.validate({'history': [{'period': 1}, {'period': 3}], 'metadata': {'latestPeriod': 3}})

    def test_period_changes_at_reset(self):
        reset = dt.datetime(2026, 12, 22, 8, tzinfo=dt.timezone.utc)
        self.assertEqual(week_done.current_period(reset), 465)
        self.assertEqual(week_done.current_period(reset - dt.timedelta(seconds=1)), 464)

    def test_gil_shop_is_easiest(self):
        shop = {'src': [{'t': 'shop', 'npc': [['商人']], 'cost': [['金幣', 40]]}]}
        craft = {'src': [{'t': 'craft', 'job': '裁縫師', 'lv': 1}]}
        self.assertLess(notify_discord.ease(shop), notify_discord.ease(craft))


class SiteData(unittest.TestCase):
    def test_tw_names_are_the_clients_own(self):
        items = data('items.json')
        self.assertEqual((items['6110']['n'], items['5745']['n']), ('游擊王冠', '台地紅染劑'))
        self.assertNotIn('notw', items['6110'])
        self.assertIn('notw', items['52254'])        # 通用染劑 (7.5) isn't on the 繁中 server


if __name__ == '__main__':
    unittest.main()
