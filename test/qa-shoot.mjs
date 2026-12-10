/* QA shooter: exercises the whole game flow and screenshots every screen.
   Run: NODE_PATH="C:/Users/Ashfin/AppData/Roaming/npm/node_modules" node test/qa-shoot.mjs */
import { chromium } from 'playwright';
import http from 'http';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SHOTS = path.join(ROOT, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  let p = req.url.split('?')[0];
  if (p === '/') p = '/index.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});
await new Promise(r => server.listen(4173, '127.0.0.1', r));

const browser = await chromium.launch();
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

const shot = (name) => page.screenshot({ path: path.join(SHOTS, name + '.png') });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

await page.goto('http://127.0.0.1:4173/');
await sleep(700); // fonts settle
await shot('01-title');

// help modal from title
await page.click('#btn-help-title');
await sleep(350);
await shot('02-help');
await page.keyboard.press('Escape');
await sleep(250);

// start a run
await page.click('#btn-play');
await sleep(450);
await shot('03-game-start');

// play some moves
for (const k of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
  await page.keyboard.press(k);
  await sleep(180);
}
await shot('04-game-midplay');

// give jokers + money, verify rail renders
await page.evaluate(() => { JF.giveMoney(30); JF.giveJoker('dragon'); JF.giveJoker('tutor'); JF.giveJoker('midas'); });
await sleep(250);
await shot('05-game-jokers');

// force a round clear -> modal
await page.evaluate(() => JF.setScore(99999));
await page.keyboard.press('ArrowLeft');
await sleep(300);
await page.keyboard.press('ArrowUp'); // any move triggers checkEnd
await sleep(1200);
await shot('06-round-clear');

// to the shop
const contBtn = await page.$('#m-continue');
if (contBtn) { await contBtn.click(); }
await sleep(500);
await shot('07-shop');

// buy first joker offer if affordable
await page.evaluate(() => JF.giveMoney(50));
await sleep(150);
const card = await page.$('#shop-jokers .shop-card');
if (card) await card.click();
await sleep(300);
await shot('08-shop-bought');

// next round
await page.click('#btn-next-round');
await sleep(500);
await shot('09-game-ante2');

// game over: drain moves
await page.evaluate(() => { JF.state.round.movesLeft = 1; });
// make a valid move: find a direction that moves
const overShot = await page.evaluate(async () => {
  const dirs = ['left', 'up', 'right', 'down'];
  for (const d of dirs) { JF.doMove(d); await new Promise(r => setTimeout(r, 200)); if (window.JF.state.over) return true; }
  return false;
});
await sleep(700);
await shot('10-game-over');
console.log('game over reached:', overShot);

// title again (continue disabled after run over)
const titleBtn = await page.$('#m-title');
if (titleBtn) await titleBtn.click();
await sleep(400);
await shot('11-title-after');

// mobile pass
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const mpage = await mctx.newPage();
mpage.on('pageerror', e => errors.push('MOBILE PAGEERROR: ' + e.message));
await mpage.goto('http://127.0.0.1:4173/');
await sleep(600);
await mpage.screenshot({ path: path.join(SHOTS, '12-mobile-title.png') });
await mpage.click('#btn-play');
await sleep(400);
// swipe left
await mpage.touchscreen.tap(195, 400);
await mpage.evaluate(() => { JF.doMove('left'); JF.doMove('up'); });
await sleep(300);
await mpage.screenshot({ path: path.join(SHOTS, '13-mobile-game.png') });
// overflow check
const overflow = await mpage.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
console.log('mobile horizontal overflow px:', overflow);

// tablet width
const tctx = await browser.newContext({ viewport: { width: 820, height: 1180 } });
const tpage = await tctx.newPage();
await tpage.goto('http://127.0.0.1:4173/');
await sleep(500);
await tpage.click('#btn-play');
await sleep(400);
await tpage.screenshot({ path: path.join(SHOTS, '14-tablet-game.png') });

await browser.close();
server.close();

console.log('console errors:', errors.length ? errors : 'none');
console.log('shots written to', SHOTS);