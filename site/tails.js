/* 天書奇談顧問：要不要用奇想點「重新貼」。
 *
 * 規則（國服客戶端 Addon 文字）：4×4 共 16 格，完成任務後印花隨機貼在空格，
 * 最多 9 張；橫、直、斜共 10 條故事線。「重新貼」花 2 奇想點，把已貼的印花
 * 全部隨機重貼，只在已貼 3～7 張時能用；奇想點最多 9 點，可留到下一本。
 *
 * 對每個目標（至少 1／2／3 條故事線）做動態規劃：狀態是已貼的格子（16 位元遮罩）
 * 和剩餘奇想點，值是照最佳策略達成目標的機率。每一步可以「繼續貼」（下一張
 * 平均落在任一空格）或「重新貼」（變成同張數的平均隨機盤面、點數 −2）。
 * 隨機盤面再隨機補一張仍是隨機盤面，所以提早重貼不會勝過等到 7 張再決定，
 * 計算結果也只會在 7 張時建議重貼。
 */
(function () {
  'use strict';
  var N = 16, SEALS = 9, MAX_PTS = 9, COST = 2, SHUF_MIN = 3, SHUF_MAX = 7, P = MAX_PTS + 1;
  var STORE_KEY = 'tails-state-v1';
  var TARGETS = [{ n: 3, label: '3 條' }, { n: 2, label: '至少 2 條' }, { n: 1, label: '至少 1 條' }];

  var LINES = [];
  for (var r = 0; r < 4; r++) LINES.push(0xF << (r * 4));            // 橫
  for (var c = 0; c < 4; c++) LINES.push(0x1111 << c);               // 直
  LINES.push(1 | 1 << 5 | 1 << 10 | 1 << 15, 1 << 3 | 1 << 6 | 1 << 9 | 1 << 12); // 斜

  function bits(m) { var n = 0; for (; m; m &= m - 1) n++; return n; }
  function lineCount(m) { return LINES.filter(function (l) { return (m & l) === l; }).length; }

  var byCount = [];
  for (var k = 0; k <= SEALS; k++) byCount.push([]);
  for (var m = 0; m < 1 << N; m++) { var b = bits(m); if (b <= SEALS) byCount[b].push(m); }

  // 繼續貼：下一張平均落在任一空格。
  function contValue(V, mask, p) {
    var s = 0, n = 0;
    for (var i = 0; i < N; i++) if (!(mask & 1 << i)) { s += V[(mask | 1 << i) * P + p]; n++; }
    return s / n;
  }

  function solve(target) {
    var V = new Float64Array((1 << N) * P);
    var shuf = [];   // shuf[k][p]：現在重新貼（之後照最佳策略）的機率，不能用時為 -1
    byCount[SEALS].forEach(function (m) {
      var v = lineCount(m) >= target ? 1 : 0;
      for (var p = 0; p < P; p++) V[m * P + p] = v;
    });
    for (var k = SEALS - 1; k >= 0; k--) {
      shuf[k] = [];
      for (var p = 0; p < P; p++) {
        var list = byCount[k], sh = -1;
        if (k >= SHUF_MIN && k <= SHUF_MAX && p >= COST) {
          sh = 0;
          list.forEach(function (m) { sh += V[m * P + p - COST]; });
          sh /= list.length;
        }
        shuf[k][p] = sh;
        list.forEach(function (m) { V[m * P + p] = Math.max(contValue(V, m, p), sh); });
      }
    }
    return { V: V, shuf: shuf };
  }

  // 目前盤面的三個數字：直接貼完不重貼、現在重新貼、照最佳策略。
  function advise(sol, mask, pts) {
    var k = bits(mask);
    if (k >= SEALS) { var v = sol.V[mask * P]; return { keep: v, now: -1, best: v, shuffle: false }; }
    var cont = contValue(sol.V, mask, pts), now = sol.shuf[k][pts];
    return { keep: sol.V[mask * P], now: now, best: Math.max(cont, now), cont: cont, shuffle: now > cont + 1e-9 };
  }

  var api = { LINES: LINES, lineCount: lineCount, solve: solve, advise: advise };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  /* ---------- 介面 ---------- */
  var state = { mask: 0, pts: 0, target: 3 };
  try {
    var saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (saved && bits(saved.mask) <= SEALS && saved.pts >= 0 && saved.pts <= MAX_PTS && saved.target >= 1 && saved.target <= 3) state = saved;
  } catch (e) { /* ignore */ }
  var sols = {}, root = null;
  function sol(t) { return sols[t] || (sols[t] = solve(t)); }
  function pct(x) { return (x * 100).toFixed(x > 0.9995 || x < 0.00005 ? 0 : x < 0.01 ? 2 : 1) + '%'; }

  function render() {
    var k = bits(state.mask), done = LINES.filter(function (l) { return (state.mask & l) === l; });
    var inLine = done.reduce(function (a, l) { return a | l; }, 0);
    var a = advise(sol(state.target), state.mask, state.pts);
    var goal = (state.target === 3 ? ' 3' : '至少 ' + state.target) + ' 條故事線';   // 「達成 3 條故事線」「達成至少 2 條故事線」
    var status;
    if (k >= SEALS) status = '9 張貼完了，' + done.length + ' 條故事線，交回去領獎吧。';
    else if (done.length >= state.target) status = '已經達成' + goal + '，不用重新貼，留著奇想點。';
    else if (a.shuffle && a.now - a.cont < 0.02) status = '<strong>可以重新貼，但幫助不大</strong>：花 2 點，達成' + goal + '的機率只從 ' + pct(a.cont) + ' 提高到 ' + pct(a.now) + '，點數留到下一本可能更值得。';
    else if (a.shuffle) status = '<strong>建議現在重新貼</strong>（花 2 點），達成' + goal + '的機率從 ' + pct(a.cont) + ' 提高到 ' + pct(a.now) + '。';
    else if (k > SHUF_MAX) status = '<strong>只能繼續貼了</strong>，8 張以上不能重新貼。';
    else if (state.pts < COST) status = '<strong>先繼續貼</strong>，奇想點不到 2 點，不能重新貼。';
    else if (k < SHUF_MAX) status = '<strong>先繼續貼</strong>，貼到 7 張再回來決定。提早重新貼不會比較好：到 7 張時看盤面再決定，機率一定不比現在重貼低。';
    else status = '<strong>不要重新貼</strong>，現在的盤面比重貼好，直接貼完。';

    var html = '<div class="faux-bar"><div class="faux-actions"><button class="chip" data-tails-reset>清空盤面</button></div>' +
      '<span class="note">已貼 ' + k + '／' + SEALS + ' 張</span></div>' +
      '<div class="tails-opts"><label>奇想點 <select data-tails-pts>';
    for (var p = 0; p <= MAX_PTS; p++) html += '<option value="' + p + '"' + (p === state.pts ? ' selected' : '') + '>' + p + '</option>';
    html += '</select></label><span>目標</span><div class="seg" role="radiogroup">' + TARGETS.map(function (t) {
      return '<button data-tails-target="' + t.n + '" aria-pressed="' + (t.n === state.target) + '">' + t.label + '</button>';
    }).join('') + '</div></div>';
    html += '<p class="faux-status tails-status">' + status + '</p>';
    html += '<div class="tails-board" role="grid" aria-label="天書奇談盤面">';
    for (var i = 0; i < N; i++) {
      var on = state.mask & 1 << i;
      html += '<button class="faux-cell' + (on ? ' is-sealed' : '') + (inLine & 1 << i ? ' is-line' : '') + '" data-tails-cell="' + i +
        '" aria-pressed="' + !!on + '" aria-label="第 ' + (Math.floor(i / 4) + 1) + ' 列第 ' + (i % 4 + 1) + ' 格"' +
        (!on && k >= SEALS ? ' disabled' : '') + '>' + (on ? '●' : '') + '</button>';
    }
    html += '</div>';
    if (k < SEALS) {
      html += '<table class="tails-table"><tbody>' +
        '<tr><th>不重新貼，一路貼到 9 張</th><td>' + pct(a.keep) + '</td></tr>' +
        '<tr><th>現在重新貼，之後每貼一張都回來看建議</th><td>' + (a.now < 0 ? '現在不能用' : pct(a.now)) + '</td></tr>' +
        '<tr><th>從現在起每一步都照這頁的建議做</th><td>' + pct(a.best) + '</td></tr>' +
        '</tbody></table>';
      html += '<p class="note">不重新貼、一路貼到 9 張的機率：' + TARGETS.map(function (t) { return t.label + ' ' + pct(sol(t.n).V[state.mask * P]); }).join('、') + '。</p>';
    }
    html += '<p class="note">點格子標出遊戲裡已經貼上印花的位置，再選目前的奇想點。印花會隨機貼在空格；「重新貼」花 2 點，' +
      '把已貼的印花全部隨機重貼，只在貼了 3～7 張時能用。機率是精確計算，不是模擬，但沒有算進本週之後才拿到的奇想點，' +
      '也沒有算「再想想」（1 點）。奇想點可以留到下一本，提升幅度很小時不一定值得花。</p>';
    root.innerHTML = html;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }

  function onClick(e) {
    var t = e.target.closest('button');
    if (!t) return;
    if ('tailsReset' in t.dataset) state.mask = 0;
    else if (t.dataset.tailsCell !== undefined) state.mask ^= 1 << Number(t.dataset.tailsCell);
    else if (t.dataset.tailsTarget) state.target = Number(t.dataset.tailsTarget);
    else return;
    render();
  }

  // 第一次打開分頁才計算（三個目標各約 0.1 秒），不拖慢其他分頁。
  window.Tails = {
    show: function () {
      if (root) return;
      root = document.getElementById('tails-root');
      root.addEventListener('click', onClick);
      root.addEventListener('change', function (e) {
        if (e.target.dataset.tailsPts !== undefined) { state.pts = Number(e.target.value); render(); }
      });
      render();
    },
  };
  if (!document.getElementById('tab-tails').hidden) window.Tails.show();
})();
