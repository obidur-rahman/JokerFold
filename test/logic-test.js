/* Node test for js/logic.js — run: node test/logic-test.js */
'use strict';
const assert = require('assert');
const L = require('../js/logic.js');

function boardFrom(rows) {
  // rows: 4x4 array of numbers, 0 = empty. Assigns ids.
  const b = L.emptyBoard();
  let id = 1;
  rows.forEach((row, r) => row.forEach((v, c) => {
    if (v) b[L.idx(r, c)] = { v, id: id++, pos: L.idx(r, c) };
  }));
  L.resetId(id);
  return b;
}
function values(b) {
  return b.map(c => (c ? c.v : 0));
}

// --- basic slide left ---
{
  const b = boardFrom([
    [2, 2, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ]);
  const res = L.move(b, 'left');
  assert.deepStrictEqual(values(res.board).slice(0, 4), [4, 0, 0, 0], 'merge left');
  assert.strictEqual(res.moved, true);
  assert.strictEqual(res.merges.length, 1);
  assert.strictEqual(res.merges[0].value, 4);
}

// --- no move possible ---
{
  const b = boardFrom([
    [2, 4, 8, 16],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ]);
  const res = L.move(b, 'left');
  assert.strictEqual(res.moved, false, 'already packed left = no move');
}

// --- slide right with gap ---
{
  const b = boardFrom([
    [2, 0, 0, 4],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ]);
  const res = L.move(b, 'right');
  const row = values(res.board).slice(0, 4);
  assert.deepStrictEqual(row, [0, 0, 2, 4], 'slide right keeps order');
}

// --- double merge in one line: [2,2,2,2] left -> [4,4,0,0] ---
{
  const b = boardFrom([[2, 2, 2, 2], [0,0,0,0], [0,0,0,0], [0,0,0,0]]);
  const res = L.move(b, 'left');
  assert.deepStrictEqual(values(res.board).slice(0, 4), [4, 4, 0, 0], 'two merges, no triple');
  assert.strictEqual(res.merges.length, 2);
}

// --- [4,2,2] left -> [4,4] (merge closest to wall first) ---
{
  const b = boardFrom([[4, 2, 2, 0], [0,0,0,0], [0,0,0,0], [0,0,0,0]]);
  const res = L.move(b, 'left');
  assert.deepStrictEqual(values(res.board).slice(0, 4), [4, 4, 0, 0], 'wall-side first');
}

// --- [2,2,4] left -> [4,4] chain prevented: 2+2=4 then 4 stays (merged tile cannot re-merge) ---
{
  const b = boardFrom([[2, 2, 4, 0], [0,0,0,0], [0,0,0,0], [0,0,0,0]]);
  const res = L.move(b, 'left');
  assert.deepStrictEqual(values(res.board).slice(0, 4), [4, 4, 0, 0], 'merged tile does not re-merge');
}

// --- up column ---
{
  const b = boardFrom([
    [0, 2, 0, 0],
    [0, 2, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ]);
  const res = L.move(b, 'up');
  assert.strictEqual(res.board[L.idx(0, 1)].v, 4, 'merge up');
  assert.strictEqual(res.board[L.idx(1, 1)], null, 'cell cleared');
}

// --- down column ---
{
  const b = boardFrom([
    [0, 0, 0, 0],
    [4, 0, 0, 0],
    [4, 0, 0, 0],
    [0, 0, 0, 0],
  ]);
  const res = L.move(b, 'down');
  assert.strictEqual(res.board[L.idx(3, 0)].v, 8, 'merge down');
}

// --- full board locked detection ---
{
  const b = boardFrom([
    [2, 4, 2, 4],
    [4, 2, 4, 2],
    [2, 4, 2, 4],
    [4, 2, 4, 2],
  ]);
  assert.strictEqual(L.isLocked(b), true, 'checkerboard locked');
  assert.strictEqual(L.maxTile(b), 4);
}

// --- spawn respects weights ---
{
  const b = L.emptyBoard();
  const rng = (() => { let s = 42; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  let twos = 0, fours = 0, eights = 0;
  for (let i = 0; i < 2000; i++) {
    const bb = L.emptyBoard();
    const cell = L.addRandom(bb, rng, { p8: 0.06, p4: 0.24 });
    if (cell.v === 2) twos++; else if (cell.v === 4) fours++; else eights++;
    L.resetId(1);
  }
  assert.ok(Math.abs(fours / 2000 - 0.24) < 0.04, 'p4 ~ 0.24, got ' + fours / 2000);
  assert.ok(Math.abs(eights / 2000 - 0.06) < 0.03, 'p8 ~ 0.06, got ' + eights / 2000);
  assert.ok(twos > 1300, 'rest are 2s');
}

// --- forced spawn ---
{
  const b = L.emptyBoard();
  const cell = L.addRandom(b, Math.random, {}, 8);
  assert.strictEqual(cell.v, 8, 'forced 8');
}

// --- move preserves tile count across merges ---
{
  const b = boardFrom([[2,2,4,4],[0,0,0,0],[0,0,0,0],[0,0,0,0]]);
  const res = L.move(b, 'left');
  assert.strictEqual(L.count(res.board), 2, '4 tiles -> 2 after two merges');
  // every move entry references a real original id
  const ids = new Set(b.filter(Boolean).map(c => c.id));
  for (const m of res.moves) assert.ok(ids.has(m.id), 'move id exists');
}

// --- merge animation data: absorbed slides onto survivor target ---
{
  const b = boardFrom([[0, 2, 2, 0], [0,0,0,0], [0,0,0,0], [0,0,0,0]]);
  const res = L.move(b, 'left');
  const m = res.merges[0];
  assert.strictEqual(m.to, L.idx(0, 0), 'merge target at wall');
  const slideTargets = res.moves.filter(x => x.merged).map(x => x.to);
  assert.ok(slideTargets.every(t => t === m.to), 'both sources slide to merge cell');
}

console.log('ALL LOGIC TESTS PASSED');