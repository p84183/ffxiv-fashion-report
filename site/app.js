'use strict';

const SLOT_LABEL = {
  weapon: '武器', head: '頭部', body: '身體', hands: '手部', legs: '腿部', feet: '腳部',
  ears: '耳飾', neck: '項鍊', wrist: '手鐲', ringR: '右手戒指', ringL: '左手戒指',
};
const ACCESSORY = new Set(['ears', 'neck', 'wrist', 'ringR', 'ringL']);
const BASIS = {
  sheet: '攻略站答案',
  video: '影片攻略',
  history: '沿用同提示',
  guess: '名稱推測',
  none: '尚無資料',
};
const SRC_KIND = {
  shop: '商店', craft: '製作', inst: '副本', quest: '任務', drop: '掉落',
  venture: '雇員探險', mog: '商城', ach: '成就', other: '其他',
  trade: '兌換', reclaim: '補領',
};
// These NPCs only sell back items you already earned from a quest or achievement,
// so their 100-gil price says nothing about how hard the item is to get.
const RECLAIM = new Set(['失物管理人', '報酬管理人', '古董商']);
// A shop entry is a 兌換 (currency/token exchange) unless it takes only gil.
function srcKind(s) {
  if (s.t !== 'shop') return s.t;
  if ((s.npc || []).length && s.npc.every((n) => RECLAIM.has(n[0]))) return 'reclaim';
  return (s.cost || []).every((c) => c[0] === '金幣') ? 'shop' : 'trade';
}

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const store = {
  get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* private mode */ } },
};
const state = { weeks: null, items: {}, allItems: null, dyes: [], mode: 'pass80', server: store.get('server') || 'tw' };
const isTW = () => state.server === 'tw';

// The 繁中 (台港澳) server is on a pre-7.5 patch: per-colour dyes, its own colour
// names, and no newest gear yet. The CN server has the 7.5 dyes.
const dyeName = (d) => (isTW() ? d.tw || d.color : d.color);
const dyeItem = (d) => (isTW() ? d.item_tw || d.item : d.item);
// Dyes newer than the pre-7.5 guides have no 繁中 note; name the kind of source instead.
const dyeNote = (d) => (isTW() ? d.note_tw || srcShort(getItem(d.item_tw)) : d.note);
const getItem = (id) => state.items[id] || (state.allItems && state.allItems[id]);
const itemEase = (id) => { const it = getItem(id); return ease(it) + (isTW() && it && it.notw ? 1000 : 0); };

