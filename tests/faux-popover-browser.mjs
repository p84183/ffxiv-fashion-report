/* 奇談遊記 popover 真實瀏覽器回歸測試。
   背景：點格子打開 popover 後，click 冒泡到 document 時被點元素已被
   innerHTML 重建移除，root.contains() 回傳 false，popover 被立刻關掉；
   DOM stub 測不到，必須用真實瀏覽器事件序列驗證。
   執行：npm i --no-save playwright-core && npx playwright-core install chromium
         node tests/faux-popover-browser.mjs
   （或以 FAUX_CHROMIUM 指定既有 Chromium 執行檔路徑） */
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
    if (e) { res.writeHead(404); res.end(); }
    else { res.writeHead(200, { 'content-type': types[path.extname(p)] || 'text/plain' }); res.end(d); }
  });
});
await new Promise(r => srv.listen(0, r));
const port = srv.address().port;
const browser = await chromium.launch(
  process.env.FAUX_CHROMIUM ? { executablePath: process.env.FAUX_CHROMIUM } : {});
let failures = 0;
const check = (name, ok) => { console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); if (!ok) failures++; };

for (const vp of [{ name: 'desktop', width: 1280, height: 800 },
                  { name: 'mobile', width: 390, height: 844 }]) {
  const page = await browser.newPage({ viewport: vp });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}/#faux`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-faux-cell="7"]');
  await page.click('[data-faux-cell="7"]');
  await page.waitForTimeout(200);
  check(vp.name + ': 點格子 popover 打開', await page.locator('.faux-popover').count() === 1);
  check(vp.name + ': popover 可見', await page.evaluate(() => {
    const e = document.querySelector('.faux-popover');
    if (!e) return false;
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden';
  }));
  // 選「封鎖」應記錄並關閉 popover
  await page.click('[data-faux-result="Blocked"]');
  await page.waitForTimeout(200);
  check(vp.name + ': 選封鎖後 popover 關閉', await page.locator('.faux-popover').count() === 0);
  check(vp.name + ': 封鎖已記錄', await page.evaluate(() =>
    document.querySelector('[data-faux-cell="7"]').classList.contains('is-blocked')));
  // 再點格子打開，點盤面外關閉
  await page.click('[data-faux-cell="8"]');
  await page.waitForTimeout(200);
  check(vp.name + ': 再次點格 popover 打開', await page.locator('.faux-popover').count() === 1);
  await page.mouse.click(5, 5);
  await page.waitForTimeout(200);
  check(vp.name + ': 點外面關閉', await page.locator('.faux-popover').count() === 0);
  check(vp.name + ': 無 pageerror', errors.length === 0);
  if (errors.length) console.log('  errors:', errors);
  await page.close();
}
await browser.close();
srv.close();
process.exit(failures ? 1 : 0);
