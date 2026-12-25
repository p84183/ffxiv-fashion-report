#!/usr/bin/env python3
"""從 Teamcraft 資料產生「製作計算機」用的配方、採集點與 NPC 商店價格。

用法: python3 scripts/build_craft.py <teamcraft json 目錄> <輸出目錄> [7.5 前 json 目錄]
- teamcraft 目錄即 ffxiv-teamcraft repo 的 libs/data/src/lib/json
- 7.5 前 json 目錄放 7.45 版的 shops.json（同 build_items.py）。繁中服還在 7.5 之前，
  NPC 商店要用那時的資料：7.5 拿掉了各色染劑等商品，用最新版會漏掉。
- 配方用 tw/tw-recipes.json：這是台港澳（繁中）客戶端的配方表，只含繁中服已有的配方，
  不必另外判斷版本。
輸出 craft.json：
  jobs    製作與採集職業 id -> 繁中名稱
  recipes [成品, 職業, 等級, 一次做出幾個, [[材料, 數量], ...]]（同一成品有多個配方時，等級低的在前）
  items   道具 id -> {n 名稱, m 1=可在市場交易, r 配方索引, g 採集點索引, f 釣場索引, s [NPC 金幣價, 商人, 地點, x, y, 1=部族商人（可能要聲望或任務）]}
  nodes   [地區, x, y, 等級, 類型, 限時採集點出現的艾歐澤亞時間, 每次出現多久（艾歐澤亞分鐘）]（不限時就省略後兩項）
          類型 0 採掘、1 碎石（採礦工），2 採伐、3 割取（園藝工），4/5 刺魚
  fish    [地區, x, y, 等級]
"""
import json
import os
import sys

SRC, OUT_DIR = sys.argv[1], sys.argv[2]
OLD = sys.argv[3] if len(sys.argv) > 3 else None


def load(name):
    with open(os.path.join(SRC, name), encoding="utf-8") as f:
        return json.load(f)


tw_items = load("tw/tw-items.json")
tw_places = load("tw/tw-places.json")
tw_jobs = load("tw/tw-job-name.json")
tw_npcs = load("tw/tw-npcs.json")
maps = load("maps.json")
npcs_db = load("db/npcs-database-pages.json")
marketable = set(load("market-items.json"))

name = lambda iid: (tw_items.get(str(iid)) or {}).get("tw") or ""
place = lambda pid: (tw_places.get(str(pid)) or {}).get("tw") or ""


def map_place(map_id):
    m = maps.get(str(map_id))
    return place(m["placename_id"]) if m else ""


# ---- 配方（繁中客戶端） ----
recipes = sorted(load("tw/tw-recipes.json"), key=lambda r: (r["result"], r["lvl"], r["job"]))
out_recipes, items = [], {}


def item(iid):
    key = str(iid)
    if key not in items:
        items[key] = {"n": name(iid)}
        if iid in marketable:
            items[key]["m"] = 1
    return items[key]


for r in recipes:
    ings = [[i["id"], i["amount"]] for i in r["ingredients"] if i["id"] > 0 and i["amount"] > 0]
    item(r["result"]).setdefault("r", []).append(len(out_recipes))
    for i, _ in ings:
        item(i)
    out_recipes.append([r["result"], r["job"], r["lvl"], r["yields"], ings])

# 製作職業，加上採集職業（16 採礦工、17 園藝工、18 捕魚人），網頁標示採集點用。
jobs = {str(j): (tw_jobs.get(str(j)) or {}).get("tw", "") for j in sorted({r[1] for r in out_recipes} | {16, 17, 18})}

# ---- 採集點 ----
out_nodes = []
node_types = {}
for nid, n in sorted(load("nodes.json").items(), key=lambda kv: int(kv[0])):
    wanted = [i for i in n.get("items", []) if str(i) in items]
    if not wanted or not n.get("map"):
        continue
    row = [map_place(n["map"]), round(n.get("x") or 0, 1), round(n.get("y") or 0, 1), n.get("level", 0), n.get("type", 0)]
    # Teamcraft 的 legendary 也標在 2.x 的未知採集點上，不能用來判斷要不要傳承錄，所以只留出現時間。
    if n.get("spawns"):
        row += [n["spawns"], n.get("duration") or 120]
    idx = len(out_nodes)
    out_nodes.append(row)
    for i in wanted:
        items[str(i)].setdefault("g", []).append(idx)