// Data files are ours, but a colour or link still only goes into the page in a known-safe shape.
const cssColor = (h) => (/^#[0-9a-f]{3,8}$/i.test(h || '') ? h : 'transparent');
const safeUrl = (u) => (/^https:\/\//.test(u || '') ? u : '#');

async function getJSON(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

/* ---------- acquisition ---------- */

// Lower is easier: gil shops first, then crafting, then everything that needs content or currency.
function ease(item) {
  if (!item || !item.src || !item.src.length) return 99;
  let best = 99;
  for (const s of item.src) {
    let v = 50;
    const k = srcKind(s);
    if (k === 'shop') v = 1 + Math.min(9, Math.log10(1 + ((s.cost && s.cost[0] && s.cost[0][1]) || 0))) / 10;
    else if (k === 'trade') v = 20;
    else if (k === 'reclaim') v = 35;
    else if (s.t === 'craft') v = 10;
    else if (s.t === 'quest' || s.t === 'venture') v = 25;
    else if (s.t === 'inst' || s.t === 'drop') v = 30;
    else if (s.t === 'ach') v = 40;
    else if (s.t === 'mog') v = 45;
    best = Math.min(best, v);
  }
  return best;
}

// The three starting cities. Their 雜用商人 sell no gear (only the ones at outposts do),
// and their gear vendors split the stock into level ranges on the talk menu.
const CITY_PLACES = new Set(['利姆薩・羅敏薩上層甲板', '利姆薩・羅敏薩下層甲板', '格里達尼亞新街', '格里達尼亞舊街', '烏爾達哈現世回廊', '烏爾達哈來生回廊']);
const inCity = (n) => CITY_PLACES.has(n[1]);
const npcPos = (n) => (n[2] != null ? `X:${n[2]} Y:${n[3]}` : '');
const WHERE_MAX = 8;

// One line per vendor name: a named vendor with its place, or every place a generic
// vendor (雜用商人, 防具商 …) stands at.
function shopWhere(s, item) {
  const groups = new Map();
  (s.npc || []).forEach((n) => groups.set(n[0], [...(groups.get(n[0]) || []), n]));
  const lines = [...groups].map(([name, list]) => {
    // 雜用商人 stand in every city and outpost, but gear is only sold by the ones outside the three cities.
    const outpost = name === '雜用商人' && item.s !== '染劑' && list.every((n) => n[1] && !inCity(n));
    if (list.length === 1 && !outpost) {
      const n = list[0];
      const at = [n[4], [n[1], npcPos(n)].filter(Boolean).join(' ')].filter(Boolean).join('｜');
      return `${esc(name)}${at ? `（${esc(at)}）` : ''}`;
    }
    const places = list.slice(0, WHERE_MAX).map((n) => `${esc(n[1])}${npcPos(n) ? `（${npcPos(n)}）` : ''}`).join('、');
    return `${esc(name)} ${list.length} 處${outpost ? '（三大主城的雜用商人不賣裝備）' : ''}：${places}${list.length > WHERE_MAX ? ' 等' : ''}`;
  });
  const more = lines.length > WHERE_MAX ? `<div class="where">等共 ${lines.length} 位商人</div>` : '';
  return lines.slice(0, WHERE_MAX).map((l) => `<div class="where">${l}</div>`).join('') + more;
}

// Returns HTML.
function srcText(s, item) {
  switch (s.t) {
    case 'shop': {
      const cost = (s.cost || []).map((c) => `${esc(c[0])} ×${c[1].toLocaleString()}`).join('、');
      // The entry to pick on the vendor's talk menu; the city gear vendors' entries carry the level range.
      const menu = s.name ? `<span class="menu">對話選單：${esc(s.name)}</span>` : '';
      return `${cost}${menu}${shopWhere(s, item)}`;
    }
    case 'craft': return esc(`${s.job} Lv${s.lv}`);
    case 'inst': case 'quest': case 'drop': case 'ach': case 'other': return esc(s.name || '');
    case 'mog': return s.price ? `$${esc(s.price)}` : '';
    default: return '';
  }
}

function srcShort(item) {
  if (!item || !item.src || !item.src.length) return '取得方式不明';
  const kinds = [...new Set([...item.src].sort((a, b) => ease({ src: [a] }) - ease({ src: [b] })).map((s) => SRC_KIND[srcKind(s)] || s.t))];
  return kinds.join('・');
}

function itemChip(id) {
  const it = state.items[id] || (state.allItems && state.allItems[id]);
  if (!it) return '';
  const missing = isTW() && it.notw ? '<span class="sub warn">台服未實裝</span>' : '';
  return `<button class="chip" data-item="${id}">${esc(it.n)}<span class="sub">${esc(srcShort(it))}</span>${missing}${priceSlot(id)}</button>`;
}

let detailFrom = null;   // the button that opened 取得方式; keyboard focus goes back to it on close
function showItem(id, from) {
  const it = state.items[id] || (state.allItems && state.allItems[id]);
  if (!it) return;
  // Easiest first, same order as the rest of the site.
  const src = [...(it.src || [])].sort((a, b) => ease({ src: [a] }) - ease({ src: [b] })).map((s) => `<li><span class="kind">${SRC_KIND[srcKind(s)] || s.t}</span>${srcKind(s) === 'reclaim' ? '<span class="note">（需先從任務、成就等拿過）</span>' : ''}${srcText(s, it)}</li>`).join('');
  const alt = [it.zh && it.zh !== it.n ? it.zh : '', it.en].filter(Boolean).join('／');
  const el = $('#detail');
  el.innerHTML = `<div class="inner"><button class="close">關閉</button>
    <h2 id="detail-title">${esc(it.n)}</h2><div class="alt">${esc(it.s || '')}${alt ? `｜${esc(alt)}` : ''}${isTW() && it.notw ? '｜台港澳版尚未實裝' : ''}</div>
    ${isTW() ? `<p class="market" data-market="${id}"><span class="note">市場價格載入中…</span></p>` : ''}
    ${src ? `<ul class="src">${src}</ul>` : '<p class="note">資料庫裡沒有這件的取得方式（可能是活動、特典或已絕版）。</p>'}</div>`;
  el.hidden = false;
  detailFrom = from;
  el.focus({ preventScroll: true });
  if (isTW()) fillMarket(id);
}

function closeDetail() {
  const el = $('#detail');
  if (el.hidden) return;
  const hadFocus = el.contains(document.activeElement);
  el.hidden = true;
  if (hadFocus) detailFrom?.focus({ preventScroll: true });
}

/* ---------- weekly view ---------- */

// Dye ranking for the 80-point plans: a gil-shop dye the main cities' general goods
// vendors sell beats one only a single far-off vendor has (海霧藍 at the 蜥蜴人族 vendor
// in 南薩納蘭), even at the same price.
function soldInCity(item) {
  return !!item && (item.src || []).some((s) => srcKind(s) === 'shop' && (s.npc || []).some(inCity));
}
function dyeRank(item) {
  const e = ease(item);
  return e < 10 && !soldInCity(item) ? e + 0.5 : e;
}

function slotPoints(slot) { return ACCESSORY.has(slot) ? 6 : 8; }

function bestItems(slot) {
  return [...slot.items].sort((a, b) => itemEase(a) - itemEase(b));
}

function plan80(week) {
  const base = week.slots.some((s) => ACCESSORY.has(s.slot)) ? 70 : 68;
  const usable = week.slots.filter((s) => s.items.length)
    .map((s) => ({ s, cost: itemEase(bestItems(s)[0]) }))
    .sort((a, b) => a.cost - b.cost || slotPoints(b.s.slot) - slotPoints(a.s.slot));
  const pick = [];
  let score = base;
  for (const u of usable) {
    if (score >= 80) break;
    pick.push(u.s);
    score += slotPoints(u.s.slot);
  }
  return { base, score, pick };
}

// 1 gold piece + exact dyes (+2 each), or dyes alone: what most players can do in
// a minute with gil-shop dyes. Needs the week's dye answers.
function planDye(week) {
  if (!week.dyes || !week.dyes.length) return null;
  const base = week.slots.some((s) => ACCESSORY.has(s.slot)) ? 70 : 68;
  const dyeEase = (d) => dyeRank(getItem(dyeItem(d)));
  // The easiest set of n dyes from the slots allowed: the hardest dye first, then the
  // total. A gil-shop dye counts once per kind (two slots of 木炭灰 is one trip), plus a
  // little per extra slot; any other dye costs its full rank per slot, since each one
  // takes another craft, venture or batch of tickets. Week slots stay in their order.
  const pickSet = (pool, n) => {
    let top = null;
    const walk = (i, set) => {
      if (set.length === n) {
        const kinds = new Map(set.map((d) => [dyeItem(d), dyeEase(d)]));
        const sum = set.reduce((x, d) => x + (dyeEase(d) < 10 ? 0 : dyeEase(d)), 0)
          + [...kinds.values()].filter((v) => v < 10).reduce((x, y) => x + y, 0)
          + 0.2 * (set.filter((d) => dyeEase(d) < 10).length - [...kinds.values()].filter((v) => v < 10).length);
        const cost = [Math.max(0, ...kinds.values()), sum];
        if (!top || cost[0] < top.cost[0] || (cost[0] === top.cost[0] && cost[1] < top.cost[1])) top = { cost, set: [...set] };
        return;
      }
      for (let j = i; j <= pool.length - (n - set.length); j++) walk(j + 1, [...set, pool[j]]);
    };
    walk(0, []);
    return top;
  };
  // Try every hinted slot as the gold piece and keep the plan whose hardest step is
  // easiest (then the easiest overall): a gil-shop item on the legs can free the legs'
  // gil-shop dye, which beats an easier item that forces a crafted dye elsewhere.
  // The gold piece's own slot can take its dye only when that item can be dyed.
  let best = null;
  // Per slot, the easiest item and the easiest dyeable one (which can take that slot's dye).
  const tries = week.slots.filter((s) => s.items.length).flatMap((gear) => {
    const ids = bestItems(gear);
    const dyeableId = ids.find((i) => (getItem(i) || {}).dye);
    return [...new Set([ids[0], dyeableId].filter((i) => i != null))].map((id) => ({ gear, id }));
  });
  for (const { gear, id } of tries) {
    const dyeable = !!(getItem(id) || {}).dye;
    const need = Math.max(0, Math.ceil((80 - base - slotPoints(gear.slot)) / 2));
    const pool = week.dyes.filter((d) => dyeable || d.slot !== gear.slot);
    const pick = pickSet(pool, need);
    if (!pick) continue;
    const e = itemEase(id);
    const cost = [Math.max(e, pick.cost[0]), e + pick.cost[1]];
    if (!best || cost[0] < best.cost[0] || (cost[0] === best.cost[0] && cost[1] < best.cost[1])) {
      best = { cost, plan: { base, gear, item: id, dyes: pick.set, pool, score: base + slotPoints(gear.slot) + 2 * need } };
    }
  }
  const plans = best ? [best.plan] : [];
  const needOnly = Math.ceil((80 - base) / 2);
  const only = pickSet(week.dyes, needOnly);
  if (only) plans.push({ base, gear: null, dyes: only.set, pool: week.dyes, score: base + 2 * needOnly });
  return plans;
}

function dyeChip(d) {
  return `<button class="chip" data-item="${dyeItem(d)}"><span class="sw" style="background:${cssColor(d.hex)}"></span>${esc(dyeName(d))}</button>`;
}

function dyeLine(d, gear) {
  const it = getItem(dyeItem(d));
  const note = dyeNote(d);
  const what = gear && gear.slot === d.slot ? '這件直接' : '任意可染色裝備，';
  return `<div class="dye"><b>${SLOT_LABEL[d.slot] || d.slot}</b> ${what}染 ${dyeChip(d)}
    <span class="note">${it ? esc(it.n) : ''}${note ? `（${esc(note)}）` : ''}</span></div>`;
}

// One line per dye, except where other slots this week take the same dye: those become
// one "pick any n" line (頭部／手部／腿部 任選 2 個部位染 木炭灰), since any of them scores the same.
function dyeLines(p) {
  const out = [];
  const done = new Set();
  for (const d of p.dyes) {
    // Group by colour, not dye item: on the CN server most colours share 通用染劑.
    const key = d.stain;
    if (done.has(key)) continue;
    const picked = p.dyes.filter((x) => x.stain === key);
    const options = (p.pool || p.dyes).filter((x) => x.stain === key);
    done.add(key);
    if (options.length <= picked.length) { picked.forEach((x) => out.push(dyeLine(x, p.gear))); continue; }
    const it = getItem(dyeItem(d));
    const note = dyeNote(d);
    const own = p.gear && options.some((x) => x.slot === p.gear.slot)
      ? `（${SLOT_LABEL[p.gear.slot]}可以直接染上面那件）` : '';
    out.push(`<div class="dye"><b>${options.map((x) => SLOT_LABEL[x.slot] || x.slot).join('／')}</b> 任選 ${picked.length} 個部位，穿任意可染色裝備染 ${dyeChip(d)}${esc(own)}
    <span class="note">${it ? esc(it.n) : ''}${note ? `（${esc(note)}）` : ''}</span></div>`);
  }
  return out.join('');
}

function renderDyePlan(p) {
  const head = p.gear
    ? `1 件金牌裝備 + ${p.dyes.length} 個精準染色：${p.base} + ${slotPoints(p.gear.slot)} + ${p.dyes.map(() => 2).join(' + ')} = <b>${p.score} 分</b>`
    : `不用找裝備，只染 ${p.dyes.length} 個部位：${p.base} + ${p.dyes.map(() => 2).join(' + ')} = <b>${p.score} 分</b>`;
  const gear = p.gear ? (() => {
    const id = p.item;
    return `<div class="dye"><b>${SLOT_LABEL[p.gear.slot]}</b>（提示：${esc(p.gear.hint)}）穿 ${itemChip(id)}</div>`;
  })() : '';
  // ease() below 10 means a gil shop sells it; say so when the plan needs anything harder.
  const hard = p.dyes.filter((d) => ease(getItem(dyeItem(d))) >= 10).map(dyeName);
  const warn = hard.length ? `<div class="note warn">注意：${[...new Set(hard)].map(esc).join('、')}不是金幣商店買得到的，取得方式見各行。</div>` : '';
  return `<div class="card plan"><div class="plan-head">${head}</div>${warn}${gear}${dyeLines(p)}</div>`;
}

function dyeFor(week, slot) {
  return (week.dyes || []).find((d) => d.slot === slot);
}

function dyeTag(d) {
  if (!d) return '';
  const note = dyeNote(d);
  return `<div class="dye">染色：${esc(d.shade)}色系 +1｜${dyeChip(d)} +2${note ? `<span class="note">（${esc(note)}）</span>` : ''}</div>`;
}

// Shown until the week's dye answers come out: per hinted slot, the colour family
// past weeks with the same hint used, and the exact dye from the weekly rotation.
function renderDyeGuess(week) {
  const g = week.dye_guess || [];
  const fams = week.dye_families || [];
  if (!g.length && !fams.length) return '';
  const chk = week.dye_check;
  const rows = g.map((d) => `<div class="dye"><b>${SLOT_LABEL[d.slot] || d.slot}</b>（提示：${esc(d.hint)}）
    染 <b>${esc(d.shade)}色系</b> +1<span class="note">（往期同提示 ${d.hits}/${d.total} 次）</span>${d.color ? `｜精準色預測 ${dyeChip(d.color)} +2` : ''}</div>`).join('');
  const famRow = fams.length
    ? `<div class="dye"><b>各色系本期精準色</b> ${fams.map((c) => `<span class="fam"><span class="note">${esc(c.shade)}</span>${dyeChip(c)}</span>`).join(' ')}</div>`
    : '';
  return `<h3>染色推測</h3><p class="note">色系依往期同部位、同提示推測（約 98% 相同）。精準色是遊戲每週照固定順序輪替，同一週同色系的部位都染同一色，依此從上一期往後推算${chk && chk.total ? `，第 ${chk.from} 期起回測 ${chk.hits}/${chk.total} 命中` : ''}。依國服資料推算，台港澳服尚未驗證${isCurrent(week) ? '；正式答案出來後會自動換掉' : ''}。</p>
    <div class="card plan guess">${rows}${famRow}</div>`;
}

function slotHead(slot, hint) {
  return `<div class="slot-head"><span class="slot-name">${SLOT_LABEL[slot] || slot}</span>${hint}</div>`;
}

function noteCard(text) {
  return `<details class="more-info"><summary>攻略組整理的取得方式</summary><pre>${esc(text)}</pre></details>`;
}

function renderSlot(s, limit, week) {
  const ids = bestItems(s);
  const shown = limit ? ids.slice(0, limit) : ids;
  const rest = ids.length - shown.length;
  const basis = s.basis === 'history' ? `${BASIS.history}（第 ${s.from} 期）` : BASIS[s.basis];
  const note = week && week.notes && week.notes[s.slot];
  const extra = [
    s.answer ? `${s.basis === 'video' ? '影片原文' : '攻略站原文'}：${esc(s.answer)}` : '',
    s.seen && s.seen.length ? `往期出現：第 ${s.seen.slice(0, 5).join('、')} 期` : '',
  ].filter(Boolean).map((t) => `<div class="note">${t}</div>`).join('');
  return `<div class="slot" data-slot="${s.slot}">
    ${slotHead(s.slot, `<span class="pts">+${slotPoints(s.slot)}</span><span class="hint">提示：<b>${esc(s.hint)}</b></span><span class="badge b-${s.basis}">${esc(basis)}</span>`)}
    <div class="chips">${shown.map(itemChip).join('') || '<span class="note">找不到對應道具</span>'}${rest > 0 ? `<button class="chip more" data-more="${s.slot}">還有 ${rest} 件</button>` : ''}</div>
    ${week && state.mode === 'full' ? dyeTag(dyeFor(week, s.slot)) : ''}
    ${note ? noteCard(note) : ''}${extra}
  </div>`;
}

// The whole week on one screen: per slot, the hint, the easiest matching item and the dye.
function renderSummary(week) {
  const slots = new Map(week.slots.map((s) => [s.slot, s]));
  const dyes = new Map((week.dyes || []).map((d) => [d.slot, d]));
  const guess = new Map((week.dye_guess || []).map((d) => [d.slot, d]));
  const rows = Object.keys(SLOT_LABEL).filter((k) => slots.has(k) || dyes.has(k)).map((k) => {
    const s = slots.get(k);
    const ids = s ? bestItems(s) : [];
    const gear = !s ? '<span class="note">不看裝備</span>'
      : ids.length ? itemChip(ids[0]) + (ids.length > 1 ? `<span class="note">等 ${ids.length} 件</span>` : '')
        : '<span class="note">找不到對應道具</span>';
    const d = dyes.get(k);
    const g = guess.get(k);
    const dye = d ? dyeChip(d)
      : g ? (g.color
        ? `<button class="chip guess" data-item="${dyeItem(g.color)}" title="依每週輪替推算的精準色"><span class="sw" style="background:${cssColor(g.color.hex)}"></span>${esc(dyeName(g.color))}？</button>`
        : `<span class="chip unknown guess" title="往期同提示推測">${esc(g.shade)}色系？</span>`)
        : '';
    const hint = s ? `<span class="sum-hint">${esc(s.hint)}</span>` : '<span class="sum-hint note">只看染色</span>';
    return `<div class="sum-row"><div class="sum-top"><span class="slot-name">${SLOT_LABEL[k]}</span>${s ? `<span class="pts">+${slotPoints(k)}</span>` : ''}${hint}</div>
      <div class="sum-gear">${gear}</div><div class="sum-dye">${dye}</div></div>`;
  }).join('');
  const status = dyes.size ? '<span class="badge b-sheet">染色答案已公布</span>'
    : `<span class="badge ${guess.size ? 'b-guess' : 'b-none'}">${isCurrent(week) ? '染色未公布' : '沒有染色資料'}${guess.size ? '，「？」是推算' : ''}</span>`;
  return `<div class="summary card"><div class="sum-head"><b>這期答案總覽</b>${status}</div>${rows}
    <p class="note">裝備列出最好拿的一件，點一下看取得方式；完整清單在下方。</p></div>`;
}

// The newest week in the data is only this week's until the next reset (Tuesday 16:00 UTC+8);
// if the source stops updating, the site must not keep calling it 本期.
const isCurrent = (week) => week.period === state.weeks.latest
  && Date.now() < Date.parse(`${week.date}T16:00:00+08:00`) + 7 * 86400000;

// The home page loads only the newest weeks (weeks-recent.json); an older week loads the full history.
let allWeeksP;
const ensureAllWeeks = () => (allWeeksP ||= Promise.all([getJSON('data/weeks.json'), getJSON('data/week-items.json')])
  .then(([w, items]) => { state.weeks.weeks = w.weeks; Object.assign(state.items, items); state.allWeeks = true; })
  .catch((err) => { allWeeksP = null; throw err; }));
const findWeek = (period) => state.weeks.weeks.find((w) => String(w.period) === period);
const hasPeriod = (period) => state.weeks.list.some(([p]) => String(p) === period);

function renderWeek() {
  const week = findWeek($('#week-select').value) || (state.allWeeks && state.weeks.weeks[0]);
  if (!week) {
    ['#week-head', '#week-summary', '#week-notes'].forEach((id) => { $(id).innerHTML = ''; });
    $('#week-body').innerHTML = '<p class="empty">載入往期資料中…</p>';
    ensureAllWeeks().then(renderWeek, (err) => { $('#week-body').innerHTML = `<p class="empty">往期資料載入失敗：${esc(err.message)}，重新選一次期數再試。</p>`; });
    return;
  }
  const latest = isCurrent(week);
  const behind = !latest && week.period === state.weeks.latest;
  // Old weeks without dye answers never got them recorded; only the newest week is still waiting.
  const noDyes = latest
    ? '這期的染色答案還沒公布（攻略影片通常週五至週六出），公布後會自動更新。'
    : behind ? '資料來源還沒更新到本週，這期沒有收錄到染色答案。' : '這期沒有收錄到染色答案。';
  $('#week-head').innerHTML = `<div class="meta">第 ${week.period} 期｜國服 ${week.date} 起的一週${latest ? '<span class="badge b-sheet">本期</span>' : behind ? '<span class="badge b-none">資料還沒更新到本週</span>' : ''}</div>
    <div class="theme">${esc(week.theme)}</div>`;
  $('#week-summary').innerHTML = renderSummary(week);

  if (state.mode === 'pass80') {
    const p = plan80(week);
    const ok = p.score >= 80;
    const dyePlans = planDye(week);
    // The dye-only plan needs more dyes, often hard-to-get ones, so it stays folded below the main plan.
    const main = (dyePlans || []).filter((x) => x.gear);
    const alt = (dyePlans || []).filter((x) => !x.gear);
    const altHtml = alt.length ? `<details class="more-info"><summary>另一種：不穿金牌裝備、全靠染色（要的染劑較多，常有較難取得的）</summary>${alt.map(renderDyePlan).join('')}</details>` : '';
    const easy = dyePlans && dyePlans.length
      ? `<h3>最簡單：裝備 + 染色</h3><p class="note">染劑依取得難易度挑選：金幣商店買得到的優先（三主城雜貨商有賣的又比只有偏遠商人賣的優先，幾個部位同一種染劑時也優先，只要買一種），其次是生產製作，雇員、商城、宇宙探索等排最後；不是金幣商店買得到的會另外標出。「任意可染色裝備」指該部位穿任何能染色的裝備即可。${isTW() ? '台港澳版用各色染劑，取得方式是國服 7.5 版之前的資訊，僅供參考。' : ''}</p>${main.map(renderDyePlan).join('')}${altHtml}`
      : week.dyes && week.dyes.length
        ? `<div class="callout">這期只有 ${week.dyes.length} 個部位有染色答案（${week.dyes.map((d) => `${SLOT_LABEL[d.slot] || d.slot} ${esc(dyeName(d))}`).join('、')}），不夠湊出「裝備 + 染色」的 80 分，請用下面的不染色方案。</div>`
        : `<div class="callout">${noDyes}${latest ? '公布後這裡會出現「1 件裝備 + 染色」的簡易 80 分方案。' : ''}</div>${renderDyeGuess(week)}`;
    // The guide's own 80-point tip says the same thing as the plan above, so keep it folded.
    $('#week-body').innerHTML = easy
      + (week.easy80 ? `<details class="more-info"><summary>攻略組原文</summary><pre>${esc(week.easy80)}</pre></details>` : '')
      + `<h3>不染色：2 件金牌裝備</h3><div class="callout">${ok
      ? `穿上下面 ${p.pick.length} 個部位的任一件裝備即可：基本分 ${p.base} + ${p.pick.map((s) => slotPoints(s.slot)).join(' + ')} = <b>${p.score} 分</b>。已依取得難易度排序，前面的最好拿。`
      : `目前能對應到道具的部位不夠 80 分（${p.score} 分），請改用上面的染色方案。`}</div>`
      + p.pick.map((s) => renderSlot(s, 4, week)).join('');
    fillPrices();
  } else {
    // Only slots with a known matching item can actually be filled with gold gear.
    const missing = week.slots.filter((s) => !s.items.length).map((s) => SLOT_LABEL[s.slot] || s.slot);
    const max = (week.slots.some((s) => ACCESSORY.has(s.slot)) ? 70 : 68)
      + week.slots.filter((s) => s.items.length).reduce((n, s) => n + slotPoints(s.slot), 0);
    const hasDye = week.dyes && week.dyes.length;
    const dyeTip = !hasDye
      ? `${noDyes}<a href="#" data-tab-link="rules">顏色與染劑對照</a>可以查各色系用哪種染劑。`
      : max >= 100
        ? '每個部位的染色答案列在裝備下方，照著染（精準染色 +2、同色系 +1）可以當保險，萬一有部位沒穿到金牌也能補回分數。'
        : `每個部位的染色答案列在裝備下方，照著染（精準染色 +2、同色系 +1）全部精準染色可再加 ${2 * week.dyes.length} 分，最多 ${Math.min(100, max + 2 * week.dyes.length)} 分。`;
    const weapon = dyeFor(week, 'weapon');
    $('#week-body').innerHTML = `<div class="callout">${missing.length ? `${missing.join('、')}還沒有對應的道具資料；其他` : '所有'}提示部位穿金牌裝備：基本分 + 金牌 = ${Math.min(100, max)} 分${max >= 100 ? '（理論上已滿分）' : `，還差 ${100 - max} 分`}。${dyeTip}</div>`
      + (hasDye ? '' : renderDyeGuess(week))
      + week.slots.map((s) => renderSlot(s, 0, week)).join('')
      + (weapon ? `<div class="slot">${slotHead('weapon', '<span class="hint">只看染色</span>')}${dyeTag(weapon)}</div>` : '')
      + (hasDye ? week.dyes.filter((d) => d.slot !== 'weapon' && !week.slots.some((s) => s.slot === d.slot))
        .map((d) => `<div class="slot">${slotHead(d.slot, '<span class="hint">只看染色</span>')}${dyeTag(d)}</div>`).join('') : '');
    fillPrices();
  }

  // Slots shown above carry their own notes; the rest go here.
  const shownSlots = new Set([...document.querySelectorAll('#week-body .slot[data-slot]')].map((el) => el.dataset.slot));
  const notes = week.notes ? Object.entries(week.notes).filter(([k, v]) => v && !shownSlots.has(k)) : [];
  $('#week-notes').innerHTML = (notes.length ? `<h3>其他部位的取得方式</h3>${notes.map(([k, v]) => `<details class="card more-info"><summary><b>${esc(SLOT_LABEL[k] || k)}</b>（提示：${esc((week.slots.find((s) => s.slot === k) || {}).hint || '')}）</summary><pre>${esc(v)}</pre></details>`).join('')}` : '')
    + (week.video ? `<p class="note">資料來源：<a href="https://www.bilibili.com/video/${esc(week.video)}" target="_blank" rel="noopener">游玩C哩醬第 ${week.period} 期攻略影片</a></p>` : '');
}

/* ---------- search ---------- */

// The full item list (~8 MB) is downloaded once, however many searches wait on it.
let allItemsP;
const ensureAllItems = () => (allItemsP ||= getJSON('data/items.json').then((items) => {
  for (const it of Object.values(items)) it.f = [it.n, it.zt, it.zh, it.en].map(fold);   // folded once, not per keystroke
  state.allItems = items;
  const slots = [...new Set(Object.values(items).map((i) => i.s))].filter(Boolean);
  $('#slot-filter').innerHTML = '<option value="">全部部位</option>' + slots.map((s) => `<option>${esc(s)}</option>`).join('');
}).catch((err) => { allItemsP = null; throw err; }));

// Variant characters people type interchangeably (遊擊/游擊 …).
const VARIANTS = { 遊: '游', 臺: '台', 裡: '裏', 着: '著', 衞: '衛', 綫: '線', 羣: '群', 峯: '峰', 爲: '為', 鈎: '鉤', 污: '汙', 劍: '劍', 剑: '劍' };
const fold = (str) => String(str || '').toLowerCase().replace(/[\s・·]/g, '').replace(/./g, (c) => VARIANTS[c] || c);

let searchTimer;
async function runSearch() {
  const typed = $('#q').value;
  const q = fold(typed);
  if (!q) { $('#results').innerHTML = '<p class="empty">輸入關鍵字開始查詢。</p>'; return; }
  if (!state.allItems) {
    $('#results').innerHTML = '<p class="empty">載入道具資料中…</p>';
    try { await ensureAllItems(); } catch (err) {
      $('#results').innerHTML = `<p class="empty">道具資料載入失敗：${esc(err.message)}，再查一次會重試。</p>`;
      return;
    }
    if ($('#q').value !== typed) return;   // a newer search ran while this one waited
  }
  const slot = $('#slot-filter').value;
  const needSrc = $('#has-src').checked;
  const hits = [];
  for (const [id, it] of Object.entries(state.allItems)) {
    if (slot && it.s !== slot) continue;
    if (needSrc && !(it.src && it.src.length)) continue;
    // n = 繁中 name, zt = CN name in Traditional (what the CN guides call it).
    let rank = 9;
    for (const n of it.f) {
      if (!n) continue;
      if (n === q) rank = Math.min(rank, 0);
      else if (n.startsWith(q)) rank = Math.min(rank, 1);
      else if (n.includes(q)) rank = Math.min(rank, 2);
    }
    if (rank < 9) hits.push([rank + (isTW() && it.notw ? 3 : 0), it.n.length, id]);
  }
  hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const shown = hits.slice(0, 200);
  $('#results').innerHTML = shown.length
    ? (hits.length > shown.length ? `<p class="note">共 ${hits.length} 筆，顯示最相關的 ${shown.length} 筆，可再加字或選部位縮小範圍。</p>` : '')
      + shown.map(([, , id]) => {
        const it = state.allItems[id];
        const alias = it.zt ? `<span class="sub">國服：${esc(it.zt)}</span>` : '';
        const missing = isTW() && it.notw ? '｜台服未實裝' : '';
        return `<button class="row" data-item="${id}"><span>${esc(it.n)} ${alias}</span><span class="sub">${esc(it.s || '')}｜${esc(srcShort(it))}${missing}</span></button>`;
      }).join('')
    : '<p class="empty">找不到符合的道具。</p>';
}

/* ---------- rules & dyes ---------- */

function renderRules() {
  $('#rules').textContent = state.weeks.rules || '';
  $('#dyes').innerHTML = state.dyes.length ? state.dyes.map((d) => {
    const item = isTW() ? d.item_tw || d.item : d.item;
    return `<button class="chip" data-item="${item}"><span class="sw" style="background:${cssColor(d.hex)}"></span>${esc(isTW() ? d.n : d.zt)}</button>`;
  }).join('') : '<p class="empty">染劑資料載入失敗，重新整理再試一次。</p>';
  $('#dye-note').textContent = isTW()
    ? '台港澳版還在 7.5 版之前，每個顏色用各自的染劑（例如「木炭灰染劑」）。點顏色看取得方式。'
    : '國服 7.5 版起一般顏色都用「通用染劑」染，少數顏色要用「追加染劑1／2」。點顏色看取得方式。';
}

/* ---------- market tax ---------- */

const UNIVERSALIS = 'https://universalis.app/api/v2';
const TAX_CITIES = [
  ['Limsa Lominsa', '利姆薩·羅敏薩', '利姆萨·罗敏萨'], ['Gridania', '格里達尼亞', '格里达尼亚'],
  ["Ul'dah", '烏爾達哈', '乌尔达哈'], ['Ishgard', '伊修加爾德', '伊修加德'], ['Kugane', '黃金港', '黄金港'],
  ['Crystarium', '水晶都', '水晶都'], ['Old Sharlayan', '舊薩雷安', '旧萨雷安'], ['Tuliyollal', '圖萊尤拉', '图莱尤拉'],
];
const TAX_REGION = { tw: '繁中服', cn: '中国' };
const tax = { dcs: null, names: null, rates: {}, picked: [], at: 0 };
const TAX_TTL = 3600000;   // rates change during the week; a tab left open refetches after an hour

// Universalis answers all zeros for a world nobody has uploaded rates for; 5% is the normal rate.
const hasRates = (r) => r && TAX_CITIES.some(([k]) => r[k]);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const taxLabel = (v) => (v === undefined ? '—' : v >= 5 ? '不減稅' : `減稅 ${v}%`);

async function taxWorlds() {
  if (!tax.dcs) {
    const [dcs, worlds] = await Promise.all([getJSON(`${UNIVERSALIS}/data-centers`), getJSON(`${UNIVERSALIS}/worlds`)]);
    tax.dcs = dcs.map((dc) => ({ ...dc, worlds: dc.worlds.map(Number) }));
    tax.names = Object.fromEntries(worlds.map((w) => [w.id, w.name]));
  }
  return tax.dcs.filter((dc) => dc.region === TAX_REGION[state.server]);
}

async function taxRates(world) {
  if (!tax.rates[world]) tax.rates[world] = getJSON(`${UNIVERSALIS}/tax-rates?world=${world}`)
    // Real numbers only, since they go into HTML; anything else is left out and shown as —.
    .then((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => isNum(v))))
    .catch((err) => { delete tax.rates[world]; throw err; });
  return tax.rates[world];
}

// Worlds shown when the viewer hasn't picked any: 利維坦 and 奧汀 on 繁中服.
const TAX_DEFAULT = { tw: [4030, 4032] };
const taxKey = () => `taxWorlds-${state.server}`;

function taxPicked(ids) {
  const saved = (store.get(taxKey()) || '').split(',').map(Number).filter((w) => ids.includes(w));
  if (saved.length) return saved;
  const def = (TAX_DEFAULT[state.server] || []).filter((w) => ids.includes(w));
  return def.length ? def : ids.slice(0, 1);
}

async function renderTax() {
  let dcs;
  try { dcs = await taxWorlds(); } catch (err) {
    $('#tax-body').innerHTML = `<p class="empty">稅率資料載入失敗：${esc(err.message)}</p>`;
    return;
  }
  tax.picked = taxPicked(dcs.flatMap((dc) => dc.worlds));
  $('#tax-world').innerHTML = dcs.map((dc) => `<div class="chips">${dcs.length > 1 ? `<span class="note">${esc(dc.name)}</span>` : ''}${
    dc.worlds.map((w) => `<button class="chip" data-world="${w}" aria-pressed="${tax.picked.includes(w)}">${esc(tax.names[w] || w)}</button>`).join('')}</div>`).join('');
  await renderTaxWorlds();
}

function toggleTaxWorld(w) {
  const i = tax.picked.indexOf(w);
  if (i >= 0 && tax.picked.length > 1) tax.picked.splice(i, 1);
  else if (i < 0) tax.picked.push(w);
  store.set(taxKey(), tax.picked.join(','));
  document.querySelectorAll('#tax-world [data-world]').forEach((b) => b.setAttribute('aria-pressed', String(tax.picked.includes(Number(b.dataset.world)))));
  renderTaxWorlds();
}

async function renderTaxWorlds() {
  const picked = [...tax.picked];
  const cn = state.server === 'cn';
  const dcs = tax.dcs.filter((d) => d.worlds.some((w) => picked.includes(w)));
  const worlds = dcs.flatMap((d) => d.worlds);
  const rates = await Promise.all(worlds.map((w) => taxRates(w).catch(() => null)));
  if (picked.join() !== tax.picked.join()) return;
  const rate = (w) => rates[worlds.indexOf(w)];
  const city = ([, tw, zh]) => (cn ? zh : tw);
  $('#tax-body').innerHTML = `<div class="tax-cards">${picked.map((w) => {
    const r = rate(w);
    return `<div class="card tax"><div class="plan-head">${esc(tax.names[w])}</div>${hasRates(r)
      ? TAX_CITIES.map((c) => `<div class="tax-row${r[c[0]] < 5 ? ' cut' : ''}"><span>${city(c)}</span><b>${taxLabel(r[c[0]])}</b></div>`).join('')
      : '<p class="note">目前沒有人上傳這個伺服器的稅率資料，請以遊戲內為準。</p>'}</div>`;
  }).join('')}</div>`;
  $('#tax-all').innerHTML = dcs.map((dc) => `<table class="tax-table"><thead><tr><th>${dcs.length > 1 ? esc(dc.name) : ''}</th>${
    dc.worlds.map((w) => `<th${picked.includes(w) ? ' class="me"' : ''}>${esc(tax.names[w])}</th>`).join('')}</tr></thead><tbody>${
    TAX_CITIES.map((c) => `<tr><th>${city(c)}</th>${dc.worlds.map((w) => {
      const r = rate(w);
      const me = picked.includes(w) ? ' me' : '';
      return hasRates(r) ? `<td class="${r[c[0]] < 5 ? 'cut' : ''}${me}">${r[c[0]] === undefined ? '—' : `${r[c[0]]}%`}</td>` : `<td class="na${me}">—</td>`;
    }).join('')}</tr>`).join('')}</tbody></table>`).join('');
}

/* ---------- market prices ---------- */

// Lowest listing on the 繁中服 data center, read live from Universalis like the tax tab.
// Universalis only knows items that are tradable in the newest global patch, so the
// per-colour dyes the 繁中 server still uses come back unresolved (no price).
const MARKET_DC = '陸行鳥';
// 陸行鳥 is the 繁中服's only data center (all 8 worlds), so its lowest price is the whole region's.
const MARKET_LABEL = '繁中服';
const market = {};   // id → Promise of { price, world, hq, at } | { none: true, at } | null

function priceSlot(id) {
  return isTW() ? `<span class="price" data-price="${id}"></span>` : '';
}

function marketEntry(v) {
  if (!v || !v.lastUploadTime) return null;   // nobody has ever uploaded this item
  const l = (v.listings || [])[0];
  // lastUploadTime is the newest upload from any of the 8 worlds. The price's own age is the
  // upload time of the world the cheapest listing is on; "nobody is selling" is only as fresh
  // as the world that was checked longest ago (worlds never uploaded are 0 and left out).
  const times = v.worldUploadTimes || {};
  const known = Object.values(times).filter(Boolean);
  const e = l ? { price: l.pricePerUnit, world: l.worldName, hq: !!l.hq, at: times[l.worldID] || v.lastUploadTime }
    : { none: true, at: known.length ? Math.min(...known) : v.lastUploadTime };
  // Real numbers only: these values go into the page's HTML. Malformed data counts as no price.
  return isNum(e.at) && (e.none || isNum(e.price)) ? e : null;
}

function loadPrices(ids) {
  const want = [...new Set(ids)].filter((id) => !(id in market));
  for (let i = 0; i < want.length; i += 100) {
    const chunk = want.slice(i, i + 100);
    // Two or more ids give { items, unresolvedItems }; one id gives the item itself (404 if not tradable).
    const url = `${UNIVERSALIS}/${encodeURIComponent(MARKET_DC)}/${chunk.join(',')}?listings=1&entries=0`;
    const req = fetch(url).then(async (res) => {
      if (res.status === 404 && chunk.length === 1) return {};   // the one item isn't tradable
      if (!res.ok) throw new Error(res.status);
      const d = await res.json();
      return d.items ? d.items : { [d.itemID]: d };
    }).catch(() => {
      chunk.forEach((id) => delete market[id]);   // a failed request is retried next time
      return null;
    });
    // undefined = the request failed; null = no price for this item.
    chunk.forEach((id) => { market[id] = req.then((items) => (items ? marketEntry(items[id]) : undefined)); });
  }
  return Promise.all(ids.map((id) => market[id]));
}

const gil = (n) => `${n.toLocaleString()} 金幣`;
function ago(ms) {
  const h = (Date.now() - ms) / 3600000;
  return h < 1 ? '1 小時內' : h < 24 ? `${Math.floor(h)} 小時前` : `${Math.floor(h / 24)} 天前`;
}

// Uploads older than 3 days are shown greyed out as possibly outdated.
const stale = (ms) => Date.now() - ms >= 3 * 86400000;

async function fillPrices() {
  if (!isTW()) return;
  const els = [...document.querySelectorAll('[data-price]:empty')];
  if (!els.length) return;
  const ids = els.map((el) => el.dataset.price);
  const vals = await loadPrices(ids).catch(() => []);
  els.forEach((el, i) => {
    const v = vals[i];
    if (!v || !isTW()) return;
    // The price is whatever a player last uploaded, so its age goes right next to it.
    el.textContent = `${v.none ? '市場無人上架' : `市場 ${v.price.toLocaleString()}`}・${ago(v.at)}${stale(v.at) ? '，可能過時' : ''}`;
    el.classList.toggle('stale', stale(v.at));
    el.title = v.none
      ? `${MARKET_LABEL}有資料的伺服器都沒有人上架，最舊的一筆資料是${ago(v.at)}上傳（Universalis），不是即時狀況`
      : `${MARKET_LABEL}有資料的伺服器中的最低價${v.world ? `（在${v.world}）` : ''}，${ago(v.at)}由玩家上傳（Universalis），不是即時價格`;
  });
}

async function fillMarket(id) {
  const [v] = await loadPrices([String(id)]).catch(() => [null]);
  const el = document.querySelector(`[data-market="${id}"]`);
  if (!el) return;
  const link = `<a href="https://universalis.app/market/${id}" target="_blank" rel="noopener">Universalis</a>`;
  el.innerHTML = v === undefined
    ? '<span class="note">市場價格載入失敗，稍後再打開一次試試。</span>'
    : !v
    ? '<span class="note">市場價格：查不到（不能在市場交易，或 Universalis 沒有收錄，例如台港澳的各色染劑）。</span>'
    : v.none
      ? `市場價格：${MARKET_LABEL}目前沒有人上架<span class="note">（最舊的資料是${ago(v.at)}更新${stale(v.at) ? '，可能過時' : ''}，${link}）</span>`
      : `市場價格：${MARKET_LABEL}最低 <b>${gil(v.price)}</b>${v.world || v.hq ? `（${[v.world ? `在${esc(v.world)}` : '', v.hq ? 'HQ' : ''].filter(Boolean).join('，')}）` : ''}<span class="note">${ago(v.at)}更新${stale(v.at) ? '，可能過時' : ''}，玩家上傳的資料，以遊戲內為準（${link}）</span>`;
}

/* ---------- crafting calculator ---------- */

// Recipes are the 繁中 client's own (tw-recipes), so everything listed exists on the 繁中服.
// Each material is either bought (the cheaper of an NPC gil shop and the 繁中服 market's
// lowest listing) or crafted from its own materials, whichever costs less per unit; the
// player can flip any craftable material by hand.
const craft = { data: null, id: null, qty: 1, force: {}, prices: {}, gather: false };
const GATHER_JOB = { 0: 16, 1: 16, 2: 17, 3: 17, 4: 18, 5: 18 };   // node type → 採掘師 / 園藝師 / 漁師
const MAX_DEPTH = 10;

const loadCraft = () => (craft.p ||= getJSON('data/craft.json').then((d) => { craft.data = d; return d; })
  .catch((err) => { craft.p = null; throw err; }));
const cItem = (id) => craft.data.items[id] || { n: `#${id}` };
const recipeOf = (id) => { const r = cItem(id).r; return r ? craft.data.recipes[r[0]] : null; };
const jobName = (j) => craft.data.jobs[j] || '';

let craftTimer;
async function runCraftSearch() {
  const q = fold($('#craft-q').value);
  const box = $('#craft-results');
  if (!q) { box.innerHTML = ''; return; }
  try { await loadCraft(); } catch (err) { box.innerHTML = `<p class="empty">配方資料載入失敗：${esc(err.message)}</p>`; return; }
  const hits = [];
  for (const [id, it] of Object.entries(craft.data.items)) {
    if (!it.r) continue;
    const n = fold(it.n);
    const rank = n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 9;
    if (rank < 9) hits.push([rank, it.n.length, id]);
  }
  hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const shown = hits.slice(0, 30);
  box.innerHTML = shown.length
    ? (hits.length > shown.length ? `<p class="note">共 ${hits.length} 筆，顯示最相關的 ${shown.length} 筆。</p>` : '')
      + shown.map(([, , id]) => {
        const r = recipeOf(id);
        return `<button class="row" data-craft="${id}"><span>${esc(cItem(id).n)}</span><span class="sub">${esc(jobName(r[1]))} ${r[2]} 級</span></button>`;
      }).join('')
    : '<p class="empty">找不到可以製作的道具。這裡只收繁中服已有的製作配方。</p>';
}

// Every item the tree can reach through recipes (all of them, so flipping buy/craft needs no new prices).
function craftIds(id, seen = new Set(), depth = 0) {
  if (seen.has(id) || depth > MAX_DEPTH) return seen;
  seen.add(id);
  const r = recipeOf(id);
  if (r) r[4].forEach(([i]) => craftIds(String(i), seen, depth + 1));
  return seen;
}

// Cheapest way to buy one: NPC gil shop or market lowest listing. null = no price known.
// A 部族商人 (s[5]) needs tribe reputation first, so its price only counts when nothing else has one.
function buyCost(id) {
  const it = cItem(id);
  const opts = [];
  if (it.s && !it.s[5]) opts.push({ unit: it.s[0], how: 'npc' });
  const v = craft.prices[id];
  if (v && !v.none) opts.push({ unit: v.price, how: 'market' });
  if (!opts.length && it.s) opts.push({ unit: it.s[0], how: 'npc', tribe: true });
  opts.sort((x, y) => x.unit - y.unit);
  return opts[0] || null;
}

// Cheapest way to get q of an item: { how: 'craft'|'npc'|'market'|'gather'|'none', cost, unit, missing }.
// Crafting counts whole batches (a recipe that makes 3 costs the same for 1 as for 3), and
// wins only when every material is priced and it really is cheaper. missing = unpriced materials.
function best(id, q, memo, path = new Set()) {
  const key = `${id}|${q}`;
  if (memo[key]) return memo[key];
  const it = cItem(id);
  const buy = buyCost(id);
  const bought = buy && { ...buy, cost: buy.unit * q, missing: new Set() };
  let made = null;
  const r = recipeOf(id);
  if (r && !path.has(id) && path.size < MAX_DEPTH) {
    path.add(id);
    const n = Math.ceil(q / r[3]);
    let cost = 0;
    const missing = new Set();
    for (const [i, amt] of r[4]) {
      const c = best(String(i), n * amt, memo, path);
      cost += c.cost;
      c.missing.forEach((m) => missing.add(m));
    }
    path.delete(id);
    made = { how: 'craft', cost, missing };
  }
  const gathered = (it.g || it.f) && { how: 'gather', cost: 0, missing: new Set() };
  const force = craft.force[id];
  let p;
  if (force === 'craft' && made) p = made;
  else if (force === 'buy' && bought) p = bought;
  else if (craft.gather && gathered) p = gathered;   // 「能採集的都自己採」: gathering costs nothing
  else if (made && (!bought || (!made.missing.size && made.cost < bought.cost))) p = made;
  else if (bought) p = bought;
  else if (gathered) p = gathered;
  else p = { how: 'none', cost: 0, missing: new Set([id]) };
  p = { ...p, canCraft: !!made, canBuy: !!bought };
  memo[key] = p;
  return p;
}

// Decide every item from the total amount the whole tree needs of it. Items are taken in
// order of their longest recipe path from the top, so all of an item's users come first.
// have = how many of each material the player already holds; only the shortfall is planned.
const HAVE = { how: 'have', cost: 0, missing: new Set() };
function planAll(root, qty, have = {}) {
  const lvl = { [root]: 0 };
  let changed = true;
  for (let round = 0; changed && round <= MAX_DEPTH; round++) {
    changed = false;
    for (const [id, l] of Object.entries(lvl)) {
      const r = recipeOf(id);
      if (!r || l >= MAX_DEPTH) continue;
      for (const [i] of r[4]) {
        const k = String(i);
        if (!(k in lvl) || lvl[k] < l + 1) { lvl[k] = l + 1; changed = true; }
      }
    }
  }
  const order = Object.keys(lvl).sort((x, y) => lvl[x] - lvl[y]);
  const memo = {};
  const need = { [root]: qty };
  const dec = {};
  const crafts = {};
  const short = {};
  for (const id of order) {
    if (!need[id]) continue;
    short[id] = Math.max(0, need[id] - (id === root ? 0 : have[id] || 0));
    const p = short[id] ? best(id, short[id], memo) : HAVE;
    dec[id] = p;
    if (p.how !== 'craft') continue;
    const r = recipeOf(id);
    crafts[id] = Math.ceil(short[id] / r[3]);
    for (const [i, amt] of r[4]) need[i] = (need[i] || 0) + crafts[id] * amt;
  }
  return { need, short, dec, crafts, order };
}

const ET_HOURS = (spawns) => spawns.map((h) => `${h}:00`).join('、');
// Eorzea time runs 3600/175 times faster: one Eorzea day is 70 real minutes, one Eorzea minute 35/12 real seconds.
const ET_MIN_MS = 35000 / 12;
const etMinute = (now) => Math.floor(now / ET_MIN_MS) % 1440;
// Real ms until a timed node closes (open) or next appears, from the spawn hours and how many Eorzea minutes it stays.
function nodeWindow(spawns, dur, now = Date.now()) {
  const m = etMinute(now);
  const into = Math.min(...spawns.map((h) => (m - h * 60 + 1440) % 1440));
  const off = (now % ET_MIN_MS);
  if (into < dur) return { open: true, ms: (dur - into) * ET_MIN_MS - off };
  return { open: false, ms: Math.min(...spawns.map((h) => (h * 60 - m + 1440) % 1440 || 1440)) * ET_MIN_MS - off };
}
const mmss = (ms) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)} 分 ${s % 60} 秒`; };
const hhmm = (t) => new Date(t).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false });
function timerText(el, now) {
  const w = nodeWindow(el.dataset.spawns.split(',').map(Number), Number(el.dataset.dur), now);
  el.classList.toggle('open', w.open);
  el.textContent = w.open ? `現在能採，還剩 ${mmss(w.ms)}` : `還要等 ${mmss(w.ms)}（約 ${hhmm(now + w.ms)} 出現）`;
}
// One ticker for every countdown in the list; it updates only the countdown text, so the list (and its focus) isn't redrawn.
let timerTick = 0;
function startTimers() {
  const tick = () => {
    const els = document.querySelectorAll('#craft-body .gtimer');
    if (!els.length) { clearInterval(timerTick); timerTick = 0; return; }
    const now = Date.now();
    els.forEach((el) => timerText(el, now));
  };
  tick();
  if (!timerTick && document.querySelector('#craft-body .gtimer')) timerTick = setInterval(tick, 1000);
}
// live = HTML for the list, with a real-time countdown after each timed node; otherwise plain text (copy text).
function gatherWhere(it, live) {
  const out = [];
  for (const i of it.g || []) {
    const [place, x, y, lv, type, spawns, dur] = craft.data.nodes[i];
    const timed = spawns ? `，限時採集點：艾歐澤亞時間 ${ET_HOURS(spawns)} 出現，每次 ${dur / 60} 小時` : '';
    const text = `${jobName(GATHER_JOB[type])} ${lv} 級・${place} X:${x} Y:${y}${timed}`;
    out.push(live ? esc(text) + (spawns ? `・<span class="gtimer" data-spawns="${spawns}" data-dur="${dur}"></span>` : '') : text);
  }
  for (const i of it.f || []) {
    const [place, x, y, lv] = craft.data.fish[i];
    const text = `${jobName(18)} ${lv} 級・${place} X:${x} Y:${y}`;
    out.push(live ? esc(text) : text);
  }
  return out;
}
const npcAt = (s) => `${s[1]}（${s[2]} X:${s[3]} Y:${s[4]}）${s[5] ? '，部族商人，可能要先提升友好部族聲望才買得到' : ''}`;
const npcWhere = (s) => `NPC 商店 ${gilN(s[0])} 金幣：${npcAt(s)}`;

const gilN = (n) => Math.round(n).toLocaleString();
function priceAge(id) {
  const v = craft.prices[id];
  return v && !v.none ? `<span class="note${stale(v.at) ? ' stale' : ''}">・${ago(v.at)}更新${stale(v.at) ? '，可能過時' : ''}</span>` : '';
}
function howTag(id, p) {
  const it = cItem(id);
  if (p.how === 'craft') { const r = recipeOf(id); return `<span class="tag craft">自己做・${esc(jobName(r[1]))} ${r[2]} 級</span>`; }
  if (p.how === 'npc') return `<span class="tag">NPC 買 ${gilN(p.unit)}${p.tribe ? '（部族商人）' : ''}</span>`;
  if (p.how === 'market') return `<span class="tag">市場買 ${gilN(p.unit)}</span>${priceAge(id)}`;
  if (p.how === 'have') return '<span class="tag">已經有了</span>';
  if (p.how === 'gather') return `<span class="tag">自己採集（${p.canBuy ? '' : '沒有市價，'}不計成本）</span>`;
  return `<span class="tag warn">${it.m ? '市場查不到價格' : '不能在市場交易'}</span>`;
}
function flipBtn(id, p) {
  if (id === craft.id) return '';
  return (p.how !== 'craft' && p.canCraft ? `<button class="link" data-craft-flip="${id}" data-to="craft">改成自己做</button>` : '')
    + (p.how !== 'npc' && p.how !== 'market' && p.canBuy ? `<button class="link" data-craft-flip="${id}" data-to="buy">改成直接買</button>` : '')
    + (craft.gather && p.how !== 'gather' && (cItem(id).g || cItem(id).f) ? `<button class="link" data-craft-flip="${id}" data-to="">改成自己採</button>` : '');
}

// Returns [html, cost]. A crafted item's cost is its whole batches, i.e. the sum of its materials.
function treeHtml(id, qty, dec, depth) {
  const p = dec[id];
  const it = cItem(id);
  const r = p.how === 'craft' && depth < MAX_DEPTH ? recipeOf(id) : null;
  const n = r ? Math.ceil(qty / r[3]) : 0;
  let cost = p.how === 'craft' ? 0 : p.unit ? p.unit * qty : 0;
  let kids = '';
  if (r) {
    const parts = r[4].map(([i, amt]) => treeHtml(String(i), n * amt, dec, depth + 1));
    cost = parts.reduce((sum, [, c]) => sum + c, 0);
    kids = `<ul>${parts.map(([h]) => `<li>${h}</li>`).join('')}</ul>`;
  }
  const batch = r && r[3] > 1 ? `<span class="note">（一次做 ${r[3]} 個，做 ${n} 次）</span>` : '';
  const shown = p.how === 'none' || depth === 0 ? '' : `<span class="cost">${gilN(cost)}</span>`;
  return [`<div class="node"><span class="nm">${esc(it.n)} ×${qty}</span> ${howTag(id, p)}${batch} ${flipBtn(id, p)}${shown}</div>${kids}`, cost];
}

async function renderCraft() {
  const body = $('#craft-body');
  if (!craft.id) { body.innerHTML = ''; return; }
  try { history.replaceState(null, '', craftHash()); } catch (_) { /* ignore */ }
  const root = craft.id;
  const ids = [...craftIds(root)];
  const want = ids.filter((id) => cItem(id).m && !(id in craft.prices));
  if (want.length) {
    body.innerHTML = '<p class="empty">讀取繁中服市場價格中…</p>';
    const vals = await loadPrices(want).catch(() => []);
    want.forEach((id, i) => { if (vals[i] !== undefined) craft.prices[id] = vals[i]; });
    if (root !== craft.id) return;   // another item was picked meanwhile
  }
  const failed = want.filter((id) => !(id in craft.prices)).length;
  const qty = craft.qty;
  const have = haveOf();
  const { need, short, dec: memo, crafts, order } = planAll(root, qty, have);
  const owned = order.some((id) => need[id] && have[id]);
  const r = recipeOf(root);

  // Cost of making it = what you pay for everything bought, from the batched totals.
  const leaves = order.filter((id) => memo[id] && memo[id].how !== 'craft')
    .sort((a, b) => memo[b].cost - memo[a].cost);   // the costly ones first
  const missing = leaves.filter((id) => memo[id].how === 'none');
  const makeCost = leaves.reduce((sum, id) => sum + memo[id].cost, 0);
  const sell = craft.prices[root];
  const mkt = sell && !sell.none ? sell.price * qty : null;
  const npc = cItem(root).s ? cItem(root).s[0] * qty : null;

  // Compare per item: one batch can make more than asked for (a recipe that yields 3).
  // A 部族商人's price only counts when the market has none, like buyCost().
  const made = crafts[root] * r[3];
  const sellUnit = sell && !sell.none ? sell.price : null;
  const rs = cItem(root).s;
  const npcUnit = rs && (!rs[5] || sellUnit == null) ? rs[0] : null;
  const buyUnit = [sellUnit, npcUnit].filter((x) => x != null).sort((x, y) => x - y)[0];
  let verdict;
  if (buyUnit == null) {
    verdict = '市場上查不到成品的價格，沒辦法比較自己做和直接買。';
  } else if (missing.length) {
    verdict = '有材料查不到價格，自己做的成本少算了這些材料，下面的比較只能參考。';
  } else if (made === qty) {
    const diff = buyUnit * qty - makeCost;
    verdict = diff > 0 ? `<b>自己做比較划算</b>，比直接買省 ${gilN(diff)} 金幣。` : `<b>直接買比較划算</b>，自己做要多花 ${gilN(-diff)} 金幣。`;
  } else {
    const makeUnit = makeCost / made;
    const per = `做一批會做出 ${made} 個（比需要的多 ${made - qty} 個），平均每個 ${gilN(makeUnit)} 金幣；直接買每個 ${gilN(buyUnit)} 金幣。`;
    if (makeUnit < buyUnit) {
      verdict = `${per}<b>自己做比較划算</b>，每個省 ${gilN(buyUnit - makeUnit)} 金幣。`
        + (buyUnit * qty < makeCost ? `不過如果只需要 ${qty} 個、多做的用不到，直接買 ${qty} 個只要 ${gilN(buyUnit * qty)} 金幣，比做一批的 ${gilN(makeCost)} 金幣少。` : '');
    } else {
      verdict = `${per}<b>直接買比較划算</b>，自己做每個貴 ${gilN(makeUnit - buyUnit)} 金幣。`;
    }
  }

  // The shopping list, grouped by where each thing is picked up, with a plain-text line for 「複製清單文字」.
  const groups = new Map();
  for (const id of [...leaves].sort((a, b) => HOW_RANK[memo[a].how] - HOW_RANK[memo[b].how])) {
    const [g, line] = pickup(id, memo[id], short[id], have[id]);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push([id, line]);
  }
  const makes = order.filter((id) => crafts[id]).reverse().map((id) => {
    const rr = recipeOf(id);
    return [id, `${cItem(id).n}：${jobName(rr[1])} ${rr[2]} 級，做 ${crafts[id]} 次${rr[3] > 1 ? `（共 ${crafts[id] * rr[3]} 個）` : ''}${have[id] ? `（另外已有 ${have[id]} 個）` : ''}`];
  });
  craft.list = [...groups, ...makes.length ? [['自己做（照順序）', makes]] : []];
  const done = doneIds();
  const haveBox = (id) => `<label class="have">已有 <input type="number" min="0" max="9999" inputmode="numeric" data-have="${id}" aria-label="${esc(cItem(id).n)}已有數量" value="${have[id] || ''}"> 個</label>`;
  // Nothing left to tick for an item already on hand.
  const box = (id, text) => (memo[id].how === 'have' ? text : `<label><input type="checkbox" data-done="${id}"${done.includes(id) ? ' checked' : ''}> ${text}</label>`);
  const rowCls = (id) => (done.includes(id) ? ' class="done"' : '');
  const buyRows = [...groups].map(([g, rows]) => `<tr class="grp"><th colspan="4">${esc(g)}</th></tr>${rows.map(([id]) => {
    const p = memo[id];
    const it = cItem(id);
    // Two gathering spots are plenty for a shopping list, but a timed item shows all of its (at most 3)
    // so a spot that is up now is never hidden behind 「另有 N 個」.
    const spots = gatherWhere(it, true);
    const cap = it.g?.some((i) => craft.data.nodes[i][5]) ? 3 : 2;
    const where = [it.s ? esc(npcWhere(it.s)) : '', ...spots.slice(0, cap).map((s) => `可採集：${s}`), spots.length > cap ? `另有 ${spots.length - cap} 個採集點` : ''].filter(Boolean);
    return `<tr${rowCls(id)}><td>${box(id, esc(it.n))}</td><td class="num">${short[id].toLocaleString()}${have[id] ? `<div class="note">共 ${need[id].toLocaleString()}</div>` : ''}</td><td>${haveBox(id)} ${howTag(id, p)} ${flipBtn(id, p)}${where.length ? `<div class="note">${where.join('<br>')}</div>` : ''}</td><td class="num">${p.how === 'none' ? '—' : gilN(p.cost)}</td></tr>`;
  }).join('')}`).join('');
  const makeRows = makes.map(([id, text]) => `<li${rowCls(id)}>${box(id, esc(text))} ${id === root ? '' : haveBox(id)}</li>`).join('');

  body.innerHTML = `
    <div class="card craft-sum">
      <h3>${esc(cItem(root).n)} ×${qty}</h3>
      <p class="note">${esc(jobName(r[1]))} ${r[2]} 級配方，一次做出 ${r[3]} 個。${otherJobs(root)}</p>
      <table class="craft-cmp"><tbody>
        <tr><th>自己做（材料成本${craft.gather ? '，自己採集的不算錢' : ''}${owned ? '，已有的不算錢' : ''}${made > qty ? `，做出 ${made} 個` : ''}）</th><td class="num">${gilN(makeCost)} 金幣${missing.length ? '＋查不到價格的材料' : ''}</td></tr>
        <tr><th>直接買 ${qty} 個（市場最低價）</th><td class="num">${mkt != null ? `${gilN(mkt)} 金幣` : '查不到'}${priceAge(root)}</td></tr>
        ${npc != null ? `<tr><th>NPC 商店</th><td class="num">${gilN(npc)} 金幣<span class="note">・${esc(npcAt(cItem(root).s))}</span></td></tr>` : ''}
      </tbody></table>
      <p>${verdict}</p>
      ${failed ? `<p class="note warn">有 ${failed} 個道具的市場價格載入失敗，稍後重新選一次試試。</p>` : ''}
    </div>
    <h3>要準備的材料（照取得地點分組）</h3>
    <div class="craft-tools">
      <button class="chip" data-craft-copy="list">複製清單文字</button>
      <button class="chip" data-craft-copy="link">複製分享連結</button>
      <button class="chip" data-craft-clear>清除勾選</button>
      <span id="craft-progress" class="note"></span>
    </div>
    <p class="note">拿到一樣就勾一樣。已經有一部分的，在「已有」填數量，數量和花費就只算還缺的（填了中間材料，它要用的材料也會跟著少）。勾選和已有數量只存在這台裝置的瀏覽器；分享連結會帶上道具、數量、做／買和自己採集的設定，不會帶勾選和已有數量。</p>
    <div class="scroll-x"><table class="craft-list">
      <thead><tr><th>材料</th><th>還要</th><th>怎麼拿</th><th>小計（金幣）</th></tr></thead>
      <tbody>${buyRows}</tbody>
      <tfoot><tr><th colspan="3">合計</th><th class="num">${gilN(makeCost)}</th></tr></tfoot>
    </table></div>
    ${makeRows ? `<h3>要自己做的（照這個順序做）</h3><ul class="craft-make">${makeRows}</ul>` : ''}
    <h3>材料樹</h3>
    <p class="note">右邊是每一項的花費，自己做的是整批材料的合計。同一種材料出現在好幾個地方時，上面的清單會合併成整批一起算，所以總花費以「要準備的材料」的合計為準。材料樹不扣「已有」的數量。</p>
    <div class="craft-tree">${treeHtml(root, qty, owned ? planAll(root, qty).dec : memo, 0)[0]}</div>`;
  craftProgress();
  startTimers();
}

// Group title and copy-text line for one thing to pick up. Groups sort market → NPC → gathering → unknown.
const HAVE_GROUP = '已經有了';
const HOW_RANK = { market: 0, npc: 1, gather: 2, none: 3, have: 4 };
function pickup(id, p, n, have) {
  const it = cItem(id);
  if (p.how === 'have') return [HAVE_GROUP, `${it.n}・已有 ${have} 個，夠用`];
  const head = `${it.n} ×${n.toLocaleString()}${have ? `（另外已有 ${have} 個）` : ''}`;
  if (p.how === 'market') return ['市場布告板', `${head}・最低價每個 ${gilN(p.unit)} 金幣`];
  if (p.how === 'npc') return [`NPC 商店・${it.s[2]}`, `${head}・${it.s[1]} X:${it.s[3]} Y:${it.s[4]}・每個 ${gilN(p.unit)} 金幣`];
  if (p.how === 'gather') return [`採集・${(it.g?.length ? craft.data.nodes[it.g[0]] : craft.data.fish[it.f[0]])[0]}`, `${head}・${gatherWhere(it)[0]}`];
  return ['查不到怎麼取得', head];
}

// Ticks (per item and amount) and 已有 counts (per item) stay in this browser, for the last 20 lists each.
const saved = {};
const savedAll = (name) => (saved[name] ||= (() => { try { return JSON.parse(store.get(name)) || {}; } catch (_) { return {}; } })());
function save(name, key, v) {
  const all = savedAll(name);
  delete all[key];
  if (Object.keys(v).length) all[key] = v;
  saved[name] = Object.fromEntries(Object.entries(all).slice(-20));
  store.set(name, JSON.stringify(saved[name]));
}
const doneKey = () => `${craft.id}x${craft.qty}`;
const doneIds = () => savedAll('craft-done')[doneKey()] || [];
const haveOf = () => savedAll('craft-have')[craft.id] || {};
// The focused control in the craft list as a selector of its data- attributes, so focus survives a redraw.
function focusSel() {
  const el = document.activeElement;
  if (!el?.closest('#craft-body')) return null;
  return [...el.attributes].filter((a) => a.name.startsWith('data-')).map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join('') || null;
}
function craftProgress() {
  const boxes = [...document.querySelectorAll('#craft-body [data-done]')];
  boxes.forEach((b) => b.closest('tr, li').classList.toggle('done', b.checked));
  $('#craft-progress').textContent = `已勾 ${boxes.filter((b) => b.checked).length} / ${boxes.length} 項`;
}
function craftText() {
  const done = doneIds();
  return [`${cItem(craft.id).n} ×${craft.qty} 的材料清單`,
    ...craft.list.flatMap(([g, rows]) => ['', `【${g}】`, ...rows.map(([id, line]) => `${g === HAVE_GROUP ? '・' : done.includes(id) ? '☑' : '☐'} ${line}`)]),
    '', craftUrl()].join('\n');
}

// #craft-<id>[x<qty>][g][.<id>b|c ...]: item, amount, 「能採集的都自己採」, and each material flipped to buy (b) or craft (c).
const CRAFT_LINK = /^craft-(\d+)(?:x(\d+))?(g?)((?:\.\d+[bc])*)$/;
const craftHash = () => `#craft-${craft.id}${craft.qty > 1 ? `x${craft.qty}` : ''}${craft.gather ? 'g' : ''}`
  + Object.entries(craft.force).filter(([id]) => id !== craft.id && craftIds(craft.id).has(id)).map(([id, to]) => `.${id}${to[0]}`).join('');
