/* Jokerfold — pure grid logic. No DOM. Testable in Node. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SIZE = 4;
  let idCounter = 1;

  function resetId(n) { idCounter = Math.max(idCounter, n || 1); }
  function nextId() { return idCounter++; }
  function currentId() { return idCounter; }

  function emptyBoard() { return new Array(SIZE * SIZE).fill(null); }
  function idx(r, c) { return r * SIZE + c; }

  function cloneBoard(b) {
    return b.map(c => (c ? { v: c.v, id: c.id, pos: c.pos } : null));
  }

  /* Lines of cell indices, ordered from the wall the tiles slide toward. */
  function linesFor(dir) {
    const lines = [];
    for (let i = 0; i < SIZE; i++) {
      const line = [];
      for (let j = 0; j < SIZE; j++) {
        let r, c;
        if (dir === 'left')  { r = i; c = j; }
        else if (dir === 'right') { r = i; c = SIZE - 1 - j; }
        else if (dir === 'up')    { r = j; c = i; }
        else                   { r = SIZE - 1 - j; c = i; }
        line.push(idx(r, c));
      }
      lines.push(line);
    }
    return lines;
  }

  /**
   * Apply a move. Board cells are {v, id, pos} or null.
   * Returns { board, moved, moves:[{id,from,to,merged}], merges:[{to,value,survivorId,absorbedId}] }
   * `moves` covers every tile that changed cell (absorbed tiles slide onto their target too).
   */
  function move(board, dir) {
    const out = emptyBoard();
    const moves = [];
    const merges = [];
    let moved = false;

    for (const line of linesFor(dir)) {
      const cells = line.map(i => board[i]);
      const outLine = [];
      let k = 0;
      while (k < cells.length) {
        const cell = cells[k];
        if (!cell) { k++; continue; }
        const next = cells[k + 1];
        if (next && next.v === cell.v) {
          outLine.push({ v: cell.v * 2, sources: [cell, next] });
          k += 2;
        } else {
          outLine.push({ v: cell.v, sources: [cell] });
          k += 1;
        }
      }
      for (let w = 0; w < outLine.length; w++) {
        const target = line[w];
        const entry = outLine[w];
        const merged = entry.sources.length === 2;
        for (const s of entry.sources) {
          moves.push({ id: s.id, from: s.pos, to: target, merged });
          if (s.pos !== target) moved = true;
        }
        out[target] = { v: entry.v, id: entry.sources[0].id, pos: target };
        if (merged) {
          merges.push({ to: target, value: entry.v, survivorId: entry.sources[0].id, absorbedId: entry.sources[1].id });
          moved = true;
        }
      }
    }
    return { board: out, moved, moves, merges };
  }

  /**
   * Spawn a tile on a random empty cell.
   * weights: {p8, p4} — p8 checked first, then p4; remainder is 2.
   * force: explicit value to spawn instead of rolling (clears after use).
   * Returns the new cell or null. Mutates board.
   */
  function addRandom(board, rng, weights, force) {
    const empties = [];
    for (let i = 0; i < 16; i++) if (!board[i]) empties.push(i);
    if (!empties.length) return null;
    const pos = empties[Math.floor(rng() * empties.length)];
    let v;
    if (force) v = force;
    else {
      const r = rng();
      const p8 = weights && weights.p8 ? weights.p8 : 0;
      const p4 = weights && typeof weights.p4 === 'number' ? weights.p4 : 0.1;
      if (r < p8) v = 8;
      else if (r < p8 + p4) v = 4;
      else v = 2;
    }
    board[pos] = { v, id: nextId(), pos };
    return board[pos];
  }

  function isLocked(board) {
    for (let i = 0; i < 16; i++) if (!board[i]) return false;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const v = board[idx(r, c)].v;
        if (c + 1 < SIZE && board[idx(r, c + 1)].v === v) return false;
        if (r + 1 < SIZE && board[idx(r + 1, c)].v === v) return false;
      }
    }
    return true;
  }

  function maxTile(board) {
    let m = 0;
    for (const c of board) if (c && c.v > m) m = c.v;
    return m;
  }

  function count(board) {
    let n = 0;
    for (const c of board) if (c) n++;
    return n;
  }

  return { SIZE, emptyBoard, idx, cloneBoard, linesFor, move, addRandom, isLocked, maxTile, count, resetId, nextId, currentId };
});