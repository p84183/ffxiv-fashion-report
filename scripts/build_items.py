#!/usr/bin/env python3
"""從 Teamcraft 與國服拆包資料產生裝備、染劑的名稱與取得方式對照表。

用法: python3 scripts/build_items.py <teamcraft json 目錄> <國服 csv 目錄> <輸出目錄> [7.5 前 json 目錄]
- teamcraft 目錄即 ffxiv-teamcraft repo 的 libs/data/src/lib/json（含 tw/、zh/、db/）
- 國服 csv 目錄需含 thewakingsands/ffxiv-datamining-cn 的 Stain.csv、StainTransient.csv
- 7.5 前 json 目錄放 7.45 版的 shops.json、recipes-per-item.json，補台港澳版各色染劑的商店與製作來源
輸出 items.json（裝備與染劑道具）與 dyes.json（染色顏色 -> 所需染劑道具）。
"""
import csv
import json
import os
import sys
from collections import defaultdict

from opencc import OpenCC

_s2tw = OpenCC("s2tw").convert


def TO_TW(s):
    return _s2tw(s).replace("萄幹", "萄乾")  # OpenCC misreads 萄干棕 (raisin brown)

SRC, CN, OUT_DIR = sys.argv[1], sys.argv[2], sys.argv[3]
OLD = sys.argv[4] if len(sys.argv) > 4 else None


def load(name):
    with open(os.path.join(SRC, name), encoding="utf-8") as f:
        return json.load(f)


def load_loc(base, key):
    """合併 tw / zh / 基礎檔，回傳 id -> {tw, zh, en}。"""
    out = defaultdict(dict)
    for lang in ("tw", "zh"):
        try:
            for k, v in load(f"{lang}/{lang}-{key}.json").items():
                if v.get(lang):
                    out[k][lang] = v[lang]
        except FileNotFoundError:
            pass
    if base:
        for k, v in load(base).items():
            en = v.get("en") if isinstance(v.get("en"), str) else (v.get("name") or {}).get("en")
            if en:
                out[k]["en"] = en
    return out


def pick(d):
    return d.get("tw") or d.get("zh") or d.get("en") or ""


items_db = load("db/items-database-pages.json")
# 道具繁中名以 tw-items.json（繁中客戶端的道具表）為準：items_db 的 tw 會缺新道具，或混入簡中名。
tw_items = load("tw/tw-items.json")
for iid, it in items_db.items():
    it.setdefault("name", {})["tw"] = (tw_items.get(iid) or {}).get("tw")
slot_cats = load("equip-slot-categories.json")
item_slot = load("item-equip-slot-category.json")
item_patch = load("item-patch.json")

SLOT_ORDER = [
    ("MainHand", "主手"), ("OffHand", "副手"), ("Head", "頭部"), ("Body", "身體"),
    ("Gloves", "手部"), ("Legs", "腿部"), ("Feet", "腳部"), ("Ears", "耳飾"),
    ("Neck", "項鍊"), ("Wrists", "手鐲"), ("FingerL", "戒指"), ("FingerR", "戒指"),
]


def slot_name(cat):
    c = slot_cats.get(str(cat))
    if not c:
        return None
    for key, label in SLOT_ORDER:
        if c.get(key) == 1:
            return label
    return None


def item_name(iid):
    n = (items_db.get(str(iid)) or {}).get("name") or {}
    return n


# ---- 選出要輸出的物品：可裝備的外觀類 + 染劑 ----
targets = {}
for iid, it in items_db.items():
    n = it.get("name") or {}
    if not (n.get("zh") or n.get("tw") or n.get("en")):
        continue
    # "equipable" is only set on gear with stats; glamour-only pieces (冬意毛衣 etc.)
    # lack it, so go by the equip slot instead.
    s = slot_name(item_slot.get(iid) or it.get("equipSlotCategory"))
    if s:
        targets[iid] = {"slot": s}
    elif (n.get("zh") or "").endswith("染剂") or (n.get("en") or "").endswith(" Dye"):
        targets[iid] = {"slot": "染劑"}

# ---- 其他名稱表 ----
npcs = load("db/npcs-database-pages.json")
places = load_loc("places.json", "places")
instances = load_loc("instances.json", "instances")
quests = load_loc(None, "quests")
for k, v in load("quests.json").items():
    en = (v.get("name") or {}).get("en")
    if en:
        quests[k]["en"] = en
mobs = load_loc("mobs.json", "mobs")
achievements = load_loc("achievements.json", "achievements")
jobs = load_loc(None, "job-name")
shop_names = load_loc(None, "shops")


# 三大主城（利姆薩・羅敏薩、格里達尼亞、烏爾達哈）的地點 ID，主城的商人排在前面。
CITY_ZONES = {"28", "29", "40", "41", "52", "53"}
CITY_PLACES = {pick(places.get(z, {})) for z in CITY_ZONES}