const craftUrl = () => location.href.split('#')[0] + craftHash();
const clampQty = (v) => Math.min(999, Math.max(1, Math.floor(Number(v)) || 1));
function openCraftLink(m) {
  setTab('craft');
  loadCraft().then(() => {
    if (!craft.data.items[m[1]]?.r) return;
    $('#craft-qty').value = craft.qty = clampQty(m[2]);
    $('#craft-gather').checked = craft.gather = !!m[3];
    pickCraft(m[1], Object.fromEntries(m[4].split('.').slice(1).map((f) => [f.slice(0, -1), f.endsWith('b') ? 'buy' : 'craft'])));
  }).catch(() => {});
}

async function copyText(btn, text) {
  btn.dataset.label ||= btn.textContent;
  try { await navigator.clipboard.writeText(text); btn.textContent = '已複製'; } catch (_) { btn.textContent = '複製失敗，瀏覽器不允許'; }
  setTimeout(() => { btn.textContent = btn.dataset.label; }, 1500);
}

// The same item often has a recipe for several crafters; the calculator uses the lowest-level one.
function otherJobs(id) {
  const rs = cItem(id).r || [];
  const others = [...new Set(rs.slice(1).map((i) => craft.data.recipes[i][1]))].filter((j) => j !== recipeOf(id)[1]);
  return others.length ? `${others.map(jobName).join('、')}也能做（材料可能不同）。` : '';
}