out_fish = []
for s in load("fishing-spots.json"):
    wanted = [i for i in s.get("fishes", []) if str(i) in items]
    if not wanted:
        continue
    c = s.get("coords") or {}
    idx = len(out_fish)
    out_fish.append([map_place(s.get("mapId")) or place(s.get("zoneId")), round(c.get("x") or 0, 1), round(c.get("y") or 0, 1), s.get("level", 0)])
    for i in wanted:
        items[str(i)].setdefault("f", []).append(idx)

# 一個道具可能在很多採集點出現，只留等級最低、不限時的前幾個。
MAX_SPOTS = 3
for it in items.values():
    if "g" in it:
        it["g"] = sorted(it["g"], key=lambda i: (len(out_nodes[i]) > 5, out_nodes[i][3]))[:MAX_SPOTS]
    if "f" in it:
        it["f"] = sorted(it["f"], key=lambda i: out_fish[i][3])[:MAX_SPOTS]

# ---- NPC 金幣商店 ----
CITY_ZONES = {28, 29, 40, 41, 52, 53}


def is_tribe(n, nm):
    """友好部族的商人：要提升聲望或完成部族任務才買得到。
    蜥蜴人族雜用商人這類名稱就寫明了；莫古利族「貪吃的莫古姆利」、瓦斯族「做買賣」等只看得出頭銜「貿易人員」（德文 Stammeshändler）。"""
    de_title = (n.get("title") or {}).get("de") or ""
    return de_title.startswith("Stammeshändler") or ("族" in nm and ("商人" in nm or "傭人" in nm))


def npc_where(nid):
    n = npcs_db.get(str(nid)) or {}
    pos = n.get("position")
    nm = (tw_npcs.get(str(nid)) or {}).get("tw") or n.get("tw")
    if not pos or not nm:
        return None
    return [nm, place(pos["zoneid"]), round(pos["x"], 1), round(pos["y"], 1), pos["zoneid"] in CITY_ZONES, is_tribe(n, nm)]


if OLD:
    with open(os.path.join(OLD, "shops.json"), encoding="utf-8") as f:
        shops = json.load(f)
else:
    shops = load("shops.json")
best_shop = {}
for shop in shops:
    if shop.get("type") != "GilShop":
        continue
    where = [w for w in (npc_where(n) for n in shop.get("npcs", [])) if w]
    if not where:
        continue   # 沒有商人位置的商店（活動、已關閉的）不列
    where.sort(key=lambda w: (w[5], not w[4]))   # 一般商人優先，再來主城
    for tr in shop["trades"]:
        cur = tr["currencies"]
        if len(cur) != 1 or cur[0]["id"] != 1:
            continue
        for got in tr["items"]:
            key = str(got["id"])
            if key not in items or got.get("amount", 1) != 1:
                continue
            price = cur[0]["amount"]
            # 部族商人要先提升聲望才買得到，有別的商人賣就不用它。
            tribe = where[0][5]
            cand = (tribe, price, not where[0][4], where[0])
            if key not in best_shop or cand[:3] < best_shop[key][:3]:
                best_shop[key] = cand
for key, (tribe, price, _, w) in best_shop.items():
    items[key]["s"] = [price] + w[:4] + ([1] if tribe else [])

# An upstream format change can make this "succeed" with almost nothing; keep last week's file then.
if len(out_recipes) < 10000 or len(out_nodes) < 300:
    sys.exit(f"only {len(out_recipes)} recipes / {len(out_nodes)} gather nodes (expected 10000+ / 300+): "
             "upstream data changed? keeping the old file")

os.makedirs(OUT_DIR, exist_ok=True)
data = {"jobs": jobs, "recipes": out_recipes, "items": items, "nodes": out_nodes, "fish": out_fish}
with open(os.path.join(OUT_DIR, "craft.json"), "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, separators=(",", ":"))

print(f"recipes: {len(out_recipes)}, items: {len(items)}, gather nodes: {len(out_nodes)}, "
      f"fishing spots: {len(out_fish)}, npc-sold: {len(best_shop)}", file=sys.stderr)
