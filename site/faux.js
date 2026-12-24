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
 * 點格彈出選項的操作與格子圖示（雙劍／盒子／狐狸／封鎖／空／
 * 建議問號／目標）同樣移植自上游 src/components/game-board.utils.ts、
 * base-tile.vue 與 src/components/icons/（同 commit，未修改的原始檔
 * vendor 在 vendor/faux-hollows/src/components/），圖示以 inline SVG
 * 內嵌於下方 ICON。
 * 本程式不提供任何擔保（WITHOUT ANY WARRANTY），詳見 AGPL-3.0。
 */
(function () {
  'use strict';
  var FLIPS = 11, CELLS = 36;
  var S = typeof FauxSolver !== 'undefined' ? FauxSolver : null;
  var STORE_KEY = 'faux-state-v2';
  var LABEL = { Blocked: '封鎖', Empty: '空', Sword: '雙劍', Present: '盒子', Fox: '狐狸', Unknown: '清除' };
  /* 圖示：上游 src/components/icons/*.vue 的 SVG（見檔頭說明）。
     Unknown（清除）上游是空格，這裡用虛線框表示「未翻／清除」。 */
  var ICON = {
    Blocked: '<svg class="faux-icon" viewBox="3 3 18 18" aria-hidden="true" focusable="false"><ellipse fill="currentColor" cx="6" cy="6" rx="1" ry="1" /> <ellipse fill="currentColor" cx="6" cy="18" rx="1" ry="1" /> <ellipse fill="currentColor" cx="18" cy="18" rx="1" ry="1" /> <ellipse fill="currentColor" cx="18" cy="6" rx="1" ry="1" /></svg>',
    Empty: '<svg class="faux-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M19,3H5A2,2 0 0,0 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V5A2,2 0 0,0 19,3M19,19H5V5H19V19M17,8.4L13.4,12L17,15.6L15.6,17L12,13.4L8.4,17L7,15.6L10.6,12L7,8.4L8.4,7L12,10.6L15.6,7L17,8.4Z" /></svg>',
    Sword: '<svg class="faux-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M6.2,2.44L18.1,14.34L20.22,12.22L21.63,13.63L19.16,16.1L22.34,19.28C22.73,19.67 22.73,20.3 22.34,20.69L21.63,21.4C21.24,21.79 20.61,21.79 20.22,21.4L17,18.23L14.56,20.7L13.15,19.29L15.27,17.17L3.37,5.27V2.44H6.2M15.89,10L20.63,5.26V2.44H17.8L13.06,7.18L15.89,10M10.94,15L8.11,12.13L5.9,14.34L3.78,12.22L2.37,13.63L4.84,16.1L1.66,19.29C1.27,19.68 1.27,20.31 1.66,20.7L2.37,21.41C2.76,21.8 3.39,21.8 3.78,21.41L7,18.23L9.44,20.7L10.85,19.29L8.73,17.17L10.94,15Z" /></svg>',
    Present: '<svg class="faux-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M22,12V20A2,2 0 0,1 20,22H4A2,2 0 0,1 2,20V12A1,1 0 0,1 1,11V8A2,2 0 0,1 3,6H6.17C6.06,5.69 6,5.35 6,5A3,3 0 0,1 9,2C10,2 10.88,2.5 11.43,3.24V3.23L12,4L12.57,3.23V3.24C13.12,2.5 14,2 15,2A3,3 0 0,1 18,5C18,5.35 17.94,5.69 17.83,6H21A2,2 0 0,1 23,8V11A1,1 0 0,1 22,12M4,20H11V12H4V20M20,20V12H13V20H20M9,4A1,1 0 0,0 8,5A1,1 0 0,0 9,6A1,1 0 0,0 10,5A1,1 0 0,0 9,4M15,4A1,1 0 0,0 14,5A1,1 0 0,0 15,6A1,1 0 0,0 16,5A1,1 0 0,0 15,4M3,8V10H11V8H3M13,8V10H21V8H13Z" /></svg>',
    Fox: '<svg class="faux-icon" viewBox="-2 -2 23.2 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M17.881,7.161C19.344,4.388,17.379,0,17.379,0s-2.686,1.484-3.887,3.034c-3.864-2.14-7.123-0.186-7.685,0.088 C3.711,0.567,1.658,0,1.658,0S0.021,4.978,1.396,7.161c-0.633,1.311-1.877,3.646-1.201,6.484c2.336-1.135,2.425-0.917,3.472-0.96 c1.332-0.022,2.616,0.32,2.882,1.375c0.266,1.056,1.463,2.686,3.101,2.686c1.681,0.005,2.423-1.07,3.013-2.598 c0.559-1.449,2.86-1.461,3.122-1.441c1.157,0.087,2.555,0.393,3.275,0.742C19.824,9.454,18.162,7.564,17.881,7.161z M2.227,4.585 c0,0-0.208-2.146,0.196-2.424c0.321-0.22,2.302,1.18,1.747,1.18C3.1,3.341,2.227,4.585,2.227,4.585z M6.877,8.472h-2.97 c-0.844,0-0.844-1.311,0-1.311h2.97C7.722,7.161,7.722,8.472,6.877,8.472z M10.16,15.174l-1.032-0.006 c-0.502-0.356-0.524-0.654-0.524-0.654c-0.003-0.026-0.019-0.189-0.005-0.248C8.63,14.125,8.748,13.924,9,13.873l1.292-0.001 c0.182,0.01,0.337,0.218,0.39,0.388c0.015,0.047,0.008,0.213,0.008,0.248C10.689,14.508,10.644,14.978,10.16,15.174z M15.458,8.493 h-3.035c-0.845,0-0.845-1.311,0-1.311h3.035C16.303,7.183,16.303,8.493,15.458,8.493z M17.161,4.585 c-0.263-0.327-1.441-1.244-1.966-1.419c0.152-0.328,1.42-1.157,1.747-1.026S17.139,3.864,17.161,4.585z" /> <path fill="currentColor" d="M15.613,13.188c-2.25-0.088-2.6,1.899-2.6,1.899s-1.004,2.358-3.382,2.292 c-2.469,0.088-3.342-2.664-3.342-2.664s-0.474-1.592-2.555-1.527s-3.319,1.156-3.319,1.156S1.354,19.847,9.63,20 c7.882-0.197,9.214-5.656,9.214-5.656S17.381,13.209,15.613,13.188z M2.321,15.162c-0.253-0.004-0.253-0.396,0-0.393 c0.444,0.006,0.897-0.008,1.33-0.118C3.896,14.589,4,14.968,3.755,15.03C3.289,15.15,2.8,15.17,2.321,15.162z M4.696,15.955 c-0.492,0.095-0.969,0.117-1.468,0.129c-0.254,0.006-0.253-0.388,0-0.394c0.464-0.011,0.905-0.026,1.364-0.114 C4.84,15.529,4.945,15.908,4.696,15.955z M16,16.09c-0.508,0.004-1.009-0.035-1.507-0.145c-0.248-0.054-0.143-0.433,0.104-0.379 c0.465,0.102,0.929,0.134,1.402,0.131C16.254,15.695,16.254,16.088,16,16.09z M16.893,15.173c-0.447,0.001-0.943,0.018-1.376-0.118 c-0.241-0.075-0.138-0.455,0.104-0.379c0.4,0.125,0.857,0.105,1.271,0.104C17.146,14.779,17.146,15.172,16.893,15.173z" /></svg>',
    Suggest: '<svg class="faux-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M10,19H13V22H10V19M12,2C17.35,2.22 19.68,7.62 16.5,11.67C15.67,12.67 14.33,13.33 13.67,14.17C13,15 13,16 13,17H10C10,15.33 10,13.92 10.67,12.92C11.33,11.92 12.67,11.33 13.5,10.67C15.92,8.43 15.32,5.26 12,5A3,3 0 0,0 9,8H6A6,6 0 0,1 12,2Z" /></svg>',
    SuggestFox: '<svg class="faux-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="m12.375 21.845-1.7131-.01c-.8333-.591-.8698-1.0856-.8698-.9014-.005-.0432-.0315-.3137-.0083-.4117.0515-.2341.2473-.5677.6657-.6524l2.1447-.0017c.3021.0166.5594.3619.6474.6441.0249.078.0133.3536.0133.4117-.0017 0-.0216.5478-.8815.918zM12 2C17.35 2.22 19.68 7.62 16.5 11.67 15.67 12.67 14.33 13.33 13.67 14.17 13 15 13 16 13 17H10C10 15.33 10 13.92 10.67 12.92 11.33 11.92 12.67 11.33 13.5 10.67 15.92 8.43 15.32 5.26 12 5A3 3 0 009 8H6A6 6 0 0112 2Z" /></svg>',
    Target: '<svg class="faux-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M22.08,11.04H20.08V4H13.05V2H11.04V4H4V11.04H2V13.05H4V20.08H11.04V22.08H13.05V20.08H20.08V13.05H22.08V11.04M18.07,18.07H13.05V16.06H11.04V18.07H6V13.05H8.03V11.04H6V6H11.04V8.03H13.05V6H18.07V11.04H16.06V13.05H18.07V18.07M13.05,12.05A1,1 0 0,1 12.05,13.05C11.5,13.05 11.04,12.6 11.04,12.05C11.04,11.5 11.5,11.04 12.05,11.04C12.6,11.04 13.05,11.5 13.05,12.05Z" /></svg>',
    Undo: '<svg class="faux-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M13.5,7A6.5,6.5 0 0,1 20,13.5A6.5,6.5 0 0,1 13.5,20H10V18H13.5C16,18 18,16 18,13.5C18,11 16,9 13.5,9H7.83L10.91,12.09L9.5,13.5L4,8L9.5,2.5L10.92,3.91L7.83,7H13.5M6,18H8V20H6V18Z" /></svg>',
    Reset: '<svg class="faux-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M19,15.59L17.59,17L14,13.41L10.41,17L9,15.59L12.59,12L9,8.41L10.41,7L14,10.59L17.59,7L19,8.41L15.41,12L19,15.59M22,3A2,2 0 0,1 24,5V19A2,2 0 0,1 22,21H7C6.31,21 5.77,20.64 5.41,20.11L0,12L5.41,3.88C5.77,3.35 6.31,3 7,3H22M22,5H7L2.28,12L7,19H22V5Z" /></svg>',
    Unknown: '<svg class="faux-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="4" y="4" width="16" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="4 3"/></svg>'
  };

  // state: { cells: {index: TileState} } 只存使用者自己記錄的格子
  var state = { cells: {} };
  var history = [];
  // popover: { index, primary: [TileState], options: [TileState], message: SmartFillTileState|null }
  var popover = null;
  try {
    var saved = typeof localStorage !== 'undefined' ? JSON.parse(localStorage.getItem(STORE_KEY) || 'null') : null;
    if (saved && saved.cells && typeof saved.cells === 'object') state = saved;
  } catch (e) { /* ignore */ }
  // A board left from an earlier game reappears on load; say so until the player changes it.
  var leftover = Object.keys(state.cells).length > 0 && !(state.at && Date.now() - state.at < 6 * 3600000);

  function save() {
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }
  function snapshot() {   // called before every change the player makes
    history.push(JSON.stringify(state)); if (history.length > 60) history.shift();
    state.at = Date.now();
    leftover = false;
  }

  function buildBoard() {
    var b = new S.Board();
    Object.keys(state.cells).forEach(function (i) { b.setUserState(Number(i), state.cells[i]); });
    return b;
  }
  function flipsUsed() {
    return Object.keys(state.cells).filter(function (i) { return state.cells[i] !== 'Blocked'; }).length;
  }

  /* 移植上游 getPickerOptions（game-board.utils.ts @ ff0918de）：
     依求解階段決定主要選項，其餘選項淡色顯示。 */
  function getPickerOptions(board, tile, index) {
    if (tile === 'SmartFillSword' || tile === 'SmartFillPresent' || tile === 'SmartFillBlocked') {
      return { primary: [], options: [], message: tile };
    }
    var suggestions = null;
    try { suggestions = board.solveState.getSuggestion(index); } catch (e) { suggestions = null; }
    var step = board.solveState.solveStep;
    var userState = (typeof tile === 'string' && LABEL[tile]) ? tile : null;
    var primary = [], options = [];
    if (step === 'FillBlocked' || userState === 'Blocked') {
      primary.push(userState === 'Blocked' ? 'Unknown' : 'Blocked');
      options.push('Blocked', 'Unknown');
    } else if (userState !== null && tile !== 'Unknown') {
      primary.push('Unknown');
    } else if (suggestions !== null &&
        ((step === 'FillSword' && suggestions.Sword > 0) ||
         (step === 'FillPresent' && suggestions.Present > 0))) {
      primary.push(step === 'FillSword' ? 'Sword' : 'Present');
    } else if (step === 'FillSword' || step === 'FillPresent' ||
               step === 'SuggestTiles' || step === 'SuggestFoxes') {
      primary.push('Empty');
      ['Sword', 'Present', 'Fox'].forEach(function (k) {
        if (suggestions && suggestions[k] > 0) primary.push(k);
      });
    } else {
      primary.push('Empty');
    }
    if (!options.length) options.push('Empty', 'Sword', 'Present', 'Unknown', 'Fox');
    return { primary: primary, options: options, message: null };
  }

  function badge(icon) { return '<span class="faux-badge">' + icon + '</span>'; }

  function tileHtml(board, i) {
    var user = state.cells[i] || null;
    var tile = board ? board.tiles[i] : 'Unknown';
    var cls = 'faux-cell', label = '', desc = '';
    if (user) {
      cls += ' is-user is-' + user.toLowerCase(); label = ICON[user]; desc = LABEL[user];
    } else if (tile === 'SmartFillBlocked') {
      cls += ' is-blocked is-smart'; label = ICON.Blocked; desc = '自動判定封鎖';
    } else if (tile === 'SmartFillSword') {
      cls += ' is-sword is-smart'; label = ICON.Sword; desc = '自動判定雙劍';
    } else if (tile === 'SmartFillPresent') {
      cls += ' is-present is-smart'; label = ICON.Present; desc = '自動判定盒子';
    } else if (tile === 'SuggestFox') {
      cls += ' is-foxcand'; label = ICON.Fox + badge(ICON.SuggestFox); desc = '狐狸可能的位置';
    } else if (Array.isArray(tile) && tile.length) {
      cls += ' is-rec'; label = ICON.Target + badge(ICON.Suggest); desc = '建議翻這格';
    } else if (tile === 'SuggestSword') {
      cls += ' is-range'; label = ICON.Sword + badge(ICON.Suggest); desc = '雙劍可能佔據的範圍';
    } else if (tile === 'SuggestPresent') {
      cls += ' is-range'; label = ICON.Present + badge(ICON.Suggest); desc = '盒子可能佔據的範圍';
    }
    var open = popover && popover.index === i;
    if (open) cls += ' is-selected';
    return '<button class="' + cls + '" data-faux-cell="' + i + '"' +
      ' aria-haspopup="dialog" aria-expanded="' + (open ? 'true' : 'false') + '"' +
      ' aria-label="第 ' + ((i / 6 | 0) + 1) + ' 列第 ' + (i % 6 + 1) + ' 行' +
      (desc ? '，' + desc : '') + '">' + label + '</button>';
  }

  function popoverHtml() {
    if (!popover) return '';
    var html = '<div class="faux-popover" role="dialog" aria-label="選擇這格的內容" tabindex="-1">' +
      '<span class="faux-pop-arrow" aria-hidden="true"></span>';
    if (popover.message) {
      var name = popover.message === 'SmartFillBlocked' ? '封鎖'
        : popover.message === 'SmartFillSword' ? '雙劍' : '盒子';
      html += '<p class="faux-pop-msg">這格依其他格子判定一定是「' + name + '」，不能改。' +
        '如果跟遊戲畫面不符，檢查一下自己記錄的格子（實線框）有沒有記錯；' +
        '自動判定的格子是虛線框。</p>';
    } else {
      html += '<div class="faux-pop-options">' + popover.options.map(function (k) {
        var primary = popover.primary.indexOf(k) >= 0;
        return '<button class="faux-pop-option' + (primary ? ' is-primary' : ' is-secondary') + '"' +
          ' data-faux-result="' + k + '" aria-label="' + LABEL[k] + '">' +
          '<span class="faux-pop-tile is-' + k.toLowerCase() + '">' + ICON[k] + '</span>' +
          '<span class="faux-pop-label">' + LABEL[k] + '</span></button>';
      }).join('') + '</div>';
    }
    return html + '</div>';
  }

  var root = null;
  function render() {
    if (!root) return;
    if (!S) { root.innerHTML = '<p class="empty">求解器載入失敗，請重新整理。</p>'; return; }
    var board, issues = [];
    try { board = buildBoard(); issues = board.issues || []; }
    catch (e) { board = null; }
    var used = flipsUsed(), left = Math.max(0, FLIPS - used);
    var step = board ? board.solveState.solveStep : null;
    var ident = board ? board.solveState.getPatternIdentifier() : null;
    var cands = board ? board.solveState.totalCandidatePatterns : null;

    var status;
    if (!board || issues.length) {
      status = '這個盤面不可能成立，應該是記錄錯了。按「復原」退回上一步檢查。';
    } else if (step === 'FillBlocked') {
      status = '點遊戲裡一開始就封鎖的格子，通常點 1～3 格就能辨識盤面、其餘封鎖格會自動補齊。';
    } else if (left <= 0) {
      status = '11 次翻完了。';
    } else if (step === 'Done') {
      status = '盤面解完了！剩 ' + left + ' 次，隨便翻吧。';
    } else if (step === 'SuggestFoxes') {
      status = '淡色狐狸圖示是狐狸可能的位置，剩 ' + left + ' 次優先翻它們；虛線框是位置已確定的圖案，照遊戲畫面翻完並逐格記錄。';
    } else if (step === 'FillSword') {
      status = '淡色雙劍圖示是雙劍可能佔據的範圍，不是每一格都要翻。照遊戲裡看到的雙劍圖案，把還沒翻的雙劍格翻完，點格記錄。剩 ' + left + ' 次。';
    } else if (step === 'FillPresent') {
      status = '淡色盒子圖示是盒子可能佔據的範圍，不是每一格都要翻。照遊戲裡看到的盒子圖案，把還沒翻的盒子格翻完，點格記錄。剩 ' + left + ' 次。';
    } else {
      status = '翻目標圖示的格子，翻完點那格記錄結果。剩 ' + left + ' 次' +
        (ident ? '，盤面 ' + ident : '') + (cands != null ? '，候選 ' + cands + ' 種' : '') + '。';
    }

    var html = '<div class="faux-bar"><div class="faux-actions">' +
      '<button class="chip faux-action" data-faux-undo' + (history.length ? '' : ' disabled') + '>' + ICON.Undo + '復原</button>' +
      '<button class="chip faux-action" data-faux-reset>' + ICON.Reset + '重置</button></div>' +
      '<span class="note">剩 ' + left + '／' + FLIPS + ' 次</span></div>';
    if (leftover) status = '<b>這是上次留下的盤面，開新的一局請按「重置」。</b><br>' + status;
    html += '<p class="faux-status">' + status + '</p>';
    html += '<div class="faux-board-wrap"><div class="faux-board" role="group" aria-label="奇談遊記盤面">';
    for (var i = 0; i < CELLS; i++) html += tileHtml(board, i);
    html += '</div>' + popoverHtml() + '</div>';

    html += '<p class="note"><span class="faux-legend">' + ICON.Target + '</span>是建議下一步翻的格子；' +
      '淡色<span class="faux-legend">' + ICON.Sword + '</span>／<span class="faux-legend">' + ICON.Present +
      '</span>（右上小問號）是圖案可能佔據的範圍，照遊戲畫面翻還沒翻的圖案格；' +
      '虛線框表示位置已自動判定、實線框是自己記錄的；淡色<span class="faux-legend">' + ICON.Fox +
      '</span>是狐狸可能的位置。點格子會跳出選項，主要選項放大顯示。' +
      '雙劍 15 幻葉（第一次完成另得重述資格）、寶箱 35／禮物盒 25 幻葉、狐狸 100 幻葉，共 11 次。</p>' +
      '<p class="note">求解邏輯、社群盤面資料與格子圖示來自 JoshuaEN 的 ' +
      '<a href="https://faux.joshuaen.com/" target="_blank" rel="noopener">Faux Hollows Solver</a>（' +
      '<a href="https://github.com/JoshuaEN/ffxiv-faux-hollows" target="_blank" rel="noopener">原始碼</a>，AGPL-3.0），' +
      '社群資料由 u/Ylandah 的試算表整理。本站同樣以 AGPL-3.0 授權、不提供任何擔保（無擔保），' +
      '<a href="https://github.com/p84183/ffxiv-fashion-report" target="_blank" rel="noopener">原始碼在此</a>。</p>';
    root.innerHTML = html;
    save();
    positionPopover();
  }

  /* popover 貼著被點的格子：預設在格子下方，超出視窗下緣就翻到上方，
     左右夾在盤面範圍內（手機不溢出）。 */
  function positionPopover() {
    if (!popover || !root || typeof root.querySelector !== 'function') return;
    var pop = root.querySelector('.faux-popover');
    var cell = root.querySelector('[data-faux-cell="' + popover.index + '"]');
    var wrap = root.querySelector('.faux-board-wrap');
    if (!pop || !cell || !wrap || !pop.getBoundingClientRect) return;
    var wr = wrap.getBoundingClientRect(), cr = cell.getBoundingClientRect();
    var pw = pop.offsetWidth, ph = pop.offsetHeight;
    var left = cr.left - wr.left + cr.width / 2 - pw / 2;
    left = Math.max(0, Math.min(left, Math.max(0, wr.width - pw)));
    var top = cr.bottom - wr.top + 8;
    var viewH = typeof window !== 'undefined' ? window.innerHeight : 0;
    if (viewH && cr.bottom + 8 + ph > viewH - 8 && cr.top - 8 - ph >= 0) {
      top = cr.top - wr.top - ph - 8;
      pop.classList.add('is-above');
    }
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
    var arrow = pop.querySelector('.faux-pop-arrow');
    if (arrow) arrow.style.left = Math.max(10, Math.min(cr.left - wr.left + cr.width / 2 - left - 6, pw - 22)) + 'px';
    if (typeof pop.focus === 'function') {
      try { pop.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
  }

  function closePopover() {
    if (!popover) return;
    popover = null;
    render();
  }

  function onClick(e) {
    /* render() 用 innerHTML 重建盤面，被點的元素隨即被移除；若 click
       繼續冒泡到 document，onDocumentClick 的 root.contains(e.target)
       會因元素已不在 DOM 而回傳 false，剛打開的 popover 會被立刻關掉。
       盤面內的點擊不冒泡，點外面關閉只處理真正的外部點擊。 */
    if (e.stopPropagation) e.stopPropagation();
    var t = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!t) { closePopover(); return; }
    if ('fauxUndo' in t.dataset) {
      if (history.length) { state = JSON.parse(history.pop()); popover = null; render(); }
    } else if ('fauxReset' in t.dataset) {
      snapshot(); state = { cells: {} }; popover = null; render();
    } else if (t.dataset.fauxCell !== undefined) {
      var i = Number(t.dataset.fauxCell);
      if (popover && popover.index === i) { closePopover(); return; }
      var board = null;
      try { board = buildBoard(); } catch (err) { board = null; }
      if (!board) return;
      var opts = getPickerOptions(board, board.tiles[i], i);
      popover = { index: i, primary: opts.primary, options: opts.options, message: opts.message };
      render();
    } else if (t.dataset.fauxResult) {
      if (popover) {
        snapshot();
        if (t.dataset.fauxResult === 'Unknown') delete state.cells[popover.index];
        else state.cells[popover.index] = t.dataset.fauxResult;
        popover = null;
        render();
      }
    }
  }

  function onDocumentClick(e) {
    if (!popover || !root) return;
    if (e.target && root.contains && root.contains(e.target)) return;
    closePopover();
  }
  function onKeydown(e) {
    if (e.key === 'Escape') closePopover();
  }

  function init() {
    root = document.getElementById('faux-root');
    if (!root) return;
    root.addEventListener('click', onClick);
    if (typeof document.addEventListener === 'function') {
      document.addEventListener('click', onDocumentClick);
      document.addEventListener('keydown', onKeydown);
    }
    render();
  }
  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else if (typeof document !== 'undefined') init();
})();
