/* 製作計算的勾選清單、複製與分享連結（真實瀏覽器，市場價格用假資料）。
   執行：npm i --no-save playwright-core && npx playwright-core install chromium
         node tests/craft-list-browser.mjs
   （或以 FAUX_CHROMIUM 指定既有 Chromium 執行檔路徑） */
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'site');
let failures = 0;
const check = (name, ok) => { console.log((ok ? 'PASS' : 'FAIL') + ' ' + name); if (!ok) failures++; };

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
const base = `http://127.0.0.1:${srv.address().port}/`;
const browser = await chromium.launch(process.env.FAUX_CHROMIUM ? { executablePath: process.env.FAUX_CHROMIUM } : {});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
// Every tradable item sells for 1,000 on the market, so the 9-gil NPC materials are bought from the NPC.
await ctx.route('https://universalis.app/**', (route) => {
  const ids = new URL(route.request().url()).pathname.split('/').pop().split(',');
  const at = Date.now();
  const item = (id) => ({ itemID: Number(id), lastUploadTime: at, worldUploadTimes: { 1: at }, listings: [{ pricePerUnit: 1000, worldName: 'x', worldID: 1 }] });
  route.fulfill({ json: ids.length > 1 ? { items: Object.fromEntries(ids.map((id) => [id, item(id)])) } : item(ids[0]) });
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

// 變種劍 (1602): 青銅錠 is crafted, 楓木木材/骨片 come from an NPC, crystals from the market.
await page.goto(`${base}#craft-1602x2`);
await page.waitForSelector('#craft-progress');
check('連結帶的數量有套用', await page.inputValue('#craft-qty') === '2');
const groups = await page.$$eval('.craft-list tr.grp th', (ths) => ths.map((t) => t.textContent));
check('材料照地點分組（市場、NPC 所在地）', groups[0] === '市場布告板' && groups.includes('NPC 商店・格里達尼亞舊街'));
const total = await page.locator('#craft-body [data-done]').count();
check('進度顯示 0 / 全部', (await page.textContent('#craft-progress')) === `已勾 0 / ${total} 項`);

await page.locator('#craft-body [data-done]').first().check();
check('勾選後進度和刪除線更新', (await page.textContent('#craft-progress')) === `已勾 1 / ${total} 項`
  && await page.locator('.craft-list tr.done').count() === 1);
await page.reload();
await page.waitForSelector('#craft-progress');
check('重新整理後勾選還在', (await page.textContent('#craft-progress')) === `已勾 1 / ${total} 項`);

await page.click('[data-craft-copy="list"]');
const text = await page.evaluate(() => navigator.clipboard.readText());
check('複製的清單有標題、分組、勾選和連結', text.startsWith('變種劍 ×2 的材料清單') && text.includes('【NPC 商店・格里達尼亞舊街】')
  && text.includes('☑') && text.includes('☐') && text.trim().endsWith('#craft-1602x2'));
check('按鈕顯示已複製', (await page.textContent('[data-craft-copy="list"]')) === '已複製');

// Flipping a material and turning on 「能採集的都自己採」 both go into the share link.
await page.locator('[data-craft-flip]').first().click();
await page.check('#craft-gather');
await page.waitForSelector('#craft-progress');
await page.click('[data-craft-copy="link"]');
const link = await page.evaluate(() => navigator.clipboard.readText());
check('分享連結帶上數量、採集設定和改過的做／買', /#craft-1602x2g\.\d+[bc]$/.test(link));
check('採集模式下能採的材料歸到採集地點', (await page.$$eval('.craft-list tr.grp th', (ths) => ths.map((t) => t.textContent))).some((g) => g.startsWith('採集・')));

await page.locator('.craft-list [data-craft-flip][data-to="buy"]').first().click();
await page.waitForSelector('#craft-progress');
check('採集模式下清單裡改成直接買後，可以按「改成自己採」改回', await page.locator('.craft-list [data-craft-flip][data-to=""]').count() === 1);
await page.click('.craft-list [data-craft-flip][data-to=""]');
await page.waitForSelector('#craft-progress');
check('改回自己採後連結回到原樣', await page.evaluate(() => location.href) === link);

const other = await browser.newPage();
await other.route('https://universalis.app/**', (route) => route.abort());
await other.goto(link);
await other.waitForSelector('#craft-progress');
check('打開分享連結還原同一份設定', await other.isChecked('#craft-gather') && await other.inputValue('#craft-qty') === '2'
  && await other.evaluate(() => location.href) === link);
check('別人打開分享連結不帶勾選', (await other.textContent('#craft-progress')).startsWith('已勾 0 /'));

// 已有：填一部分只算還缺的，填滿就移到「已經有了」。
await page.goto(`${base}#craft-1602x2`);
await page.waitForSelector('#craft-progress');
// 已有 redraws the list a moment after the change event: wait until the old list is gone.
async function typeHave(loc, v) {
  await page.evaluate(() => { document.querySelector('#craft-body h3').stale = true; });
  await loc.fill(v);
  await loc.press('Enter');
  await page.waitForFunction(() => !document.querySelector('#craft-body h3')?.stale);
}
const costOf = async () => page.textContent('.craft-list tfoot .num');
const before = await costOf();
const bone = page.locator('.craft-list tr', { hasText: '骨片' });
await typeHave(bone.locator('[data-have]'), '1');
check('已有 1 個骨片：還要 1 個、合計變少', (await bone.locator('td.num').first().textContent()).startsWith('1共 2') && await costOf() !== before);
check('按 Enter 後焦點留在同一個已有欄位', await page.evaluate(() => document.activeElement?.dataset.have) === await bone.locator('[data-have]').getAttribute('data-have'));
await typeHave(bone.locator('[data-have]'), '5');
check('材料樹照全額顯示、不出現已經有了', !(await page.textContent('.craft-tree')).includes('已經有了'));
check('已經有了的不用打勾', await page.locator('.craft-list tr', { hasText: '骨片' }).locator('[data-done]').count() === 0);
check('已有的夠了就列在「已經有了」', (await page.$$eval('.craft-list tr.grp th', (t) => t.map((x) => x.textContent))).includes('已經有了'));
await page.locator('.craft-list tr', { hasText: '青銅錠' }).locator('[data-to="craft"]').click();
await page.waitForSelector('#craft-progress');
const ingot = page.locator('.craft-make li', { hasText: '青銅錠' });
await typeHave(ingot.locator('[data-have]'), '2');
check('中間材料填已有後不用再做、它的材料也不用準備', await page.locator('.craft-make li', { hasText: '青銅錠' }).count() === 0
  && await page.locator('.craft-list tr', { hasText: '銅礦' }).count() === 0);
// Typing in one 已有 field and then clicking another keeps focus on the one clicked.
const fire = page.locator('.craft-list tr', { hasText: '火之碎晶' }).locator('[data-have]');
const wind = page.locator('.craft-list tr', { hasText: '土之碎晶' }).locator('[data-have]');
await fire.fill('1');
await wind.click();
await page.waitForTimeout(300);
await page.keyboard.type('1');
check('填完一格再點另一格，焦點不會被拉回', await page.locator('.craft-list tr', { hasText: '火之碎晶' }).locator('[data-have]').inputValue() === '1'
  && await page.locator('.craft-list tr', { hasText: '土之碎晶' }).locator('[data-have]').inputValue() === '1');
const fireRow = page.locator('.craft-list tr', { hasText: '火之碎晶' });
await page.evaluate(() => { document.querySelector('#craft-body h3').stale = true; });
await fireRow.locator('[data-have]').fill('2');
await page.keyboard.press('Tab');
const tabbedTo = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 60));
await page.waitForFunction(() => !document.querySelector('#craft-body h3')?.stale);
check('填完按 Tab，重繪後焦點在下一個控制項', await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 60)) === tabbedTo && tabbedTo.includes('data-'));
await page.reload();
await page.waitForSelector('#craft-progress');
check('重新整理後已有數量還在', await page.locator('.craft-list tr', { hasText: '骨片' }).locator('[data-have]').inputValue() === '5');
await page.click('[data-craft-copy="list"]');
check('複製清單有「已經有了」', (await page.evaluate(() => navigator.clipboard.readText())).includes('・ 骨片・已有 5 個，夠用'));

