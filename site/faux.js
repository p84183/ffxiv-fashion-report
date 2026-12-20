/* 奇談遊記（Faux Hollows）求解器 — 乾淨重寫版。
 *
 * 只依遊戲規則自行實作：6x6 盤面、開局 5 格封鎖、共 11 次翻格；
 * 雙劍佔 2x3 或 3x2（必定出現，15 幻葉，第一次完成另得重述資格）、
 * 寶箱或禮物盒佔 2x2（必定出現其一，35／25 幻葉）、
 * 狐狸指揮官佔 1 格（100 幻葉，罕見出現，位置未知）。
 * 圖案不能壓到封鎖格、彼此不能重疊。
 *
 * 沒有社群實測的位置限制資料，所以把所有幾何上合法的位置都當成等機率，
 * 列舉所有（雙劍位置, 盒子位置）組合，再用期望值搜尋（expectimax，
 * 深度依候選數調整、深層只看前 10 名格子）挑下一步翻哪格。
 * 想要社群實測資料的進階版，請用 https://faux.joshuaen.com/ 。
 */
(function () {
  'use strict';
  var N = 6, CELLS = 36, FLIPS = 11;
  var bitLo = function (i) { return i < 32 ? (1 << i) : 0; };
  var bitHi = function (i) { return i < 32 ? 0 : (1 << (i - 32)); };
  function pop32(x) {
    x = x - ((x >> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >> 2) & 0x33333333);
    return (((x + (x >> 4)) & 0x0f0f0f0f) * 0x01010101) >> 24;
  }
  function placements(w, h) {
    var out = [];
    for (var r = 0; r + h <= N; r++) for (var c = 0; c + w <= N; c++) {
      var lo = 0, hi = 0, cells = [];
      for (var dr = 0; dr < h; dr++) for (var dc = 0; dc < w; dc++) {
        var i = (r + dr) * N + c + dc;
        lo |= bitLo(i); hi |= bitHi(i); cells.push(i);
      }
      out.push({ lo: lo, hi: hi, cells: cells });
    }
    return out;
  }
  var SWORDS = placements(3, 2).concat(placements(2, 3)); // 40 種
  var BOXES = placements(2, 2); // 25 種
  var ALL_PAIRS = [];
  for (var si = 0; si < SWORDS.length; si++) for (var bi = 0; bi < BOXES.length; bi++) {
    if (!(SWORDS[si].lo & BOXES[bi].lo) && !(SWORDS[si].hi & BOXES[bi].hi)) ALL_PAIRS.push(si * 32 + bi);
  }
  function maskOf(arr) {
    var lo = 0, hi = 0;
    arr.forEach(function (i) { lo |= bitLo(i); hi |= bitHi(i); });
    return [lo, hi];
  }

  // state: {phase, mode, blocked:[], hits:{empty,swords,box,fox:[]}}
  function candidates(state) {
    var b = maskOf(state.blocked), s = maskOf(state.hits.swords),
        x = maskOf(state.hits.box), m = maskOf(state.hits.empty.concat(state.hits.fox));
    var out = [];
    for (var k = 0; k < ALL_PAIRS.length; k++) {
      var id = ALL_PAIRS[k], sw = SWORDS[(id / 32) | 0], bx = BOXES[id % 32];
      if ((sw.lo & b[0]) || (sw.hi & b[1]) || (bx.lo & b[0]) || (bx.hi & b[1])) continue;
      if ((sw.lo & m[0]) || (sw.hi & m[1]) || (bx.lo & m[0]) || (bx.hi & m[1])) continue;
      if ((sw.lo & s[0]) !== s[0] || (sw.hi & s[1]) !== s[1]) continue;
      if ((bx.lo & x[0]) !== x[0] || (bx.hi & x[1]) !== x[1]) continue;
      if ((sw.lo & x[0]) || (sw.hi & x[1]) || (bx.lo & s[0]) || (bx.hi & s[1])) continue;
      out.push(id);
    }
    return out;
  }

  // 模式權重：第一次把重述資格的價值算進雙劍；第二次盒子優先、留步數找狐狸。
  var WEIGHTS = {
    first: { swords: 50, box: 30, fox: 3 },
    second: { swords: 15, box: 30, fox: 9 },
  };

  function recommend(state) {
    var cands = candidates(state);
    var revealed = state.hits.empty.concat(state.hits.swords, state.hits.box, state.hits.fox);
    var flipsLeft = FLIPS - revealed.length;
    var w = WEIGHTS[state.mode];
    var pS = new Float64Array(CELLS), pB = new Float64Array(CELLS);
    cands.forEach(function (id) {
      SWORDS[(id / 32) | 0].cells.forEach(function (i) { pS[i]++; });
      BOXES[id % 32].cells.forEach(function (i) { pB[i]++; });
    });
    if (cands.length) for (var i = 0; i < CELLS; i++) { pS[i] /= cands.length; pB[i] /= cands.length; }
    var res = { cands: cands, flipsLeft: flipsLeft, cell: -1, pS: pS, pB: pB, foxHunt: false };
    if (!cands.length || flipsLeft <= 0) return res;

    var r0 = maskOf(revealed);
    function leaf(cs, rlo, rhi, fl) {
      var v = 0;
      for (var k = 0; k < cs.length; k++) {
        var sw = SWORDS[(cs[k] / 32) | 0], bx = BOXES[cs[k] % 32];
        var needS = 6 - pop32(sw.lo & rlo) - pop32(sw.hi & rhi);
        var needB = 4 - pop32(bx.lo & rlo) - pop32(bx.hi & rhi);
        var soft = function (need) {
          return need === 0 ? 1 : Math.max(0, Math.min(1, (fl - need + 1.5) / 3));
        };
        var cv = w.swords * soft(needS) + w.box * soft(needB);
        cv += (needS + needB <= fl) ? 6 : -Math.min(10, (needS + needB - fl) * 1.5);
        v += cv;
      }
      return v / cs.length + w.fox * Math.min(1, fl / 8); // 剩步數可找狐狸
    }
    var memo = {};
    function search(cs, rlo, rhi, fl, depth, keyBase) {
      if (fl <= 0 || depth <= 0) return leaf(cs, rlo, rhi, fl);
      var key = keyBase + '|' + fl + '|' + depth;
      if (memo[key] !== undefined) return memo[key];
      var ulo = 0, uhi = 0;
      cs.forEach(function (id) {
        var sw = SWORDS[(id / 32) | 0], bx = BOXES[id % 32];
        ulo |= sw.lo | bx.lo; uhi |= sw.hi | bx.hi;
      });
      ulo &= ~rlo; uhi &= ~rhi;
      var opts = [];
      for (var i = 0; i < CELLS; i++) {
        if (i < 32 ? (ulo & bitLo(i)) : (uhi & bitHi(i))) opts.push(i);
      }
      if (opts.length > 10) { // 剪枝：深層只看加權命中率前 10 名
        var score = new Float64Array(CELLS);
        cs.forEach(function (id) {
          SWORDS[(id / 32) | 0].cells.forEach(function (i) { score[i] += w.swords; });
          BOXES[id % 32].cells.forEach(function (i) { score[i] += w.box; });
        });
        opts.sort(function (a, b2) { return score[b2] - score[a]; });
        opts.length = 10;
      }
      var best = -Infinity;
      opts.forEach(function (i) {
        var v = cellValue(cs, rlo, rhi, fl, depth, i, keyBase);
        if (v > best) best = v;
      });
      if (best === -Infinity) best = leaf(cs, rlo, rhi, fl);
      memo[key] = best;
      return best;
    }
    function cellValue(cs, rlo, rhi, fl, depth, i, keyBase) {
      var gs = [], gb = [], ge = [];
      cs.forEach(function (id) {
        var sw = SWORDS[(id / 32) | 0], bx = BOXES[id % 32];
        if (i < 32 ? (sw.lo & bitLo(i)) : (sw.hi & bitHi(i))) gs.push(id);
        else if (i < 32 ? (bx.lo & bitLo(i)) : (bx.hi & bitHi(i))) gb.push(id);
        else ge.push(id);
      });
      var nrlo = rlo | bitLo(i), nrhi = rhi | bitHi(i), v = 0;
      if (gs.length) v += gs.length / cs.length * search(gs, nrlo, nrhi, fl - 1, depth - 1, keyBase + 's' + i);
      if (gb.length) v += gb.length / cs.length * search(gb, nrlo, nrhi, fl - 1, depth - 1, keyBase + 'b' + i);
      if (ge.length) v += ge.length / cs.length * search(ge, nrlo, nrhi, fl - 1, depth - 1, keyBase + 'e' + i);
      return v;
    }

    var depth = cands.length > 90 ? 3 : 4;
    var bestVal = -Infinity;
    for (var i2 = 0; i2 < CELLS; i2++) {
      if (state.blocked.indexOf(i2) >= 0 || revealed.indexOf(i2) >= 0) continue;
      if (pS[i2] === 0 && pB[i2] === 0) continue;
      var v = cellValue(cands, r0[0], r0[1], flipsLeft, depth, i2, '');
      if (v > bestVal + 1e-9) { bestVal = v; res.cell = i2; }
    }
    if (res.cell < 0) { // 圖案都開完（或不可能再開）：剩步數找狐狸
      res.foxHunt = true;
      for (var i3 = 0; i3 < CELLS; i3++) {
        if (state.blocked.indexOf(i3) < 0 && revealed.indexOf(i3) < 0) { res.cell = i3; break; }
      }
    }
    return res;
  }

  /* ---------- UI ---------- */
  var STORE_KEY = 'faux-state-v1';
  function freshState() {
    return { phase: 'blocked', mode: 'first', blocked: [], hits: { empty: [], swords: [], box: [], fox: [] } };
  }
  var state = freshState();
  var history = [];
  var selected = -1; // 準備記錄結果的格子
  try {
    var saved = typeof localStorage !== 'undefined' ? JSON.parse(localStorage.getItem(STORE_KEY) || 'null') : null;
    if (saved && saved.hits && saved.blocked) state = saved;
  } catch (e) { /* ignore */ }

  function save() {
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }
  function snapshot() { history.push(JSON.stringify(state)); if (history.length > 40) history.shift(); }

  var root = null;
  var LABEL = { empty: '空', swords: '雙劍', box: '盒子', fox: '狐狸' };
  var ICON = { empty: '·', swords: '⚔', box: '🎁', fox: '🦊' };

  function cellKind(i) {
    if (state.blocked.indexOf(i) >= 0) return 'blocked';
    for (var k in state.hits) if (state.hits[k].indexOf(i) >= 0) return k;
    return null;
  }

  function render() {
    if (!root) return;
    var revealedCount = state.hits.empty.length + state.hits.swords.length +
      state.hits.box.length + state.hits.fox.length;
    var flipsLeft = FLIPS - revealedCount;
    var rec = state.phase === 'play' ? recommend(state) : null;
    var sDone = state.hits.swords.length >= 6, bDone = state.hits.box.length >= 4;

    // 圖案位置是否已確定（所有候選都同一位置）
    var locatedS = null, locatedB = null;
    if (rec && rec.cands.length) {
      var s0 = (rec.cands[0] / 32) | 0, b0 = rec.cands[0] % 32;
      if (rec.cands.every(function (id) { return ((id / 32) | 0) === s0; })) locatedS = SWORDS[s0].cells;
      if (rec.cands.every(function (id) { return (id % 32) === b0; })) locatedB = BOXES[b0].cells;
    }

    var status;
    if (state.phase === 'blocked') {
      status = '先點遊戲裡一開始就封鎖的 5 格（已選 ' + state.blocked.length + '／5），選滿就開始。';
    } else if (rec && !rec.cands.length) {
      status = '⚠️ 這個盤面不可能成立，應該是記錄錯了。按「復原」退回上一步檢查。';
    } else if (flipsLeft <= 0) {
      status = '11 次翻完了。' + (sDone ? '雙劍完成！' : '') + (bDone ? '盒子完成！' : '');
    } else if (sDone && bDone) {
      status = '雙劍和盒子都完成了！剩 ' + flipsLeft + ' 次，隨便翻找狐狸（100 幻葉）吧，建議格已標出。';
    } else if (rec && rec.foxHunt) {
      status = '剩下的圖案開不完了，剩 ' + flipsLeft + ' 次拿去找狐狸，建議格已標出。';
    } else {
      status = '翻標 ★ 的格子，翻完點那格記錄結果。剩 ' + flipsLeft + ' 次，候選組合 ' +
        (rec ? rec.cands.length : 0) + ' 種。';
    }

    var html = '';
    html += '<div class="faux-bar">' +
      '<div class="seg" role="radiogroup" aria-label="模式">' +
      '<button data-faux-mode="first" aria-pressed="' + (state.mode === 'first') + '">第一次（優先雙劍）</button>' +
      '<button data-faux-mode="second" aria-pressed="' + (state.mode === 'second') + '">第二次（盒子＋狐狸）</button>' +
      '</div>' +
      '<div class="faux-actions">' +
      '<button class="chip" data-faux-undo' + (history.length ? '' : ' disabled') + '>復原</button>' +
      '<button class="chip" data-faux-reset>重置</button>' +
      '</div></div>';
    html += '<p class="faux-status">' + status + '</p>';
    html += '<div class="faux-board" role="grid" aria-label="奇談遊記盤面">';
    for (var i = 0; i < CELLS; i++) {
      var kind = cellKind(i);
      var cls = 'faux-cell';
      var label = '';
      var style = '';
      if (kind === 'blocked') { cls += ' is-blocked'; label = '✕'; }
      else if (kind) { cls += ' is-' + kind; label = ICON[kind]; }
      else if (rec) {
        var p = Math.max(rec.pS[i], rec.pB[i]);
        if (p > 0) {
          style = ' style="background:color-mix(in srgb, var(--accent) ' + Math.round(p * 55) + '%, var(--card))"';
          label = '<span class="faux-pct">' + Math.round(p * 100) + '%</span>';
        }
        if (locatedS && locatedS.indexOf(i) >= 0) cls += ' located-s';
        if (locatedB && locatedB.indexOf(i) >= 0) cls += ' located-b';
      }
      if (rec && rec.cell === i && flipsLeft > 0) { cls += ' is-rec'; label += '<span class="faux-star">★</span>'; }
      if (selected === i) cls += ' is-selected';
      html += '<button class="' + cls + '" data-faux-cell="' + i + '"' + style +
        ' aria-label="第 ' + ((i / N | 0) + 1) + ' 列第 ' + (i % N + 1) + ' 行' +
        (kind ? ' ' + (kind === 'blocked' ? '封鎖' : LABEL[kind]) : '') + '">' + label + '</button>';
    }
    html += '</div>';

    if (state.phase === 'play' && selected >= 0 && !cellKind(selected)) {
      html += '<div class="faux-picker"><span>這格翻到什麼？</span>' +
        ['empty', 'swords', 'box', 'fox'].map(function (k) {
          return '<button class="chip" data-faux-result="' + k + '">' + ICON[k] + ' ' + LABEL[k] + '</button>';
        }).join('') +
        '<button class="chip" data-faux-cancel>取消</button></div>';
    }

    html += '<p class="note">格子上的 % 是該格屬於雙劍或盒子的機率（取較高者），★ 是建議下一步翻的格子；' +
      '框線表示圖案位置已確定。雙劍 15 幻葉（第一次完成另得重述資格）、寶箱 35／禮物盒 25 幻葉、狐狸 100 幻葉。</p>' +
      '<p class="note">這是只依遊戲規則自行重寫的版本：把所有合法位置都當等機率，沒有社群實測的位置限制資料，' +
      '所以機率和建議會比進階版粗糙。想要社群資料版請用原站 ' +
      '<a href="https://faux.joshuaen.com/" target="_blank" rel="noopener">Faux Hollows Solver（faux.joshuaen.com）</a>。</p>';

    root.innerHTML = html;
    save();
  }

  function onClick(e) {
    var t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.fauxMode) {
      if (state.mode !== t.dataset.fauxMode) { snapshot(); state.mode = t.dataset.fauxMode; selected = -1; render(); }
    } else if ('fauxUndo' in t.dataset) {
      if (history.length) { state = JSON.parse(history.pop()); selected = -1; render(); }
    } else if ('fauxReset' in t.dataset) {
      snapshot(); var mode = state.mode; state = freshState(); state.mode = mode; selected = -1; render();
    } else if (t.dataset.fauxCell !== undefined) {
      var i = Number(t.dataset.fauxCell);
      if (state.phase === 'blocked') {
        snapshot();
        var at = state.blocked.indexOf(i);
        if (at >= 0) state.blocked.splice(at, 1);
        else if (state.blocked.length < 5) state.blocked.push(i);
        if (state.blocked.length === 5) state.phase = 'play';
        render();
      } else if (!cellKind(i)) {
        selected = (selected === i) ? -1 : i;
        render();
      }
    } else if (t.dataset.fauxResult) {
      if (selected >= 0) {
        snapshot();
        state.hits[t.dataset.fauxResult].push(selected);
        selected = -1;
        render();
      }
    } else if ('fauxCancel' in t.dataset) {
      selected = -1; render();
    }
  }

  function init() {
    root = document.getElementById('faux-root');
    if (!root) return;
    root.addEventListener('click', onClick);
    render();
  }
  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else if (typeof document !== 'undefined') init();

  // 供測試用（瀏覽器裡不影響運作）
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { candidates: candidates, recommend: recommend, SWORDS: SWORDS, BOXES: BOXES };
  }
})();
