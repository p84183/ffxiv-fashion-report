/* 仙人微彩（Mini Cactpot）期望值計算。
 * 刮刮樂 3×3 格放 1～9，一開始翻開 1 格、再刮 3 格，最後選一條線，
 * 依三個數字的總和領金碟幣。這裡用窮舉算：還能刮時，算每一格刮開後
 * 照最佳打法的期望獎金（建議刮最高的）；刮完 4 格時，算每條線的期望獎金。
 */
(function () {
  'use strict';
  // 總和 → 金碟幣（6～24）
  var PAY = { 6: 10000, 7: 36, 8: 720, 9: 360, 10: 80, 11: 252, 12: 108, 13: 72, 14: 54, 15: 180,
    16: 72, 17: 180, 18: 119, 19: 36, 20: 306, 21: 1080, 22: 144, 23: 1800, 24: 3600 };
  // 順序同遊戲畫面的箭頭：上方 ↘ ↓ ↓ ↓ ↙，左側 → → →
  var LINES = [
    { cells: [0, 4, 8], arrow: '↘', name: '左上到右下的斜線' },
    { cells: [0, 3, 6], arrow: '↓', name: '左直行' },
    { cells: [1, 4, 7], arrow: '↓', name: '中直行' },
    { cells: [2, 5, 8], arrow: '↓', name: '右直行' },
    { cells: [2, 4, 6], arrow: '↙', name: '右上到左下的斜線' },
    { cells: [0, 1, 2], arrow: '→', name: '上橫排' },
    { cells: [3, 4, 5], arrow: '→', name: '中橫排' },
    { cells: [6, 7, 8], arrow: '→', name: '下橫排' }
  ];
  var REVEALS = 4, STORE_KEY = 'cactpot';
  var cells = [0, 0, 0, 0, 0, 0, 0, 0, 0];   // 0 = 還沒刮開
  var sel = null, root = null, memo = null;
  try {
    var saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (Array.isArray(saved) && saved.length === 9) cells = saved;
  } catch (e) { /* ignore */ }

  function unused(b) { var r = []; for (var n = 1; n <= 9; n++) if (b.indexOf(n) < 0) r.push(n); return r; }
  function count(b) { return b.filter(Boolean).length; }

  // 一條線的期望獎金：沒刮開的格子是剩下數字裡任選，所有組合機率相同。
  function lineEV(b, line) {
    var s = 0, h = 0;
    line.forEach(function (i) { if (b[i]) s += b[i]; else h++; });
    var rest = unused(b), total = 0, n = 0;
    (function pick(start, left, sum) {
      if (!left) { total += PAY[sum]; n++; return; }
      for (var k = start; k < rest.length; k++) pick(k + 1, left - 1, sum + rest[k]);
    }(0, h, s));
    return total / n;
  }

  // 照最佳打法的期望獎金：刮滿 4 格選最好的線，否則選刮開後期望最高的格子。
  function value(b) {
    var key = b.join('');
    if (memo.has(key)) return memo.get(key);
    var v = count(b) >= REVEALS ? Math.max.apply(null, LINES.map(function (l) { return lineEV(b, l.cells); }))
      : Math.max.apply(null, cellEVs(b).filter(isFinite));
    memo.set(key, v);
    return v;
  }
  // 每一格刮開後的期望獎金（已刮開的格子是 -Infinity）
  function cellEVs(b) {
    var rest = unused(b);
    return b.map(function (x, i) {
      if (x) return -Infinity;
      return rest.reduce(function (t, n) { var nb = b.slice(); nb[i] = n; return t + value(nb); }, 0) / rest.length;
    });
  }

  function fmt(v) { return Math.round(v).toLocaleString('zh-TW'); }

  function render() {
    memo = new Map();
    var k = count(cells), lineVals = null, cellVals = null, best = 0, status;
    if (k >= REVEALS) {
      lineVals = LINES.map(function (l) { return lineEV(cells, l.cells); });
      best = Math.max.apply(null, lineVals);
      var bestNames = LINES.filter(function (l, i) { return lineVals[i] === best; }).map(function (l) { return l.name; });
      status = '選<b>' + bestNames.join('</b>或<b>') + '</b>，期望獎金約 <b>' + fmt(best) + '</b> 金碟幣。箭頭旁是每條線的期望獎金。';
    } else if (k) {
      cellVals = cellEVs(cells);
      best = Math.max.apply(null, cellVals);
      status = '還可以刮 ' + (REVEALS - k) + ' 格，建議刮標「建議」的格子（格子裡的數字是刮那格的期望獎金）。照最佳打法，這張的期望獎金約 <b>' + fmt(best) + '</b> 金碟幣。';
    } else {
      status = '點一格，輸入一開始就翻開的那個數字。';
    }
    var near = function (v) { return v >= best - 1e-6; };
    var bestCells = {};
    if (lineVals) LINES.forEach(function (l, i) { if (near(lineVals[i])) l.cells.forEach(function (c) { bestCells[c] = 1; }); });

    function arrow(i) {
      var cls = 'cp-line' + (lineVals && near(lineVals[i]) ? ' is-best' : '');
      return '<div class="' + cls + '"><span class="cp-arrow">' + LINES[i].arrow + '</span>' +
        (lineVals ? '<span class="cp-ev">' + fmt(lineVals[i]) + '</span>' : '') + '</div>';
    }
    function cell(i) {
      var rec = cellVals && near(cellVals[i]);
      var cls = 'cp-cell' + (cells[i] ? ' is-open' : '') + (rec ? ' is-rec' : '') + (bestCells[i] ? ' is-best' : '') + (sel === i ? ' is-sel' : '');
      var inner = cells[i] ? String(cells[i])
        : cellVals ? (rec ? '<span class="cp-tag">建議</span>' : '') + '<small>' + fmt(cellVals[i]) + '</small>' : '';
      return '<button type="button" class="' + cls + '" data-cp-cell="' + i + '" aria-label="第 ' + (Math.floor(i / 3) + 1) + ' 排第 ' + (i % 3 + 1) + ' 格' + (cells[i] ? '：' + cells[i] : cellVals ? (rec ? '，建議' : '') + '，期望 ' + fmt(cellVals[i]) : '') + '">' + inner + '</button>';
    }
    var board = arrow(0) + arrow(1) + arrow(2) + arrow(3) + arrow(4);
    for (var r = 0; r < 3; r++) board += arrow(5 + r) + cell(r * 3) + cell(r * 3 + 1) + cell(r * 3 + 2) + '<div></div>';

    var pad = '';
    if (sel !== null) {
      var full = !cells[sel] && k >= REVEALS;
      pad = '<div class="cp-pad">' + (full ? '<p class="note">遊戲裡最多翻開 4 格；要改的話先清除別格。</p>' : '') +
        [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) {
          var off = full || (cells.indexOf(n) >= 0 && cells[sel] !== n);
          return '<button type="button" class="chip" data-cp-num="' + n + '"' + (off ? ' disabled' : '') + '>' + n + '</button>';
        }).join('') + '<button type="button" class="chip" data-cp-num="0">清除</button></div>';
    }
    var table = Object.keys(PAY).map(function (s) { return '<tr><td>' + s + '</td><td>' + PAY[s].toLocaleString('zh-TW') + '</td></tr>'; }).join('');
    root.innerHTML = '<div class="cp-bar"><p class="cp-status">' + status + '</p>' +
      '<button type="button" class="chip" data-cp-reset' + (k ? '' : ' disabled') + '>重來</button></div>' +
      '<div class="cp-board">' + board + '</div>' + pad +
      '<details class="cp-pay"><summary>獎金表（三個數字的總和 → 金碟幣）</summary><table class="tax-table"><tbody>' + table + '</tbody></table></details>' +
      '<p class="note">點格子輸入刮刮樂上看到的數字（也可以直接按鍵盤 1～9，Delete 清除）。期望獎金是把還沒刮開的格子所有可能都算一遍的平均，不保證這張一定拿到。</p>';
  }

  function setNum(n) {
    if (sel === null) return;
    if (n && cells.indexOf(n) >= 0 && cells[sel] !== n) return;
    if (n && !cells[sel] && count(cells) >= REVEALS) return;
    cells[sel] = n;
    save();
  }
  function save() {
    sel = null;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(cells)); } catch (e) { /* ignore */ }
    render();
  }

  function init() {
    root = document.getElementById('cactpot-root');
    if (!root) return;
    root.addEventListener('click', function (e) {
      var t = e.target.closest('button');
      if (!t || t.disabled) return;
      if (t.dataset.cpCell !== undefined) { var i = Number(t.dataset.cpCell); sel = sel === i ? null : i; render(); }
      else if (t.dataset.cpNum !== undefined) setNum(Number(t.dataset.cpNum));
      else if ('cpReset' in t.dataset) { cells = [0, 0, 0, 0, 0, 0, 0, 0, 0]; save(); }
    });
    document.addEventListener('keydown', function (e) {
      if (sel === null || root.closest('.panel').hidden) return;
      if (/^[1-9]$/.test(e.key)) setNum(Number(e.key));
      else if (e.key === 'Delete' || e.key === 'Backspace' || e.key === '0') setNum(0);
      else if (e.key === 'Escape') { sel = null; render(); }
    });
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}());