function pickCraft(id, force = {}) {
  craft.id = String(id);
  craft.force = { ...force, [craft.id]: 'craft' };   // the item itself is always made; the summary compares with buying it
  $('#craft-results').innerHTML = '';
  $('#craft-q').value = cItem(id).n;
  renderCraft();
}

/* ---------- official announcements ---------- */

const NEWS_CAT = { event: '活動', update: '更新', maintain: '維護', other: '其他' };
const WEEKDAY = '日一二三四五六';
const news = { data: null };

function loadNews() {
  if (!news.data) news.data = getJSON('data/news.json').catch(() => { news.data = null; return { posts: [], failed: true }; });   // retried next time
  return news.data;
}

const isGameMaint = (p) => p.maint && !p.title.includes('官網');
const reopened = (p) => p.title.includes('已開機');   // the post says the servers are back up

function maintWhen(m) {
  // Times are Taiwan time (UTC+8) whatever the viewer's clock says.
  const tw = (iso) => { const d = new Date(new Date(iso).getTime() + 8 * 3600000); return { m: d.getUTCMonth() + 1, d: d.getUTCDate(), w: WEEKDAY[d.getUTCDay()], t: `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}` }; };
  const s = tw(m.start); const e = tw(m.end);
  return `${s.m}/${s.d}（${s.w}）${s.t}–${e.m === s.m && e.d === s.d ? '' : `${e.m}/${e.d} `}${e.t}`;
}

