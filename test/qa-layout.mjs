/* Layout QA: geometric assertions across viewports. No eyeballs required.
   Run: node test/qa-layout.mjs */
import { chromium } from 'playwright';
import http from 'http';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(import.meta.dirname, '..');
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let p = req.url.split('?')[0];
  if (p === '/') p = '/index.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});
await new Promise(r => server.listen(4174, '127.0.0.1', r));

const browser = await chromium.launch();
let fails = 0;
const ok = (cond, msg) => {
  if (!cond) { fails++; console.log('FAIL:', msg); }
  else console.log('ok  :', msg);
};

const VIEWPORTS = [
  { w: 1440, h: 900, name: 'desktop' },
  { w: 1280, h: 800, name: 'laptop' },
  { w: 1024, h: 768, name: 'small-laptop' },
  { w: 820, h: 1180, name: 'tablet' },
  { w: 390, h: 844, name: 'phone' },
  { w: 320, h: 700, name: 'tiny' },
];

for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:4174/');
  await page.waitForTimeout(500);

  console.log(`\n=== ${vp.name} ${vp.w}x${vp.h} ===`);

  // title screen fits
  const titleFit = await page.evaluate(() => {
    const box = document.querySelector('.title-box').getBoundingClientRect();
    return { left: box.left >= 0, right: box.right <= innerWidth, top: box.top >= 0, bottom: box.bottom <= innerHeight + 1 };
  });
  ok(titleFit.left && titleFit.right, 'title box within horizontal bounds');
  ok(titleFit.top, 'title box top visible');

  // start run
  await page.click('#btn-play');
  await page.waitForTimeout(300);
  await page.evaluate(() => { JF.doMove('left'); });
  await page.waitForTimeout(250);

  // board geometry
  const geo = await page.evaluate(() => {
    const board = document.querySelector('#board').getBoundingClientRect();
    const frame = document.querySelector('#board-frame').getBoundingClientRect();
    const tiles = Array.from(document.querySelectorAll('.tile')).map(t => t.getBoundingClientRect());
    const inside = tiles.every(t => t.left >= frame.left - 1 && t.right <= frame.right + 1 && t.top >= frame.top - 1 && t.bottom <= frame.bottom + 1);
    const cells = document.querySelectorAll('.cell').length;
    return { boardW: board.width, tiles: tiles.length, inside, cells, frameW: frame.width };
  });
  ok(geo.cells === 16, '16 board cells');
  ok(geo.tiles >= 2, `tiles rendered (${geo.tiles})`);
  ok(geo.inside, 'all tiles inside board frame');
  ok(geo.boardW > 200, `board wide enough (${Math.round(geo.boardW)}px)`);

  // HUD cards do not overlap
  const hudOverlap = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.hud > *')).map(c => c.getBoundingClientRect());
    for (let i = 0; i < cards.length; i++)
      for (let j = i + 1; j < cards.length; j++) {
        const a = cards[i], b = cards[j];
        const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        const y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        if (x > 4 && y > 4) return true;
      }
    return false;
  });
  ok(!hudOverlap, 'no HUD card overlap');

  // nothing spills past the viewport horizontally
  const spill = await page.evaluate(() => {
    const bad = [];
    document.querySelectorAll('body *').forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return;
      if (r.right > innerWidth + 2 || r.left < -2) {
        if (!el.closest('#title-deco') && !el.classList.contains('confetto')) bad.push(el.className || el.tagName);
      }
    });
    return bad.slice(0, 5);
  });
  ok(spill.length === 0, `no horizontal spill (${spill.join(', ') || 'clean'})`);

  // fonts loaded
  const fonts = await page.evaluate(() => ({
    display: document.fonts.check('20px "Lilita One"'),
    body: document.fonts.check('16px "Nunito"'),
  }));
  ok(fonts.display, 'Lilita One loaded');
  ok(fonts.body, 'Nunito loaded');

  // tile styling applied
  const styled = await page.evaluate(() => {
    const t = document.querySelector('.tile');
    const bg = getComputedStyle(t).backgroundImage;
    const font = getComputedStyle(t).fontFamily;
    return { hasGradient: bg.includes('gradient'), display: font.includes('Lilita') };
  });
  ok(styled.hasGradient, 'tile has gradient background');
  ok(styled.display, 'tile uses display font');

  // rail renders slots
  const rail = await page.evaluate(() => ({
    jokers: document.querySelectorAll('#jokers .slot').length,
    items: document.querySelectorAll('#items .slot').length,
  }));
  ok(rail.jokers === 5 && rail.items === 2, 'rail shows 5 joker + 2 item slots');

  // shop screen geometry
  await page.evaluate(() => { JF.setScore(99999); JF.doMove('left'); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { const b = document.querySelector('#m-continue'); if (b) b.click(); });
  await page.waitForTimeout(400);
  const shopVis = await page.evaluate(() => document.querySelector('#screen-shop').classList.contains('active'));
  ok(shopVis, 'shop screen opens after clear');
  const shopGeo = await page.evaluate(() => {
    const cards = document.querySelectorAll('.shop-card').length;
    const nextBlind = document.querySelector('#shop-next-blind').textContent.includes('ANTE');
    const money = document.querySelector('#shop-money').textContent.startsWith('$');
    return { cards, nextBlind, money };
  });
  ok(shopGeo.cards >= 3, `shop cards rendered (${shopGeo.cards})`);
  ok(shopGeo.nextBlind, 'next blind preview shown');
  ok(shopGeo.money, 'shop money shown');

  const shopSpill = await page.evaluate(() => {
    let bad = 0;
    document.querySelectorAll('#screen-shop *').forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.width && (r.right > innerWidth + 2 || r.left < -2)) bad++;
    });
    return bad;
  });
  ok(shopSpill === 0, 'shop fits viewport');

  // next round works
  await page.click('#btn-next-round');
  await page.waitForTimeout(300);
  const ante2 = await page.evaluate(() => JF.state.ante === 2 && document.querySelector('#screen-game').classList.contains('active'));
  ok(ante2, 'next round starts at ante 2');

  ok(errors.length === 0, `no page errors (${errors.join('; ') || 'clean'})`);
  await ctx.close();
}

await browser.close();
server.close();
console.log(fails === 0 ? '\nALL LAYOUT CHECKS PASSED' : `\n${fails} CHECKS FAILED`);
process.exit(fails === 0 ? 0 : 1);