await page.click('[data-craft-clear]');
check('清除勾選', (await page.textContent('#craft-progress')).startsWith('已勾 0 /'));
check('舊的 #craft-<id> 連結還能用', await (async () => {
  await page.goto(`${base}#craft-5065`); await page.waitForSelector('#craft-progress');
  return await page.inputValue('#craft-qty') === '1' && (await page.textContent('.craft-sum h3')).includes('秘銀錠');
})());
// 限時採集點倒數：特級治療劑 (4554) 要薩維奈槲寄生，採集點艾歐澤亞時間 17:00 出現、每次 3 小時。
// One Eorzea day is 70 real minutes, so a multiple of 4,200,000 ms is Eorzea 00:00; one Eorzea minute is 35/12 s.
const ET_DAY = 4200000;
const etAt = (h, m) => Math.ceil(Date.UTC(2026, 11, 25) / ET_DAY) * ET_DAY + (h * 60 + m) * 35000 / 12;
const tctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Taipei' });
await tctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
await tctx.route('https://universalis.app/**', (route) => route.fulfill({ json: { items: {} } }));
async function openAt(t, hash = 'craft-4554') {
  const p = await tctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.clock.install({ time: t });
  await p.goto(`${base}#${hash}`);
  await p.waitForSelector('#craft-progress');
  return p;
}
let tp = await openAt(etAt(18, 0));
let timer = tp.locator('.craft-list tr', { hasText: '薩維奈槲寄生' }).locator('.gtimer');
check('出現中：顯示還剩多久（艾歐澤亞 18:00，還有 2 小時 = 現實 5 分 50 秒）', (await timer.textContent()) === '現在能採，還剩 5 分 50 秒');
check('出現中的倒數有醒目樣式', await timer.evaluate((el) => el.classList.contains('open')));
const mist = tp.locator('.craft-list tr', { hasText: '薩維奈槲寄生' }).locator('[data-have]');
await mist.click();
await tp.keyboard.type('1');
const sameNode = await timer.evaluate((el) => { window.timerNode = el; return true; });
await tp.clock.runFor(1000);
check('每秒更新倒數', (await timer.textContent()) === '現在能採，還剩 5 分 49 秒');
check('倒數更新不重繪清單、焦點和輸入中的數字都還在', sameNode && await timer.evaluate((el) => el === window.timerNode)
  && await tp.evaluate(() => document.activeElement?.dataset.have) === await mist.getAttribute('data-have') && await mist.inputValue() === '1');