const newsUrl = (p) => `https://www.ffxiv.com.tw/web/news/news_content.aspx?id=${encodeURIComponent(p.id)}`;

// A game maintenance that hasn't ended and starts within a week goes on top of every tab.
async function renderNotice() {
  const { posts } = await loadNews();
  const now = Date.now();
  const up = isTW() ? posts.filter((p) => isGameMaint(p) && !reopened(p) && new Date(p.maint.end) > now && new Date(p.maint.start) - now < 7 * 86400000)
    .sort((a, b) => new Date(a.maint.start) - new Date(b.maint.start)) : [];
  $('#notice').innerHTML = up.map((p) => {
    const on = new Date(p.maint.start) <= now;
    return `<div class="callout notice${on ? ' now' : ''}"><b>${on ? '維護中' : '維護預告'}</b>：${maintWhen(p.maint)}（台灣時間），期間無法登入遊戲。
      <a href="${newsUrl(p)}" target="_blank" rel="noopener">${esc(p.title)}</a></div>`;
  }).join('');
}

async function renderNews() {
  const { posts, failed } = await loadNews();
  const now = Date.now();
  $('#news-body').innerHTML = posts.length ? `<div class="news">${posts.map((p) => {
    const when = p.maint
      ? `<span class="when">${isGameMaint(p) ? '維護時間' : '官網維護（不影響遊戲）'}：${maintWhen(p.maint)}</span>` : '';
    const past = p.maint && new Date(p.maint.end) < now ? ' past' : '';
    return `<div class="news-row${past}"><span class="date">${esc(p.date.slice(5).replace('-', '/'))} <span class="badge c-${esc(p.cat)}">${NEWS_CAT[p.cat] || '其他'}</span></span>
      <a href="${newsUrl(p)}" target="_blank" rel="noopener">${esc(p.title)}</a>${when}</div>`;
  }).join('')}</div>` : `<p class="empty">${failed ? '公告載入失敗，切到其他分頁再回來會重試。' : '目前沒有公告資料。'}</p>`;
}

