/* 奇談遊記（Faux Hollows）求解器 — AGPL 完整版。
 *
 * 求解邏輯與社群盤面資料移植自 JoshuaEN 的 Faux Hollows Solver
 * （https://github.com/JoshuaEN/ffxiv-faux-hollows ，https://faux.joshuaen.com/ ），
 * 社群資料來自 u/Ylandah 的 Community Data Spreadsheet。
 * 上游程式碼以 GNU AGPL-3.0 授權；本專案同樣以 AGPL-3.0 授權，
 * 原始碼見 https://github.com/p84183/ffxiv-fashion-report 。
 * 修改日期：2026-12-21。site/faux-solver.js 是 vendor/faux-hollows/ 內
 * 上游原始碼（commit ff0918de32043dd623f8f4f919507235d92eac52，
 * community-data-recursive-fast 求解模組）以 esbuild 打包的產物
 * （scripts/build_faux_solver.sh）；這個檔案是繁中介面。
 * 本程式不提供任何擔保（WITHOUT ANY WARRANTY），詳見 AGPL-3.0。
 */
(function () {
  'use strict';
  var FLIPS = 11, CELLS = 36;
  var S = typeof FauxSolver !== 'undefined' ? FauxSolver : null;
  var STORE_KEY = 'faux-state-v2';
  var LABEL = { Blocked: '封鎖', Empty: '空', Sword: '雙劍', Present: '盒子', Fox: '狐狸' };
  var ICON = { Blocked: '✕', Empty: '·', Sword: '⚔', Present: '🎁', Fox: '🦊' };

  // state: { cells: {index: TileState} } 只存使用者自己記錄的格子
  var state = { cells: {} };
  var history = [];
  var selected = -1;
  try {
    var saved = typeof localStorage !== 'undefined' ? JSON.parse(localStorage.getItem(STORE_KEY) || 'null') : null;
    if (saved && saved.cells && typeof saved.cells === 'object') state = saved;
  } catch (e) { /* ignore */ }

  function save() {
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }
  function snapshot() { history.push(JSON.stringify(state)); if (history.length > 60) history.shift(); }

  function buildBoard() {
    var b = new S.Board();
    Object.keys(state.cells).forEach(function (i) { b.setUserState(Number(i), state.cells[i]); });
    return b;
  }
  function flipsUsed() {
    return Object.keys(state.cells).filter(function (i) { return state.cells[i] !== 'Blocked'; }).length;
  }

  var root = null;
  function render() {
    if (!root) return;
    if (!S) { root.innerHTML = '<p class="empty">求解器載入失敗，請重新整理。</p>'; return; }
    var board, issues = [];
    try { board = buildBoard(); issues = board.issues || []; }
    catch (e) { board = null; }
    var used = flipsUsed(), left = FLIPS - used;
    var step = board ? board.solveState.solveStep : null;
    var ident = board ? board.solveState.getPatternIdentifier() : null;
    var cands = board ? board.solveState.totalCandidatePatterns : null;

    var status;
    if (!board || issues.length) {
      status = '⚠️ 這個盤面不可能成立，應該是記錄錯了。按「復原」退回上一步檢查。';
    } else if (step === 'FillBlocked') {
      status = '點遊戲裡一開始就封鎖的格子，通常點 1～3 格就能辨識盤面、其餘封鎖格會自動補齊。';
    } else if (left <= 0) {
      status = '11 次翻完了。';
    } else if (step === 'Done') {
      status = '盤面解完了！剩 ' + left + ' 次，隨便翻吧。';
    } else if (step === 'SuggestFoxes') {
      status = '🐾 是狐狸可能的位置，剩 ' + left + ' 次優先翻它們；框線格是位置已確定的圖案，照遊戲畫面翻完並逐格記錄。';
    } else if (step === 'FillSword') {
      status = '⚔ 淡色格是雙劍可能佔據的範圍，不是每一格都要翻。照遊戲裡看到的雙劍圖案，把還沒翻的雙劍格翻完並逐格記錄。剩 ' + left + ' 次。';
    } else if (step === 'FillPresent') {
      status = '🎁 淡色格是盒子可能佔據的範圍，不是每一格都要翻。照遊戲裡看到的盒子圖案，把還沒翻的盒子格翻完並逐格記錄。剩 ' + left + ' 次。';
    } else {
      status = '翻標 ★ 的格子，翻完點那格記錄結果。剩 ' + left + ' 次' +
        (ident ? '，盤面 ' + ident : '') + (cands != null ? '，候選 ' + cands + ' 種' : '') + '。';
    }

    var html = '<div class="faux-bar"><div class="faux-actions">' +
      '<button class="chip" data-faux-undo' + (history.length ? '' : ' disabled') + '>復原</button>' +
      '<button class="chip" data-faux-reset>重置</button></div>' +
      '<span class="note">剩 ' + left + '／' + FLIPS + ' 次</span></div>';
    html += '<p class="faux-status">' + status + '</p>';
    html += '<div class="faux-board" role="grid" aria-label="奇談遊記盤面">';
    for (var i = 0; i < CELLS; i++) {
      var user = state.cells[i] || null;
      var tile = board ? board.tiles[i] : 'Unknown';
      var cls = 'faux-cell', label = '';
      if (user) { cls += ' is-' + user.toLowerCase(); label = ICON[user]; }
      else if (tile === 'SmartFillBlocked') { cls += ' is-blocked is-smart'; label = '✕'; }
      else if (tile === 'SmartFillSword') { cls += ' located-s'; label = '⚔'; }
      else if (tile === 'SmartFillPresent') { cls += ' located-b'; label = '🎁'; }
      else if (tile === 'SuggestFox') { cls += ' is-foxcand'; label = '🐾'; }
      else if (Array.isArray(tile) && tile.length) { cls += ' is-rec'; label = '<span class="faux-star">★</span>'; }
      else if (tile === 'SuggestSword') { cls += ' is-range'; label = '⚔'; }
      else if (tile === 'SuggestPresent') { cls += ' is-range'; label = '🎁'; }
      if (selected === i) cls += ' is-selected';
      html += '<button class="' + cls + '" data-faux-cell="' + i + '" aria-label="第 ' +
        ((i / 6 | 0) + 1) + ' 列第 ' + (i % 6 + 1) + ' 行' + (user ? ' ' + LABEL[user] : '') + '">' + label + '</button>';
    }
    html += '</div>';

    if (selected >= 0) {
      var cur = state.cells[selected];
      html += '<div class="faux-picker"><span>這格是？</span>' +
        ['Blocked', 'Empty', 'Sword', 'Present', 'Fox'].map(function (k) {
          return '<button class="chip" data-faux-result="' + k + '"' +
            (cur === k ? ' aria-pressed="true"' : '') + '>' + ICON[k] + ' ' + LABEL[k] + '</button>';
        }).join('') +
        (cur ? '<button class="chip" data-faux-clear>清除</button>' : '') +
        '<button class="chip" data-faux-cancel>取消</button></div>';
    }

    html += '<p class="note">★ 是建議下一步翻的格子；淡色 ⚔／🎁 是圖案可能佔據的範圍，照遊戲畫面翻還沒翻的圖案格；框線表示圖案位置已確定；🐾 是狐狸可能的位置。' +
      '雙劍 15 幻葉（第一次完成另得重述資格）、寶箱 35／禮物盒 25 幻葉、狐狸 100 幻葉，共 11 次。</p>' +
      '<p class="note">求解邏輯與社群盤面資料來自 JoshuaEN 的 ' +
      '<a href="https://faux.joshuaen.com/" target="_blank" rel="noopener">Faux Hollows Solver</a>（' +
      '<a href="https://github.com/JoshuaEN/ffxiv-faux-hollows" target="_blank" rel="noopener">原始碼</a>，AGPL-3.0），' +
      '社群資料由 u/Ylandah 的試算表整理。本站同樣以 AGPL-3.0 授權、不提供任何擔保（無擔保），' +
      '<a href="https://github.com/p84183/ffxiv-fashion-report" target="_blank" rel="noopener">原始碼在此</a>。</p>';
    root.innerHTML = html;
    save();
  }

  function onClick(e) {
    var t = e.target.closest('button');
    if (!t) return;
    if ('fauxUndo' in t.dataset) {
      if (history.length) { state = JSON.parse(history.pop()); selected = -1; render(); }
    } else if ('fauxReset' in t.dataset) {
      snapshot(); state = { cells: {} }; selected = -1; render();
    } else if (t.dataset.fauxCell !== undefined) {
      var i = Number(t.dataset.fauxCell);
      selected = (selected === i) ? -1 : i;
      render();
    } else if (t.dataset.fauxResult) {
      if (selected >= 0) {
        snapshot();
        state.cells[selected] = t.dataset.fauxResult;
        selected = -1;
        render();
      }
    } else if ('fauxClear' in t.dataset) {
      if (selected >= 0) { snapshot(); delete state.cells[selected]; selected = -1; render(); }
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
})();