tp = await openAt(etAt(16, 0));
timer = tp.locator('.craft-list tr', { hasText: '薩維奈槲寄生' }).locator('.gtimer');
const wait = await timer.textContent();
const appear = new Date(etAt(17, 0)).toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false });
check('還沒出現：顯示還要等多久和現實時間幾點出現', wait === `還要等 2 分 55 秒（約 ${appear} 出現）`);
await tp.click('[data-craft-copy="list"]');
const ttext = await tp.evaluate(() => navigator.clipboard.readText());
check('複製文字有出現時間和持續多久、沒有會過時的倒數', ttext.includes('艾歐澤亞時間 17:00 出現，每次 3 小時') && !ttext.includes('還要等'));
// 火之晶簇有 3 個限時採集點，現在出現的是第 3 個（19:00 起 3 小時）：3 個都要列出來，不能藏在「另有 1 個」裡。
tp = await openAt(etAt(20, 15), 'craft-1673g');
const cluster = tp.locator('.craft-list tr', { hasText: '火之晶簇' });
check('限時材料的 3 個採集點都列出，正在出現的那個看得到', await cluster.locator('.gtimer').count() === 3
  && await cluster.locator('.gtimer.open').count() === 1 && !(await cluster.textContent()).includes('另有'));
await tctx.close();

check('沒有 JS 錯誤', errors.length === 0);
await browser.close();
srv.close();
process.exit(failures ? 1 : 0);