/* ---------- job skills ---------- */

const jobs = { index: null, data: {}, cur: store.get('job') || null, quiz: null };

async function loadJobIndex() {
  if (!jobs.index) jobs.index = getJSON('data/jobs/index.json').catch((err) => { jobs.index = null; throw err; });
  return jobs.index;
}

async function loadJob(abbr) {
  if (!jobs.data[abbr]) jobs.data[abbr] = getJSON(`data/jobs/${abbr}.json`).catch((err) => { delete jobs.data[abbr]; throw err; });
  return jobs.data[abbr];
}

const sec = (v) => (v >= 60 && v % 60 === 0 ? `${v / 60} 分鐘` : `${v} 秒`);
const icon = (a) => (a.icon ? `<img class="ic" src="${esc(a.icon)}" alt="" loading="lazy" width="28" height="28">` : '<span class="ic"></span>');
const skill = (a) => `<button class="skill" data-skill="${a.id}">${icon(a)}<span>${esc(a.n)}</span></button>`;

let openersP = null;
const loadOpeners = () => (openersP ||= getJSON('data/jobs/openers.json').catch((err) => { openersP = null; throw err; }));

// Hand-transcribed standard opener (scripts/openers.py): ids are the job's skills; {n} is 爆發藥, 舞步 or a role action.
function openerHtml(o, acts, patch) {
  if (!o) return '';
  const byId = new Map(acts.map((a) => [a.id, a]));
  const tok = (t) => (typeof t === 'number' ? (byId.has(t) ? skill(byId.get(t)) : '')
    : t.or ? t.or.map(tok).join('<span class="or">或</span>')
    : `<span class="skill plain"><span>${esc(t.n)}</span></span>`);
  const row = (n, html) => `<div class="op-row"><span class="op-n">${n}</span><div class="skills">${html}</div></div>`;
  const pre = o.pre.length ? row('開打前', o.pre.map(tok).join('<span class="arrow">→</span>')) : '';
  const steps = o.steps.map(([g, ws], i) => row(i + 1, tok(g) + (ws.length ? `<div class="weaves"><span class="weave">↳ 穿插</span>${ws.map(tok).join('')}</div>` : ''))).join('');
  const newer = parseFloat(o.patch) > parseFloat(patch);
  return `<h3>起手順序</h3><p class="note">點技能會在那一列下方顯示說明。滿級的標準起手：照編號放 GCD 技能（共用冷卻的招），「穿插」的能力技在這招和下一招之間按。「開打前」是倒數時先放的。
    整理自 <a href="${esc(safeUrl(o.src))}" target="_blank" rel="noopener">The Balance</a> 的 ${esc(o.patch)} 版圖表，每一招都對過 ${esc(patch)} 版的技能資料。${newer
    ? `<b>這張圖是 ${esc(o.patch)} 版的，比台港澳目前的 ${esc(patch)} 版新，部分順序可能還用不到。</b>` : ''}</p><div class="opener">${pre}${steps}</div>`;
}