def npc_info(nid):
    """[名稱, 地點, x, y]，三大主城的商人多一欄頭銜；沒有位置資料的只有 [名稱]。"""
    n = npcs.get(str(nid))
    if not n:
        return None
    name = n.get("tw") or n.get("zh") or n.get("en")
    if not name:
        return None
    pos = n.get("position")
    if pos:
        info = [name, pick(places.get(str(pos["zoneid"]), {})), round(pos["x"], 1), round(pos["y"], 1)]
        # 主城的商人很多，附上頭銜（武器商、防具商…）比較好找。
        title = n.get("title") or {}
        title = title.get("tw") or TO_TW(title.get("zh") or "")
        if title and str(pos["zoneid"]) in CITY_ZONES:
            info.append(title)
        return info
    return [name]


sources = defaultdict(list)


def add(iid, src):
    iid = str(iid)
    if iid in targets and src not in sources[iid]:
        sources[iid].append(src)


def add_crafts(recipes_per_item, only=None):
    for iid, recipes in recipes_per_item.items():
        if only is None or iid in only:
            for r in recipes:
                add(iid, {"t": "craft", "job": pick(jobs.get(str(r["job"]), {})), "lv": r["lvl"]})


def add_shops(shops, only=None):
    """金幣商店 / 兌換商店 / 軍票"""
    for shop in shops:
        if only is not None and not any(str(g["id"]) in only for tr in shop["trades"] for g in tr["items"]):
            continue
        add_shop(shop, only)


def in_city(npc):
    return len(npc) > 1 and npc[1] in CITY_PLACES


def shop_name(shop):
    """商人對話選單上的名稱，例如「購買武器（1～9級）」。"""
    n = shop_names.get(str(shop["id"]), {})
    return n.get("tw") or TO_TW(n.get("zh") or "")


def add_shop(shop, only):
    npc_list, seen = [], set()
    for n in shop["npcs"]:
        info = npc_info(n)
        # 同名同地點、或站在同一個位置的（資料裡有些商人有繁、簡兩筆）只留一位。
        keys = {(info[0], info[1] if len(info) > 1 else "")} if info else set()
        if info and len(info) > 1:
            keys.add(tuple(info[1:4]))
        if info and not keys & seen:
            seen |= keys
            npc_list.append(info)
    npc_list = [x for x in npc_list if len(x) > 1] or npc_list[:1]
    name = shop_name(shop)
    for tr in shop["trades"]:
        cost = [["金幣" if c["id"] == 1 else pick(item_name(c["id"])) or str(c["id"]), c["amount"]]
                for c in tr["currencies"]]
        if shop["type"] == "GCShop":
            cost = [["軍票", c["amount"]] for c in tr["currencies"]]
        for got in tr["items"]:
            if only is None or str(got["id"]) in only:
                src = {"t": "shop", "npc": npc_list, "cost": cost}
                if name:
                    src["name"] = name
                add(got["id"], src)


def merge_shops(srcs):
    """同一件道具常由很多商人各自的商店販售（野外各據點的雜用商人每人一間）。
    價格和選單名稱相同的併成一筆，列出所有商人；主城的商人、主城的那一筆排前面。
    查不到商人的商店，在同價格還有別的商人時略過。"""
    merged, out = {}, []
    for s in srcs:
        if s["t"] != "shop":
            out.append(s)
            continue
        key = json.dumps([s["cost"], s.get("name")], ensure_ascii=False)
        if key in merged:
            m = merged[key]
            # 同一個位置的商人只留一位（有些商人在資料裡有繁、簡兩筆）。
            at = {tuple(n[1:4]) for n in m["npc"] if len(n) > 1}
            m["npc"] = m["npc"] + [n for n in s["npc"] if n not in m["npc"] and tuple(n[1:4]) not in at]
        else:
            merged[key] = m = dict(s, npc=list(s["npc"]))
            out.append(m)
    priced = {json.dumps(s["cost"], ensure_ascii=False) for s in out if s["t"] == "shop" and s["npc"]}
    out = [s for s in out if s["t"] != "shop" or s["npc"]
           or json.dumps(s["cost"], ensure_ascii=False) not in priced]
    for s in out:
        if s["t"] == "shop":
            s["npc"] = sorted(s["npc"], key=lambda n: not in_city(n))
    shops_at = [i for i, s in enumerate(out) if s["t"] == "shop"]
    ordered = sorted((out[i] for i in shops_at), key=lambda s: -sum(in_city(n) for n in s["npc"]))
    for i, s in zip(shops_at, ordered):
        out[i] = s
    return out


add_crafts(load("recipes-per-item.json"))
add_shops(load("shops.json"))

# 副本
for iid, ids in load("instance-sources.json").items():
    for i in ids:
        add(iid, {"t": "inst", "name": pick(instances.get(str(i), {}))})

# 任務
for iid, ids in load("quest-sources.json").items():
    for q in ids:
        add(iid, {"t": "quest", "name": pick(quests.get(str(q), {}))})

