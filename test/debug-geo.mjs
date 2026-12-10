import { chromium } from 'playwright';
import http from 'http';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(import.meta.dirname, '..');
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
const server = http.createServer((req, res) => {
  let p = req.url.split('?')[0]; if (p === '/') p = '/index.html';
  const file = path.join(ROOT, p);
  if (!fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'text/plain' });
  res.end(fs.readFileSync(file));
});
await new Promise(r => server.listen(4175, '127.0.0.1', r));

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await page.goto('http://127.0.0.1:4175/');
await page.waitForTimeout(500);
await page.click('#btn-play');
await page.waitForTimeout(400);

const report = await page.evaluate(() => {
  const frame = document.querySelector('#board-frame').getBoundingClientRect();
  const board = document.querySelector('#board').getBoundingClientRect();
  const tiles = Array.from(document.querySelectorAll('.tile')).map(t => {
    const r = t.getBoundingClientRect();
    return { v: t.dataset.v, left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), transform: t.style.transform };
  });
  return {
    frame: { left: Math.round(frame.left), right: Math.round(frame.right), top: Math.round(frame.top), bottom: Math.round(frame.bottom), w: Math.round(frame.width) },
    board: { left: Math.round(board.left), right: Math.round(board.right), w: Math.round(board.width) },
    tiles,
    metrics: window.JF ? 'JF present' : 'no JF',
  };
});
console.log(JSON.stringify(report, null, 1));

// also check after a move settles fully (600ms)
await page.evaluate(() => JF.doMove('up'));
await page.waitForTimeout(600);
const after = await page.evaluate(() => {
  const frame = document.querySelector('#board-frame').getBoundingClientRect();
  return Array.from(document.querySelectorAll('.tile')).map(t => {
    const r = t.getBoundingClientRect();
    return { v: t.dataset.v, inside: r.left >= frame.left - 1 && r.right <= frame.right + 1 && r.top >= frame.top - 1 && r.bottom <= frame.bottom + 1, over: Math.round(Math.max(frame.left - r.left, r.right - frame.right, frame.top - r.top, r.bottom - frame.bottom)) };
  });
});
console.log('after move+600ms:', JSON.stringify(after));

await browser.close();
server.close();