function recastText(a) {
  if (a.gcd) return a.recast === 2.5 ? '共用 GCD' : `GCD ${a.recast} 秒`;
  return `冷卻 ${sec(a.recast)}${a.charges > 1 ? `，可累積 ${a.charges} 次` : ''}`;
}

// What each skill continues a combo from: the data's combo field (a replaced skill counts as its
// replacement), plus the other skills its description names (「連擊條件：龍尾大迴旋或龍牙龍爪」).
function comboPrevs(all) {
  const up = new Map(all.filter((a) => a.up).map((a) => [a.id, a.up.id]));
  const final = (id) => { let x = id; for (let i = 0; i < 9 && up.has(x); i++) x = up.get(x); return x; };
  const byName = new Map(all.filter((a) => !a.up).map((a) => [a.n, a.id]));
  return (a) => {
    const s = new Set(a.combo ? [final(a.combo)] : []);
    const m = (a.desc || '').match(/連擊條件：([^\s　]+)/);
    if (m) m[1].split('或').forEach((n) => byName.has(n) && s.add(byName.get(n)));
    return s;
  };
}

// Combo chains: every path from a skill that starts a combo to the end of it.
// Skills a max-level character no longer has (a trait turned them into another one) are left
// out, and a combo that starts from one of them starts from its replacement instead.
function comboChains(all) {
  const prevs = comboPrevs(all);
  const acts = all.filter((a) => !a.up);
  const next = new Map();
  acts.forEach((a) => prevs(a).forEach((p) => next.set(p, [...(next.get(p) || []), a])));
  // A skill that only shows up in place of another one (魔交擊斬 for 交擊斬) is left out where the
  // regular skill continues the same step.
  next.forEach((l, k) => { if (l.some((b) => !b.alt)) next.set(k, l.filter((b) => !b.alt)); });
  // Chains start where the data's combo field points; a skill that only the descriptions name as
  // an alternative (魔回刺, 龍眼雷電) doesn't start a chain of its own.
  const dataStart = new Set(acts.filter((a) => a.combo).map((a) => [...prevs({ combo: a.combo })][0]));
  const byId = new Map(acts.map((a) => [a.id, a]));
  const chains = [];
  const walk = (path) => {
    const after = next.get(path[path.length - 1].id) || [];
    if (!after.length) { if (path.length > 1) chains.push(path); return; }
    after.forEach((b) => (path.includes(b) ? chains.push(path) : walk([...path, b])));
  };
  [...next.keys()].filter((id) => byId.has(id) && dataStart.has(id) && !prevs(byId.get(id)).size).forEach((id) => walk([byId.get(id)]));
  // A combo can also start from a skill that itself continues an earlier one only at lower levels.
  if (!chains.length) [...next.keys()].filter((id) => byId.has(id)).forEach((id) => walk([byId.get(id)]));
  // Lower-level chains that a later skill only extends show up inside the longer one.
  return chains.filter((c) => !chains.some((d) => d !== c && d.length > c.length && c.every((x, i) => d[i] === x)))
    .sort((a, b) => a[a.length - 1].lv - b[b.length - 1].lv);
}

// Same sentence with other numbers: show it once, with each changed number as old → new.
function numDiff(o, n) {
  const re = /\d+(?:\.\d+)?/g;
  if (!o || !n || o.replace(re, '#') !== n.replace(re, '#')) return '';
  const old = o.match(re) || [];
  let i = 0;
  return esc(n).replace(re, (v) => { const w = old[i++]; return w === v ? v : `<span class="old">${w}</span> → <b>${v}</b>`; });
}

function changeHtml(a) {
  const c = a.change;
  if (!c) return '';
  if (c.new) return '<div class="chg"><b>新技能</b></div>';
  const label = { lv: '習得等級', cast: '詠唱', recast: '冷卻', charges: '累積次數', combo: '連擊條件' };
  const unit = { cast: ' 秒', recast: ' 秒' };
  const rows = [
    ...Object.entries(c.fields || {}).map(([k, [o, n]]) => `${label[k] || k}：${esc(o)}${unit[k] || ''} → <b>${esc(n)}${unit[k] || ''}</b>`),
    ...(c.lines || []).map(([o, n]) => numDiff(o, n) || `<span class="old">${esc(o) || '（無）'}</span> → <b>${esc(n) || '（刪除）'}</b>`),
  ];
  return `<div class="chg">${rows.map((r) => `<div>${r}</div>`).join('')}</div>`;
}

// The 繁中 patch the data is on, and whether the servers are on it yet (from the official maintenance posts).
async function jobVersion(idx) {
  const { posts } = await loadNews();
  const up = posts.find((p) => p.maint && p.maint.patch === idx.patch && new Date(p.maint.start) > Date.now());
  return up
    ? `技能資料是 ${esc(idx.patch)} 版：台港澳 ${maintWhen(up.maint).split('）')[0]}）維護後才會套用，在那之前遊戲裡還是 ${esc(idx.prev)} 版，數值可能和下面不同。`
    : `技能資料是 ${esc(idx.patch)} 版（台港澳目前的版本），說明以 ${idx.level} 級角色為準。`;
}

async function renderJobs() {
  let idx;
  try { idx = await loadJobIndex(); } catch (err) {
    $('#job-body').innerHTML = `<p class="empty">技能資料載入失敗：${esc(err.message)}</p>`;
    return;
  }
  const roles = [...new Set(idx.jobs.map((j) => j.role))];
  if (!idx.jobs.some((j) => j.abbr === jobs.cur)) jobs.cur = null;
  $('#job-pick').innerHTML = roles.map((r) => `<div class="chips"><span class="note">${esc(r)}</span>${
    idx.jobs.filter((j) => j.role === r).map((j) => `<button class="chip" data-job="${j.abbr}" aria-pressed="${j.abbr === jobs.cur}">${esc(j.name)}${j.changes ? `<span class="sub">${j.changes} 項變動</span>` : ''}</button>`).join('')}</div>`).join('');
  $('#job-version').innerHTML = await jobVersion(idx);
  if (!jobs.cur) {
    const changed = idx.jobs.filter((j) => j.changes);
    $('#job-body').innerHTML = `<p class="empty">選一個職業，看連擊順序、爆發技能和每招的冷卻。</p>${changed.length
      ? `<div class="card"><b>${esc(idx.prev)} → ${esc(idx.patch)} 有調整的職業</b><p class="note">${changed.map((j) => `${esc(j.name)} ${j.changes} 項`).join('、')}；其他職業沒有變動。</p></div>` : ''}`;
    return;
  }
  renderJob(jobs.cur);
}

async function renderJob(abbr) {
  let job;
  try { job = await loadJob(abbr); } catch (err) {
    $('#job-body').innerHTML = `<p class="empty">技能資料載入失敗：${esc(err.message)}</p>`;
    return;
  }
  if (jobs.cur !== abbr) return;
  const idx = await loadJobIndex();
  const openers = await loadOpeners().catch(() => ({}));
  if (jobs.cur !== abbr) return;
  const acts = job.actions;
  jobs.acts = acts;
  const opener = openerHtml(openers[abbr], acts, idx.patch);
  const chains = comboChains(acts);
  const comboHtml = chains.length
    ? chains.map((c) => `<div class="chain">${c.map(skill).join('<span class="arrow">→</span>')}</div>`).join('')
    : '<p class="note">這個職業沒有固定的連擊技能。</p>';
  // Long cooldowns line up with the party's 2-minute buffs; 1-minute ones go in every minute.
  const oGCD = acts.filter((a) => !a.gcd && !a.up && a.recast >= 60);
  const burst = [[120, '每 2 分鐘（和隊伍團輔一起放）'], [60, '每 1 分鐘（2 分鐘時也一起放）']]
    .map(([t, label]) => [label, oGCD.filter((a) => a.recast === t)]).filter(([, l]) => l.length);
  const longer = oGCD.filter((a) => a.recast > 120);
  const burstHtml = burst.map(([label, l]) => `<div class="burst"><span class="note">${label}</span><div class="skills">${l.map(skill).join('')}</div></div>`).join('')
    + (longer.length ? `<div class="burst"><span class="note">更長冷卻（減傷、救急）</span><div class="skills">${longer.map(skill).join('')}</div></div>` : '');
  const changed = acts.filter((a) => a.change);
  const changeList = changed.length
    ? `<h3>${esc(idx.prev)} → ${esc(idx.patch)} 的變動</h3><details class="more-info"${changed.length <= 6 ? ' open' : ''}><summary>${changed.length} 個技能有調整</summary>
      <div class="chg-list">${changed.map((a) => `<div class="chg-row">${skill(a)}${changeHtml(a)}</div>`).join('')}</div></details>`
    : '';
  const rows = acts.map((a) => `<details class="act${a.up ? ' old' : ''}" data-act="${a.id}"><summary>${icon(a)}<span class="lv">Lv${a.lv}</span><span class="nm">${esc(a.n)}${a.change ? '<span class="badge b-sheet">有變動</span>' : ''}</span>
      <span class="meta">${a.cat}｜${a.cast ? `詠唱 ${a.cast} 秒` : '瞬發'}｜${recastText(a)}</span></summary>
      ${a.up ? `<p class="note up">Lv${a.up.lv} 起變成「${esc(a.up.n)}」，滿級時用不到這招。</p>` : ''}<p class="desc">${esc(a.desc)}</p>${changeHtml(a)}</details>`).join('');
  $('#job-body').innerHTML = `<div class="job-head"><h2>${esc(job.name)}</h2><button class="chip" data-quiz="${abbr}">技能練習</button></div>
    <div id="quiz"></div>
    <h3>連擊</h3><p class="note">照箭頭順序按，連擊才會成立（中斷或按錯會從頭開始）。點技能看說明。</p>${comboHtml}
    <h3>爆發時機</h3><p class="note">7.x 的戰鬥節奏以 2 分鐘為一輪：冷卻 2 分鐘的增傷技能通常和隊伍的團輔一起放，1 分鐘的每分鐘放一次、到 2 分鐘時一起疊上去。下面依冷卻時間自動整理（也包含減傷、補血類，看說明分辨）。</p>${burstHtml}
    ${opener}
    ${changeList}
    <h3>全部技能（依習得等級）</h3><p class="note">灰色的是升級後會被取代的技能。點一下看說明。</p><div class="acts">${rows}</div>`;
}

// A skill's details open in a panel right under the row that was clicked (opener step, combo
// chain, burst group, quiz), like an item's 取得方式, so the page doesn't jump to the full list.
function skillInfoHtml(a) {
  return `<div class="skill-info" data-for="${a.id}"><div class="si-head">${icon(a)}<b>${esc(a.n)}</b><span class="lv">Lv${a.lv}</span>
      <button class="si-close" aria-label="關閉">關閉</button></div>
    <div class="meta">${a.cat}｜${a.cast ? `詠唱 ${a.cast} 秒` : '瞬發'}｜${recastText(a)}</div>
    ${a.up ? `<p class="note up">Lv${a.up.lv} 起變成「${esc(a.up.n)}」，滿級時用不到這招。</p>` : ''}<p class="desc">${esc(a.desc)}</p>${changeHtml(a)}</div>`;
}

function closeSkillInfo() {
  document.querySelectorAll('#job-body .skill-info').forEach((el) => el.remove());
  document.querySelectorAll('#job-body .si-on').forEach((b) => b.classList.remove('si-on'));
}

function showSkill(id, btn) {
  const a = (jobs.acts || []).find((x) => String(x.id) === String(id));
  const anchor = btn && btn.closest('.op-row, .chain, .burst, .chg-row, .quiz-foot');
  if (!a || !anchor) {   // no row to open under: fall back to the full list entry
    const el = document.querySelector(`#job-body details[data-act="${id}"]`);
    if (!el) return;
    el.open = true;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 1200);
    return;
  }
  const again = btn.classList.contains('si-on');
  closeSkillInfo();
  if (again) return;   // a second click on the same button closes it
  btn.classList.add('si-on');
  anchor.insertAdjacentHTML('afterend', skillInfoHtml(a));
  const panel = anchor.nextElementSibling;
  const r = panel.getBoundingClientRect();
  if (r.bottom > window.innerHeight) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/* Practice: "what comes after X?" and "how long is X's cooldown?" from the job's own data. */
function shuffle(a) { return a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]); }