# 怪物掉落
for iid, ids in load("drop-sources.json").items():
    for m in ids[:5]:
        add(iid, {"t": "drop", "name": pick(mobs.get(str(m), {}))})

# 雇員探險
for iid in load("venture-sources.json"):
    add(iid, {"t": "venture"})

# 商城
for iid, v in load("mogstation-sources.json").items():
    add(iid, {"t": "mog", "price": v.get("price")})

# 成就獎勵
for aid, a in load("achievements.json").items():
    if a.get("itemReward"):
        add(a["itemReward"], {"t": "ach", "name": pick(achievements.get(aid, {}))})

# ---- 染色顏色（Stain）-> 所需染劑道具 ----
def read_csv(name):
    with open(os.path.join(CN, name), encoding="utf-8-sig") as f:
        return list(csv.reader(f))[3:]


transient = {r[0]: r[1] for r in read_csv("StainTransient.csv")}
dyes = []
for r in read_csv("Stain.csv"):
    sid, color, shade, sub, dye_item, name = r[0], int(r[1]), int(r[2]), int(r[3]), r[4], r[7]
    if sid == "0" or not name:
        continue
    old = (items_db.get(transient.get(sid, "")) or {}).get("name") or {}
    tw = (old.get("tw") or "").removesuffix("染劑") or name
    if dye_item != "0":
        targets.setdefault(dye_item, {"slot": "染劑"})
    # 7.5 merged the per-colour dyes into 通用染劑 etc.; the 繁中 (TW) server is on an
    # older patch and still uses the per-colour dye from StainTransient.
    legacy = transient.get(sid, "0")
    if legacy != "0" and legacy in items_db:
        targets.setdefault(legacy, {"slot": "染劑"})
    # CN name in Traditional; where only s2tw's variants differ (臺地紅 / 台地紅) keep the 繁中 spelling.
    zt = tw if TO_TW(tw) == TO_TW(name) else TO_TW(name)
    dyes.append({"id": int(sid), "n": tw, "zh": name, "zt": zt, "hex": f"#{color:06x}",
                 "shade": shade, "o": sub, "item": int(dye_item),
                 "item_tw": int(legacy) if legacy != "0" and old.get("tw") else None})

# 7.5 dropped the per-colour dyes from shops and recipes, but the 繁中 server still sells
# and crafts them, so take their sources from the last pre-7.5 data.
legacy_dyes = {str(d["item_tw"]) for d in dyes if d["item_tw"]}
if OLD:
    with open(os.path.join(OLD, "recipes-per-item.json"), encoding="utf-8") as f:
        add_crafts(json.load(f), legacy_dyes)
    with open(os.path.join(OLD, "shops.json"), encoding="utf-8") as f:
        add_shops(json.load(f), legacy_dyes)
# The special dyes were never sold or crafted; the weekly guides list where they come from.
for iid in legacy_dyes:
    if sources.get(iid):
        continue
    en = items_db[iid]["name"].get("en") or ""
    if en.startswith("General-purpose"):
        add(iid, {"t": "venture"})
        add(iid, {"t": "other", "name": "雇員的寶箱、商城、活動"})
    elif item_patch.get(iid, 0) >= 101:          # 7.2+ metallics
        add(iid, {"t": "other", "name": "宇宙探索"})

# ---- 輸出 ----
out = {}
for iid, t in targets.items():
    n = items_db[iid]["name"]
    # Only CN names get converted: s2tw would also rewrite real 繁中 names (游擊 → 遊擊).
    entry = {"n": n.get("tw") or TO_TW(n.get("zh") or n.get("en")), "s": t["slot"]}
    if not n.get("tw"):
        entry["notw"] = 1  # not on the 繁中 server's client yet
    if n.get("zh") and TO_TW(n["zh"]) != TO_TW(entry["n"]):
        entry["zt"] = TO_TW(n["zh"])  # CN name in Traditional, so searches with CN guide names hit
    if n.get("zh") and n.get("zh") != entry["n"]:
        entry["zh"] = n["zh"]
    if n.get("en"):
        entry["en"] = n["en"]
    if item_patch.get(iid):
        entry["p"] = item_patch[iid]
    if items_db[iid].get("dyeCount"):
        entry["dye"] = items_db[iid]["dyeCount"]  # dye channels; 0/absent = can't be dyed
    if sources.get(iid):
        entry["src"] = merge_shops(sources[iid])
    out[iid] = entry

# An upstream format change can make this "succeed" with almost nothing; keep last week's files then.
if len(out) < 20000 or len(dyes) < 100:
    sys.exit(f"only {len(out)} items / {len(dyes)} dyes (expected 20000+ / 100+): upstream data changed? keeping the old files")

os.makedirs(OUT_DIR, exist_ok=True)
for name, data in (("items.json", out), ("dyes.json", dyes)):
    with open(os.path.join(OUT_DIR, name), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))

with_src = sum(1 for v in out.values() if "src" in v)
print(f"items: {len(out)}, with sources: {with_src}, dyes: {len(dyes)}", file=sys.stderr)
