/* 仙人微彩分頁的瀏覽器測試：輸入數字、建議格子、最佳線與 4 格上限。
   執行：npm i --no-save playwright-core && node tests/cactpot-browser.mjs（或以 CACTPOT_CHROMIUM 指定 Chromium 執行檔） */
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'site');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  fs.readFile(path.join(root, p), (e, d) => {
    if (e) { res.writeHead(404); res.end(); } else { res.writeHead(200, { 'content-type': types[path.extname(p)] || 'text/plain' }); res.end(d); }
  });
});
await new Promise((r) => srv.listen(0, r));
const browser = await chromium.launch(process.env.CACTPOT_CHROMIUM ? { executablePath: process.env.CACTPOT_CHROMIUM } : {});
const page = await browser.newPage();
let failures = 0;
const check = (name, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) failures++; };
const status = () => page.textContent('.cp-status');
const enter = async (cell, n) => { await page.click(`[data-cp-cell="${cell}"]`); await page.click(`[data-cp-num="${n}"]`); };

await page.goto(`http://localhost:${srv.address().port}/#cactpot`);
check('#cactpot 打開分頁', await page.isVisible('#cactpot-root .cp-board'));
check('一開始提示輸入', (await status()).includes('一開始就翻開'));

await enter(4, 5);
check('翻開 1 格後有建議格子', (await page.$$('.cp-cell.is-rec')).length > 0 && (await status()).includes('還可以刮 3 格'));
await page.click('[data-cp-cell="0"]');
check('已用的數字不能再選', await page.isDisabled('[data-cp-num="5"]'));
await page.click('[data-cp-num="1"]');
await enter(4, 9);   // 改中間格
await enter(1, 2);
await enter(2, 3);
const s = await status();
check('上橫排 1+2+3 是最佳線、10,000', s.includes('上橫排') && s.includes('10,000'));
check('最佳線箭頭標亮', (await page.textContent('.cp-line.is-best')).includes('10,000'));
await page.click('[data-cp-cell="8"]');
check('刮滿 4 格後不能再輸入', await page.isDisabled('[data-cp-num="4"]'));
await page.keyboard.press('Escape');

await page.reload();
check('重新整理後保留盤面', (await page.textContent('[data-cp-cell="1"]')).trim() === '2');
await page.click('[data-cp-reset]');
check('重來清空', (await status()).includes('一開始就翻開'));

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
await mobile.goto(`http://localhost:${srv.address().port}/#cactpot`);
const box = await mobile.$eval('.tabs [data-tab="cactpot"]', (b) => { const r = b.getBoundingClientRect(), n = b.parentElement.getBoundingClientRect(); return r.left >= n.left && r.right <= n.right; });
check('手機上選中的分頁捲進畫面', box);

await browser.close();
srv.close();
process.exit(failures ? 1 : 0);