function quizQuestion(job) {
  const acts = job.actions.filter((a) => !a.up);   // only what a max-level character uses
  const byId = new Map(acts.map((a) => [a.id, a]));
  const combos = acts.filter((a) => a.combo && byId.has(a.combo));
  const cds = acts.filter((a) => !a.gcd && a.recast >= 10);
  const kinds = [combos.length >= 2 && 'combo', new Set(cds.map((a) => a.recast)).size >= 3 && 'cd'].filter(Boolean);
  const kind = kinds[Math.floor(Math.random() * kinds.length)];
  if (kind === 'combo') {
    const b = combos[Math.floor(Math.random() * combos.length)];
    const a = byId.get(b.combo);
    const prevs = comboPrevs(job.actions);
    const ok = new Set(acts.filter((x) => prevs(x).has(a.id)).map((x) => x.id));
    const wrong = shuffle(acts.filter((x) => x.gcd && !ok.has(x.id) && x.id !== a.id && x.n !== b.n)).slice(0, 3);
    return { q: `${esc(a.n)} 之後要接哪一招，連擊才會成立？`, about: a, opts: shuffle([b, ...wrong]).map((x) => ({ html: `<span class="skill">${icon(x)}<span>${esc(x.n)}</span></span>`, ok: ok.has(x.id) })) };
  }
  if (kind === 'cd') {
    const a = cds[Math.floor(Math.random() * cds.length)];
    const wrong = shuffle([...new Set(cds.map((x) => x.recast))].filter((v) => v !== a.recast)).slice(0, 3);
    return { q: `${esc(a.n)} 的冷卻時間是多久？`, about: a, opts: shuffle([a.recast, ...wrong]).map((v) => ({ html: sec(v), ok: v === a.recast })) };
  }
  return null;
}

async function nextQuiz(abbr) {
  const job = await loadJob(abbr);
  if (!jobs.quiz || jobs.quiz.abbr !== abbr) jobs.quiz = { abbr, right: 0, total: 0 };
  const q = quizQuestion(job);
  const el = $('#quiz');
  if (!q) { el.innerHTML = '<div class="card">這個職業的資料不夠出題。</div>'; return; }
  jobs.quiz.q = q;
  el.innerHTML = `<div class="card quiz"><div class="plan-head">${q.q}</div>
    <div class="opts">${q.opts.map((o, i) => `<button class="opt" data-opt="${i}">${o.html}</button>`).join('')}</div>
    <div class="quiz-foot" aria-live="polite"><span class="note">答對 ${jobs.quiz.right} / ${jobs.quiz.total}</span><button class="chip" data-quiz-close>結束練習</button></div></div>`;
}

function answerQuiz(i) {
  const st = jobs.quiz;
  if (!st || !st.q || st.q.done) return;
  st.q.done = true;
  const right = st.q.opts[i].ok;
  st.total += 1; st.right += right ? 1 : 0;
  document.querySelectorAll('#quiz .opt').forEach((b, k) => b.classList.add(st.q.opts[k].ok ? 'right' : k === i ? 'wrong' : 'dim'));
  const foot = document.querySelector('#quiz .quiz-foot');
  foot.innerHTML = `<span>${right ? '答對了！' : '答錯了。'}<span class="note">答對 ${st.right} / ${st.total}</span></span>
    <span><button class="chip" data-quiz-why="${st.q.about.id}">看說明</button> <button class="chip" data-quiz="${st.abbr}">下一題</button> <button class="chip" data-quiz-close>結束</button></span>`;
}

/* ---------- wiring ---------- */

// 時尚品鑑 holds three pages of its own; the other top tabs are one page each.
const FASHION = ['week', 'search', 'rules'];
let fashionPage = 'week';

const TAB_NAMES = ['week', 'search', 'rules', 'tax', 'craft', 'jobs', 'faux', 'cactpot', 'tails', 'news'];

function setTab(name, push) {
  if (name === 'fashion') name = fashionPage;   // back to the page last open there
  const inFashion = FASHION.includes(name);
  if (inFashion) fashionPage = name;
  document.querySelectorAll('.tabs button').forEach((b) => {
    const on = b.dataset.tab === (inFashion ? 'fashion' : name);
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;   // one tab stop per bar; arrow keys move inside it
    // Narrow screens: scroll the tab bar sideways (never the page) so the open tab shows.
    const bar = b.parentElement.getBoundingClientRect(), r = b.getBoundingClientRect();
    if (on && (r.left < bar.left || r.right > bar.right)) b.parentElement.scrollLeft += r.left - bar.left - (bar.width - r.width) / 2;
  });
  document.querySelectorAll('.subtabs button').forEach((b) => {
    b.setAttribute('aria-selected', String(b.dataset.tab === name));
    b.tabIndex = b.dataset.tab === name ? 0 : -1;
  });
  $('#fashion-bar').hidden = !inFashion;
  document.querySelectorAll('.panel').forEach((p) => { p.hidden = p.id !== `tab-${name}`; });
  // Only on a click: a shared link or reload shouldn't pop up the phone keyboard.
  if (push && name === 'search') $('#q').focus();
  if (name === 'tax' && (!$('#tax-world').children.length || Date.now() - tax.at > TAX_TTL)) {
    tax.rates = {}; tax.at = Date.now(); renderTax();
  }
  if (name === 'news') renderNews();
  if (name === 'jobs' && !$('#job-pick').children.length) renderJobs();
  if (push && name === 'craft' && !craft.id) $('#craft-q').focus();
  if (name === 'tails') window.Tails?.show();   // tails.js is deferred; it opens itself if this tab is already showing
  // A link inside the page (e.g. 顏色與染劑對照) opens the new tab at its top, not mid-page.
  const top = document.querySelector('.tabs').getBoundingClientRect().top;
  if (push && top < 0) window.scrollBy(0, top);
  // Keep the open tab in the hash so a reload (or back/forward) stays on it.
  // #craft-<id> links to one calculation and #<period> to one fashion week;
  // other tabs use their name (#faux, #tax, ...). pushState/replaceState
  // change the hash without scrolling or firing hashchange.
  const period = $('#week-select').value;
  const hash = name === 'craft' && craft.id ? craftHash()
    : name === 'week' && period ? `#${period}` : `#${name}`;
  if (hash !== location.hash) {
    try { history[push ? 'pushState' : 'replaceState'](null, '', hash); } catch (_) { /* ignore */ }
  }
}

document.addEventListener('click', async (e) => {
  const t = e.target.closest('button, a');
  // A click anywhere outside the open 取得方式 sheet closes it (a click on another item swaps it instead).
  if (!e.target.closest('#detail') && !(t && t.dataset.item)) closeDetail();
  if (!t) return;
  if (t.dataset.tab) setTab(t.dataset.tab, true);
  else if (t.dataset.craft) pickCraft(t.dataset.craft);
  else if (t.dataset.craftFlip) {
    if (t.dataset.to) craft.force[t.dataset.craftFlip] = t.dataset.to; else delete craft.force[t.dataset.craftFlip];   // '' = back to the default
    renderCraft();
  }
  else if (t.dataset.craftCopy) copyText(t, t.dataset.craftCopy === 'link' ? craftUrl() : craftText());
  else if ('craftClear' in t.dataset) { save('craft-done', doneKey(), []); document.querySelectorAll('#craft-body [data-done]').forEach((b) => { b.checked = false; }); craftProgress(); }
  else if (t.dataset.world) toggleTaxWorld(Number(t.dataset.world));
  else if (t.dataset.job) {
    jobs.cur = jobs.cur === t.dataset.job ? null : t.dataset.job;
    store.set('job', jobs.cur || '');
    jobs.quiz = null;
    renderJobs();
  } else if (t.dataset.skill) showSkill(t.dataset.skill, t);
  else if (t.classList.contains('si-close')) closeSkillInfo();
  else if (t.dataset.quiz) nextQuiz(t.dataset.quiz);
  else if (t.dataset.opt) answerQuiz(Number(t.dataset.opt));
  else if (t.dataset.quizWhy) showSkill(t.dataset.quizWhy, t);
  else if ('quizClose' in t.dataset) { jobs.quiz = null; $('#quiz').innerHTML = ''; }
  else if (t.dataset.tabLink) { e.preventDefault(); setTab(t.dataset.tabLink, true); }
  else if (t.dataset.mode) {
    state.mode = t.dataset.mode;
    document.querySelectorAll('.seg [data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b === t)));
    renderWeek();
  } else if (t.dataset.more) {
    const week = findWeek($('#week-select').value);
    const s = week.slots.find((x) => x.slot === t.dataset.more);
    t.closest('.slot').outerHTML = renderSlot(s, 0, week);
    fillPrices();
  } else if (t.dataset.item) {
    if (!state.items[t.dataset.item] && !state.allItems) await ensureAllItems().catch(() => {});
    showItem(t.dataset.item, t);
  } else if (t.classList.contains('close')) closeDetail();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeDetail();
  // Tab bars: arrow keys, Home and End switch tabs (the usual tabs keyboard pattern).
  if (e.target.getAttribute('role') !== 'tab') return;
  const tabs = [...e.target.parentElement.children], n = tabs.length, i = tabs.indexOf(e.target);
  const to = { ArrowLeft: (i + n - 1) % n, ArrowRight: (i + 1) % n, Home: 0, End: n - 1 }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  setTab(tabs[to].dataset.tab);
  tabs[to].focus();
});
// Back/forward or a pasted link: restore the tab named in the hash.
window.addEventListener('hashchange', () => {
  const want = location.hash.slice(1);
  // Fashion data still loading (or failed): other tabs open now; init() reads a fashion link once the data arrives.
  const craftLink = want.match(CRAFT_LINK);
  if (!state.weeks && !(TAB_NAMES.includes(want) && !FASHION.includes(want)) && !craftLink) return;
  if (craftLink) openCraftLink(craftLink);
  else if (TAB_NAMES.includes(want)) setTab(want);
  else if (state.weeks && hasPeriod(want)) {
    $('#week-select').value = want; setTab('week'); renderWeek();
  } else setTab('week');   // unknown hash falls back to the default tab
});
$('#week-select').addEventListener('change', () => {
  try { history.replaceState(null, '', `#${$('#week-select').value}`); } catch (_) { /* ignore */ }
  renderWeek();
});
$('#q').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 200); });
$('#slot-filter').addEventListener('change', runSearch);
$('#craft-q').addEventListener('input', () => { clearTimeout(craftTimer); craftTimer = setTimeout(runCraftSearch, 200); });
$('#craft-qty').addEventListener('change', () => {
  $('#craft-qty').value = craft.qty = clampQty($('#craft-qty').value);
  renderCraft();
});
$('#craft-gather').addEventListener('change', (e) => { craft.gather = e.target.checked; renderCraft(); });
$('#craft-body').addEventListener('change', (e) => {
  const { done: id, have: hid } = e.target.dataset;
  if (id) {
    const ids = doneIds().filter((x) => x !== id);
    save('craft-done', doneKey(), e.target.checked ? [...ids, id] : ids);
    craftProgress();
  } else if (hid) {
    const { [hid]: _, ...have } = haveOf();
    const n = Math.min(9999, Math.max(0, Math.floor(Number(e.target.value)) || 0));
    save('craft-have', craft.id, n ? { ...have, [hid]: n } : have);
    // The list is redrawn: once focus has settled (Enter, Tab, Shift+Tab or a tap), put it back on the same control.
    setTimeout(async () => {
      const sel = focusSel();
      await renderCraft();
      if (sel) $(`#craft-body ${sel}`)?.focus();
    });
  }
});
$('#has-src').addEventListener('change', runSearch);
// The switch sits on the two pages it affects (時尚品鑑 and 市場稅率); both copies stay in step.
const serverSelects = [...document.querySelectorAll('.server-select')];
serverSelects.forEach((el) => { el.value = state.server; });
serverSelects.forEach((sel) => sel.addEventListener('change', () => {
  state.server = sel.value;
  serverSelects.forEach((el) => { el.value = state.server; });
  store.set('server', state.server);
  renderWeek();
  renderRules();
  renderNotice();
  if ($('#q').value) runSearch();
  if ($('#tax-world').children.length) renderTax();
}));

(async function init() {
  const want = location.hash.slice(1);
  const craftLink = want.match(CRAFT_LINK);   // a shared link to one item's calculation
  // The other tabs don't need the fashion data, so their links (#faux etc. from Discord) open even if it fails to load.
  if (TAB_NAMES.includes(want) && !FASHION.includes(want)) setTab(want);
  if (craftLink) openCraftLink(craftLink);
  loadNews().then(renderNotice);
  try {
    [state.weeks, state.items, state.dyes] = await Promise.all([
      getJSON('data/weeks-recent.json'), getJSON('data/week-items-recent.json'), getJSON('data/dyes.json').catch(() => []),
    ]);
  } catch (err) {
    $('#week-body').innerHTML = `<p class="empty">資料載入失敗：${esc(err.message)}</p>`;
    return;
  }
  const sel = $('#week-select');
  sel.innerHTML = state.weeks.list.map(([p, theme]) => `<option value="${p}">第 ${p} 期｜${esc(theme)}</option>`).join('');
  const isPeriod = want && hasPeriod(want);
  if (isPeriod) sel.value = want;
  if (FASHION.includes(want)) setTab(want);
  else if (want && !TAB_NAMES.includes(want) && !craftLink && !isPeriod) setTab('week');   // unknown hash: default tab
  $('#build-info').textContent = `資料更新：${new Date(state.weeks.generated).toLocaleString('zh-TW')}`;
  renderWeek();
  renderRules();
}());
