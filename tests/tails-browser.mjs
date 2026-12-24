/* 天書奇談顧問測試：解算器對照暴力列舉，以及真實瀏覽器操作。
   執行：npm i --no-save playwright-core && npx playwright-core install chromium
         node tests/tails-browser.mjs
   （或以 FAUX_CHROMIUM 指定既有 Chromium 執行檔路徑） */
import { chromium } from 'playwright-core';
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'site');
const T = createRequire(import.meta.url)(path.join(root, 'tails.js'));
let failures = 0;
const check = (name, ok) => { console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); if (!ok) failures++; };
const bits = (m) => { let n = 0; for (; m; m &= m - 1) n++; return n; };

// 不重貼的機率 = 從目前盤面隨機補滿 9 張的精確比例。
const sols = [1, 2, 3].map((t) => T.solve(t));
for (const start of [0, 0b0000000000000111, 0b1000010000100001]) {
  const free = [...Array(16).keys()].filter((i) => !(start & 1 << i));
  const need = 9 - bits(start), hit = [0, 0, 0, 0];
  let n = 0;
  for (let m = 0; m < 1 << free.length; m++) {
    if (bits(m) !== need) continue;
    let full = start;
    free.forEach((c, j) => { if (m & 1 << j) full |= 1 << c; });
    n++;
    for (let t = 1; t <= 3; t++) if (T.lineCount(full) >= t) hit[t]++;
  }
  [1, 2, 3].forEach((t) => check(`盤面 ${start} 目標 ${t} 條：不重貼機率符合列舉`,
    Math.abs(T.advise(sols[t - 1], start, 0).cont - hit[t] / n) < 1e-12));
}
const a = T.advise(sols[0], 0b0000000000000111, 9);
check('有奇想點時不重貼的機率不低於沒點數時', a.cont >= T.advise(sols[0], 0b0000000000000111, 0).cont - 1e-12);
check('2 張不能重新貼', T.advise(sols[0], 0b11, 9).now === -1);
check('8 張不能重新貼', T.advise(sols[0], 0xFF, 9).now === -1);
check('7 張以前從不建議重新貼', [3,4,5,6].every((k) => { for (let m = 0; m < 65536; m++) if (bits(m) === k && T.advise(sols[1], m, 9).shuffle) return false; return true; }));
check('點數不足不能重新貼', T.advise(sols[0], 0b111, 1).now === -1);

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  fs.readFile(path.join(root, p), (e, d) => {
    if (e) { res.writeHead(404); res.end(); }
    else { res.writeHead(200, { 'content-type': types[path.extname(p)] || 'text/plain' }); res.end(d); }
  });
});
await new Promise((r) => srv.listen(0, r));
const browser = await chromium.launch(process.env.FAUX_CHROMIUM ? { executablePath: process.env.FAUX_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://127.0.0.1:${srv.address().port}/#tails`);
await page.waitForSelector('[data-tails-cell="0"]');
check('#tails 直接打開分頁', await page.locator('#tab-tails').isVisible());
for (const i of [0, 1, 2, 3]) await page.click(`[data-tails-cell="${i}"]`);
check('貼滿一列顯示故事線', await page.locator('.tails-board .is-line').count() === 4);
check('沒有奇想點時說明不能重新貼', (await page.textContent('.tails-status')).includes('奇想點不到 2 點'));
await page.click('[data-tails-target="1"]');
check('達成 1 條就不用重新貼', (await page.textContent('.tails-status')).includes('不用重新貼'));
await page.reload();
await page.waitForSelector('[data-tails-cell="0"]');
check('重新整理後盤面還在', await page.locator('.tails-board .is-sealed').count() === 4);
const seven = [0, 2, 5, 7, 8, 13, 15].reduce((m, i) => m | 1 << i, 0);
for (const [target, want] of [[3, '幫助不大'], [2, '建議現在重新貼']]) {
  await page.evaluate(([m, t]) => localStorage.setItem('tails-state-v1', JSON.stringify({ mask: m, pts: 4, target: t })), [seven, target]);
  await page.reload();
  await page.waitForSelector('.tails-status');
  check(`7 張 4 點目標 ${target} 條：${want}`, (await page.textContent('.tails-status')).includes(want));
}
check('手機上選中的分頁在畫面內', await page.evaluate(() => {
  const b = document.querySelector('.tabs [aria-selected="true"]').getBoundingClientRect();
  return b.left >= 0 && b.right <= window.innerWidth;
}));
check('沒有 JS 錯誤', errors.length === 0);
await browser.close();
srv.close();
process.exit(failures ? 1 : 0);
