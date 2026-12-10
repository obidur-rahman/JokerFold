/* Jokerfold — main game: state, board rendering, rounds, shop, jokers, FX. */
'use strict';

/* ---------------------------------------------------------------- helpers */
const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
const fmt = n => Math.round(n).toLocaleString('en-US');

function el(tag, cls, html) {
  const d = document.createElement(tag);
  if (cls) d.className = cls;
  if (html != null) d.innerHTML = html;
  return d;
}

const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const SAVE_KEY = 'jokerfold.save.v1';
const BEST_KEY = 'jokerfold.best';
const WINS_KEY = 'jokerfold.wins';

/* ---------------------------------------------------------------- state */
let S = null;              // current run state (serializable)
let busy = false;          // input lock during move animation
let tileEls = new Map();   // tile id -> DOM element
let targeting = false;     // hammer mode
let undoSnap = null;       // pre-move snapshot for Rollback
let scoreShown = 0;        // animated score display value
let scoreAnim = null;

function hasJoker(id) { return S && S.jokers.indexOf(id) !== -1; }
function hasItem(id) { return S && S.items.indexOf(id) !== -1; }

function newRunState() {
  return {
    v: 1,
    ante: 1,
    totalScore: 0,
    money: START_MONEY,
    jokers: [],
    items: [],
    endless: false,
    phase: 'round',
    round: null,          // {target, movesLeft, movesTotal, score}
    board: Logic.emptyBoard(),
    nextId: 1,
    forcedSpawn: 0,
    shop: null,
    stats: { merges: 0, bestTile: 0, earned: 0, bought: 0, cleared: 0 },
  };
}

/* ---------------------------------------------------------------- save / load */
function save() {
  if (!S) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {}
}
function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
}
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.v !== 1 || !Array.isArray(data.board)) return null;
    return data;
  } catch (e) { return null; }
}
function getBest() { try { return parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0; } catch (e) { return 0; } }
function getWins() { try { return parseInt(localStorage.getItem(WINS_KEY) || '0', 10) || 0; } catch (e) { return 0; } }
function recordBest(score) {
  if (score > getBest()) { try { localStorage.setItem(BEST_KEY, String(Math.round(score))); } catch (e) {} }
}
function recordWin() { try { localStorage.setItem(WINS_KEY, String(getWins() + 1)); } catch (e) {} }

/* ---------------------------------------------------------------- joker hooks */
function spawnWeights() {
  const w = { p8: 0, p4: 0.1 };
  if (hasJoker('grocer')) w.p4 = 0.25;
  if (hasJoker('bigone')) w.p8 = 0.06;
  return w;
}
function moveMods() {
  let m = 0;
  if (hasJoker('steady')) m += 6;
  if (hasJoker('blade')) m -= 3;
  if (hasJoker('sharp')) m += 4;
  if (hasJoker('glass')) m -= 6;
  return m;
}
function flatMult() {
  let f = 0;
  if (hasJoker('blade')) f += 3;
  if (hasJoker('pepper')) f += 2;
  if (hasJoker('sharp')) f -= 1;
  if (hasJoker('hoard')) f += 0.5 * Math.floor(S.money / 5);
  return f;
}
function prodMult() {
  let p = 1;
  if (hasJoker('glass')) p *= 2.5;
  if (hasJoker('moon')) p *= 2;
  if (hasJoker('dragon')) p *= 3;
  return p;
}
function multNow() { return Math.max(0.5, (1 + flatMult()) * prodMult()); }
function comboSteps() {
  // returns a function: step for the i-th merge (0-based) in a move
  if (hasJoker('tutor')) return i => Math.min(1 + i, 4);
  return i => Math.min(1 + i * 0.5, 3);
}
function mergeIncome(value) {
  // money paid out by jokers for a merge of `value`
  let money = 0;
  const notes = [];
  if (hasJoker('coin') && value >= 16) { money += 1; }
  if (hasJoker('midas') && value >= 64) { money += 2; }
  if (hasJoker('stone')) { money += 1; notes.push('stone'); }
  return money;
}
function clearIncome() {
  const notes = [];
  let money = 0;
  if (hasJoker('piggy')) { money += 2; notes.push({ name: 'Piggy Bank', amt: 2 }); }
  if (hasJoker('crown')) { money += 4; notes.push({ name: 'Crown Jewel', amt: 4 }); }
  return { money, notes };
}

/* ---------------------------------------------------------------- screens */
function showScreen(name) {
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-' + name));
  document.body.dataset.screen = name;
}

/* ---------------------------------------------------------------- board rendering */
const boardEl = () => $('#board');
const tilesEl = () => $('#tiles');
const fxEl = () => $('#fx');

let metrics = { cell: 80, gap: 12, off: 0 };

function computeMetrics() {
  const b = boardEl();
  if (!b) return;
  const w = b.clientWidth;
  const gap = Math.max(8, Math.min(14, Math.round(w * 0.026)));
  const cell = Math.floor((w - gap * 3) / 4);
  const off = Math.max(0, (w - (cell * 4 + gap * 3)) / 2);
  metrics = { cell, gap, off };
  b.style.setProperty('--cell', cell + 'px');
  b.style.setProperty('--gap', gap + 'px');
  positionAllTiles(true);
}

function cellXY(pos) {
  const r = Math.floor(pos / 4), c = pos % 4;
  return { x: metrics.off + c * (metrics.cell + metrics.gap), y: metrics.off + r * (metrics.cell + metrics.gap) };
}

function positionTile(elm, pos, instant) {
  const { x, y } = cellXY(pos);
  if (instant) elm.classList.add('no-anim');
  elm.style.transform = `translate(${x}px, ${y}px)`;
  if (instant) {
    // force reflow then remove
    void elm.offsetWidth;
    elm.classList.remove('no-anim');
  }
}

function positionAllTiles(instant) {
  if (!S) return;
  for (const cell of S.board) {
    if (!cell) continue;
    const t = tileEls.get(cell.id);
    if (t) positionTile(t, cell.pos, instant);
  }
}

function tileHtml(v) {
  return `<span class="num">${v}</span>`;
}

function makeTileEl(cell) {
  const t = el('div', 'tile v' + Math.min(cell.v, 4096) + (cell.v > 4096 ? ' vhuge' : ''), tileHtml(cell.v));
  t.dataset.id = cell.id;
  t.dataset.v = cell.v;
  positionTile(t, cell.pos, true);
  tilesEl().appendChild(t);
  tileEls.set(cell.id, t);
  return t;
}

function renderBoard() {
  tilesEl().innerHTML = '';
  tileEls.clear();
  for (const cell of S.board) {
    if (cell) makeTileEl(cell);
  }
  computeMetrics();
}

/* ---------------------------------------------------------------- FX */
function floatText(text, x, y, cls) {
  const f = el('div', 'floaty ' + (cls || ''), text);
  f.style.left = x + 'px';
  f.style.top = y + 'px';
  fxEl().appendChild(f);
  const kill = () => f.remove();
  f.addEventListener('animationend', kill);
  setTimeout(kill, 1600);
}

function floatAtCell(text, pos, cls) {
  const { x, y } = cellXY(pos);
  floatText(text, x + metrics.cell / 2, y + metrics.cell / 2, cls);
}

function comboBanner(step) {
  const b = el('div', 'combo-banner', `COMBO &times;${step}`);
  fxEl().appendChild(b);
  setTimeout(() => b.remove(), 1100);
}

function shakeBoard() {
  if (reducedMotion) return;
  const f = $('#board-frame');
  f.classList.remove('shake');
  void f.offsetWidth;
  f.classList.add('shake');
  setTimeout(() => f.classList.remove('shake'), 350);
}

function nudgeBoard(dir) {
  if (reducedMotion) return;
  const f = $('#board-frame');
  f.classList.remove('nudge-up', 'nudge-down', 'nudge-left', 'nudge-right');
  void f.offsetWidth;
  f.classList.add('nudge-' + dir);
  setTimeout(() => f.classList.remove('nudge-' + dir), 200);
}

function confetti(count) {
  if (reducedMotion) return;
  const wrap = el('div', 'confetti-wrap');
  const colors = ['#ffd23f', '#ff4d6d', '#4f9cf9', '#57c96b', '#ff9d3b', '#f7f3e3'];
  for (let i = 0; i < (count || 70); i++) {
    const p = el('i', 'confetto');
    p.style.left = Math.random() * 100 + '%';
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = (Math.random() * 0.9) + 's';
    p.style.animationDuration = (1.6 + Math.random() * 1.4) + 's';
    p.style.transform = `rotate(${Math.random() * 360}deg)`;
    wrap.appendChild(p);
  }
  document.body.appendChild(wrap);
  setTimeout(() => wrap.remove(), 3600);
}

function toast(msg, cls) {
  const t = el('div', 'toast ' + (cls || ''), msg);
  $('#toasts').appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2200);
}

/* ---------------------------------------------------------------- HUD */
function animateScore() {
  const target = S.round ? S.round.score : 0;
  if (scoreAnim) cancelAnimationFrame(scoreAnim);
  const stepFn = () => {
    const diff = target - scoreShown;
    if (Math.abs(diff) < 1) {
      scoreShown = target;
      $('#score-val').textContent = fmt(scoreShown);
      scoreAnim = null;
      return;
    }
    scoreShown += Math.max(1, Math.ceil(Math.abs(diff) * 0.22)) * Math.sign(diff);
    $('#score-val').textContent = fmt(scoreShown);
    scoreAnim = requestAnimationFrame(stepFn);
  };
  if (reducedMotion) { scoreShown = target; $('#score-val').textContent = fmt(target); return; }
  scoreAnim = requestAnimationFrame(stepFn);
}

function updateHUD() {
  const blind = targetFor(S.ante);
  $('#hud-ante').textContent = 'ANTE ' + S.ante;
  $('#hud-blind').textContent = blind.name;
  $('#score-target').textContent = fmt(S.round.target);
  $('#moves-val').textContent = S.round.movesLeft;
  $('#money-val').textContent = '$' + fmt(S.money);
  const mult = multNow();
  const mEl = $('#mult-val');
  mEl.textContent = '×' + (Math.round(mult * 100) / 100);
  mEl.classList.toggle('hot', mult > 1);
  const pct = Math.min(100, (S.round.score / S.round.target) * 100);
  const bar = $('#bar-fill');
  bar.style.width = pct + '%';
  bar.classList.toggle('close', pct >= 80);
  $('#moves-val').parentElement.classList.toggle('low', S.round.movesLeft <= 5);
  animateScore();
  renderRail();
}

/* ---------------------------------------------------------------- rail (jokers + items) */
function renderRail() {
  const jw = $('#jokers');
  jw.innerHTML = '';
  for (let i = 0; i < JOKER_SLOTS; i++) {
    const id = S.jokers[i];
    if (!id) { jw.appendChild(el('div', 'slot empty', '<span>+</span>')); continue; }
    const j = jokerById(id);
    const card = el('div', `slot joker r-${j.rarity}`, jokerPortrait(j) + `<b>${j.name}</b>`);
    card.title = `${j.name} — ${j.desc}`;
    jw.appendChild(card);
  }
  const iw = $('#items');
  iw.innerHTML = '';
  for (let i = 0; i < ITEM_SLOTS; i++) {
    const id = S.items[i];
    if (!id) { iw.appendChild(el('div', 'slot empty', '<span>+</span>')); continue; }
    const c = CONSUMABLES[id];
    const card = el('button', `slot item r-use`, jokerPortrait(c) + `<b>${c.name}</b>`);
    card.title = `${c.name} — ${c.desc} (key ${i + 1})`;
    card.addEventListener('click', () => useItem(i));
    iw.appendChild(card);
  }
}

function jokerPortrait(j) {
  return `<span class="portrait" style="--hue:${j.hue}">${glyphSvg(j.glyph)}</span>`;
}

/* ---------------------------------------------------------------- rounds */
function startRound() {
  const blind = targetFor(S.ante);
  const moves = Math.max(10, blind.moves + moveMods());
  S.round = { target: blind.target, movesLeft: moves, movesTotal: moves, score: 0 };
  S.phase = 'round';
  S.shop = null;
  S.board = Logic.emptyBoard();
  spawnTile();
  spawnTile();
  scoreShown = 0;
  undoSnap = null;
  targeting = false;
  boardEl().classList.remove('targeting');
  showScreen('game');
  renderBoard();
  updateHUD();
  save();
}

function spawnTile(force) {
  const f = force || S.forcedSpawn || 0;
  const cell = Logic.addRandom(S.board, Math.random, spawnWeights(), f);
  S.nextId = Logic.currentId();
  if (cell) {
    S.forcedSpawn = 0;
    const t = makeTileEl(cell);
    t.classList.add('spawn');
    Sound.spawn();
  }
  return cell;
}

function doMove(dir) {
  if (busy || !S || S.phase !== 'round' || S.over) return;
  Sound.unlock();
  const res = Logic.move(S.board, dir);
  if (!res.moved) { nudgeBoard(dir); Sound.error(); return; }

  busy = true;
  // snapshot for Rollback (pre-move state)
  undoSnap = {
    board: Logic.cloneBoard(S.board),
    score: S.round.score,
    totalScore: S.totalScore,
    movesLeft: S.round.movesLeft,
    money: S.money,
    merges: S.stats.merges,
  };

  // refund check (Chronomancer)
  let refund = false;
  if (hasJoker('chrono') && Math.random() < 0.12) refund = true;
  if (!refund) S.round.movesLeft--;

  S.board = res.board;
  Logic.resetId(S.nextId);

  // animate slides
  for (const m of res.moves) {
    const t = tileEls.get(m.id);
    if (t) positionTile(t, m.to, false);
  }
  Sound.slide();

  const finish = () => {
    // apply merges
    const step = comboSteps();
    const sorted = res.merges.slice().sort((a, b) => a.value - b.value);
    let gained = 0;
    const mult = multNow();
    sorted.forEach((mg, i) => {
      const absorbed = tileEls.get(mg.absorbedId);
      if (absorbed) { absorbed.remove(); tileEls.delete(mg.absorbedId); }
      const survivor = tileEls.get(mg.survivorId);
      if (survivor) {
        survivor.className = 'tile v' + Math.min(mg.value, 4096) + (mg.value > 4096 ? ' vhuge' : '');
        survivor.dataset.v = mg.value;
        survivor.innerHTML = tileHtml(mg.value);
        survivor.classList.remove('pop');
        void survivor.offsetWidth;
        survivor.classList.add('pop');
      }
      const cellScore = Math.round(mg.value * mult * step(i));
      gained += cellScore;
      Sound.merge(i, mg.value);
      floatAtCell('+' + fmt(cellScore), mg.to, 'score-float');
      const income = mergeIncome(mg.value);
      if (income > 0) {
        S.money += income;
        S.stats.earned += income;
        setTimeout(() => floatAtCell('+$' + income, mg.to, 'money-float'), 120);
      }
      if (mg.value >= 256) shakeBoard();
    });

    if (sorted.length >= 2) {
      comboBanner(step(sorted.length - 1));
      Sound.combo(sorted.length);
    }

    if (gained > 0) {
      S.round.score += gained;
      S.totalScore += gained;
      S.stats.merges += sorted.length;
    }
    const mt = Logic.maxTile(S.board);
    if (mt > S.stats.bestTile) S.stats.bestTile = mt;

    // spawn
    spawnTile();

    if (refund) {
      floatText('FREE MOVE!', metrics.cell * 2, -6, 'free-float');
      Sound.item();
    }

    updateHUD();
    busy = false;
    save();
    checkEnd();
  };

  setTimeout(finish, reducedMotion ? 0 : 110);
}

function checkEnd() {
  if (!S || S.phase !== 'round') return;
  if (S.round.score >= S.round.target) { roundCleared(); return; }
  if (S.round.movesLeft <= 0) { gameOver('You ran out of moves.'); return; }
  if (Logic.isLocked(S.board)) { gameOver('The board locked up.'); return; }
}

/* ---------------------------------------------------------------- round clear */
function roundCleared() {
  S.phase = 'shop';
  S.stats.cleared = Math.max(S.stats.cleared, S.ante);
  const base = 3 + S.ante;
  const movesBonus = Math.floor(S.round.movesLeft / 3);
  const jc = clearIncome();
  const total = base + movesBonus + jc.money;
  S.money += total;
  S.stats.earned += total;
  recordBest(S.totalScore);
  Sound.clear();
  confetti(50);
  updateHUD();

  const isFinal = S.ante >= BLINDS.length && !S.endless;
  const lines = [`<div class="reward-line"><span>Blind bounty</span><b>$${base}</b></div>`,
    `<div class="reward-line"><span>Moves left &times;3</span><b>$${movesBonus}</b></div>`];
  jc.notes.forEach(n => lines.push(`<div class="reward-line"><span>${n.name}</span><b>$${n.amt}</b></div>`));

  const m = modal(`
    <div class="modal-band green">BLIND CLEARED</div>
    <h2>${targetFor(S.ante).name} falls</h2>
    <p class="modal-sub">Score <b>${fmt(S.round.score)}</b> against a target of ${fmt(S.round.target)}.</p>
    <div class="rewards">${lines.join('')}
      <div class="reward-line total"><span>Total</span><b>+$${total}</b></div>
    </div>
    <div class="modal-actions">
      <button class="btn primary big" id="m-continue">${isFinal ? 'Claim victory' : 'To the shop'} &rarr;</button>
    </div>
  `);
  $('#m-continue', m).addEventListener('click', () => {
    Sound.click();
    closeModal();
    if (isFinal) victory();
    else openShop();
  });
  save();
}

function victory() {
  recordWin();
  recordBest(S.totalScore);
  Sound.victory();
  confetti(120);
  clearSave();
  const m = modal(`
    <div class="modal-band gold">VICTORY</div>
    <h2>All eight blinds fell</h2>
    <p class="modal-sub">Jokerfold is beaten. The deck bows to you.</p>
    ${runStatsHtml()}
    <div class="modal-actions">
      <button class="btn primary big" id="m-endless">Keep running (Endless)</button>
      <button class="btn" id="m-new">New Run</button>
      <button class="btn ghost" id="m-title">Title</button>
    </div>
  `);
  $('#m-endless', m).addEventListener('click', () => {
    Sound.click(); closeModal();
    S.endless = true;
    openShop();
  });
  $('#m-new', m).addEventListener('click', () => { Sound.click(); closeModal(); startRun(); });
  $('#m-title', m).addEventListener('click', () => { Sound.click(); closeModal(); toTitle(); });
}

function gameOver(reason) {
  S.over = true;
  S.phase = 'over';
  recordBest(S.totalScore);
  clearSave();
  Sound.gameover();
  const m = modal(`
    <div class="modal-band red">RUN OVER</div>
    <h2>${reason}</h2>
    <p class="modal-sub">The blind stood at <b>${fmt(S.round.target)}</b> — you scored <b>${fmt(S.round.score)}</b>.</p>
    ${runStatsHtml()}
    <div class="modal-actions">
      <button class="btn primary big" id="m-new">Run it back</button>
      <button class="btn ghost" id="m-title">Title</button>
    </div>
  `);
  $('#m-new', m).addEventListener('click', () => { Sound.click(); closeModal(); startRun(); });
  $('#m-title', m).addEventListener('click', () => { Sound.click(); closeModal(); toTitle(); });
}

function runStatsHtml() {
  const st = S.stats;
  return `<div class="run-stats">
    <div><span>Antes cleared</span><b>${st.cleared}</b></div>
    <div><span>Run score</span><b>${fmt(S.totalScore)}</b></div>
    <div><span>Best tile</span><b class="tile-word">${st.bestTile || '—'}</b></div>
    <div><span>Merges</span><b>${fmt(st.merges)}</b></div>
    <div><span>Gold earned</span><b>$${fmt(st.earned)}</b></div>
    <div><span>Jokers bought</span><b>${st.bought}</b></div>
  </div>`;
}

/* ---------------------------------------------------------------- shop */
function rarityWeight(ante) {
  return {
    common: Math.max(24, 70 - ante * 6),
    uncommon: 26 + ante * 2,
    rare: 5 + ante * 1.5,
  };
}

function pickJokerOffers() {
  const owned = new Set(S.jokers);
  const pool = JOKERS.filter(j => !owned.has(j.id));
  const w = rarityWeight(S.ante);
  const picks = [];
  const remaining = pool.slice();
  const want = Math.min(3, remaining.length);
  for (let n = 0; n < want; n++) {
    const total = remaining.reduce((a, j) => a + w[j.rarity], 0);
    let r = Math.random() * total;
    let idx = 0;
    for (let i = 0; i < remaining.length; i++) {
      r -= w[remaining[i].rarity];
      if (r <= 0) { idx = i; break; }
    }
    picks.push(remaining.splice(idx, 1)[0]);
  }
  return picks.map(j => j.id);
}

function pickItemOffers() {
  const ids = Object.keys(CONSUMABLES);
  const n = 1 + (Math.random() < 0.5 ? 1 : 0);
  const picks = [];
  const pool = ids.slice();
  for (let i = 0; i < n && pool.length; i++) {
    picks.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }
  return picks;
}

function openShop() {
  S.phase = 'shop';
  S.pendingAnte = S.ante + 1;
  if (!S.shop) {
    S.shop = { jokers: pickJokerOffers(), items: pickItemOffers(), rerollCost: 2 };
  }
  showScreen('shop');
  renderShop();
  save();
}

function renderShop() {
  const pa = S.pendingAnte != null ? S.pendingAnte : S.ante + 1;
  const upcoming = targetFor(pa);
  $('#shop-next-blind').innerHTML =
    `<span class="nb-ante">NEXT &middot; ANTE ${pa}</span>
     <span class="nb-name">${upcoming.name}</span>
     <span class="nb-stats">Target <b>${fmt(upcoming.target)}</b> &middot; ${Math.max(10, upcoming.moves + moveMods())} moves</span>`;
  $('#shop-money').textContent = '$' + fmt(S.money);

  // joker offers
  const jw = $('#shop-jokers');
  jw.innerHTML = '';
  if (!S.shop.jokers.length) jw.appendChild(el('div', 'shop-empty', 'Sold out — no jokers left in the deck.'));
  S.shop.jokers.forEach((id, i) => {
    const j = jokerById(id);
    const owned = S.jokers.includes(id);
    const card = el('button', `shop-card joker r-${j.rarity}` + (owned ? ' owned' : ''));
    card.innerHTML = `
      ${jokerPortrait(j)}
      <span class="sc-name">${j.name}</span>
      <span class="sc-rarity">${RARITY[j.rarity].name}</span>
      <span class="sc-desc">${j.desc}</span>
      <span class="sc-cost ${owned ? '' : (S.money >= j.cost ? 'can' : 'cant')}">${owned ? 'Owned' : '$' + j.cost}</span>`;
    card.addEventListener('click', () => buyJoker(i));
    jw.appendChild(card);
  });

  // item offers
  const iw = $('#shop-items');
  iw.innerHTML = '';
  S.shop.items.forEach((id, i) => {
    const c = CONSUMABLES[id];
    const card = el('button', 'shop-card item-card');
    card.innerHTML = `
      ${jokerPortrait(c)}
      <span class="sc-name">${c.name}</span>
      <span class="sc-rarity">Consumable</span>
      <span class="sc-desc">${c.desc}</span>
      <span class="sc-cost ${S.money >= c.cost ? 'can' : 'cant'}">$${c.cost}</span>`;
    card.addEventListener('click', () => buyItem(i));
    iw.appendChild(card);
  });

  // reroll
  const rr = $('#btn-reroll');
  rr.innerHTML = `Reroll <b>$${S.shop.rerollCost}</b>`;
  rr.disabled = S.money < S.shop.rerollCost;

  // owned (sellable)
  const ow = $('#shop-owned');
  ow.innerHTML = '';
  if (!S.jokers.length && !S.items.length) {
    ow.appendChild(el('div', 'shop-empty', 'Your pockets are empty. Buy something.'));
  }
  S.jokers.forEach((id, i) => {
    const j = jokerById(id);
    const sell = Math.ceil(j.cost / 2);
    const card = el('button', 'shop-card mini joker r-' + j.rarity);
    card.innerHTML = `${jokerPortrait(j)}<span class="sc-name">${j.name}</span><span class="sc-cost can">Sell $${sell}</span>`;
    card.title = j.desc;
    card.addEventListener('click', () => sellJoker(i));
    ow.appendChild(card);
  });
  S.items.forEach((id, i) => {
    const c = CONSUMABLES[id];
    const card = el('button', 'shop-card mini');
    card.innerHTML = `${jokerPortrait(c)}<span class="sc-name">${c.name}</span><span class="sc-cost can">Sell $1</span>`;
    card.addEventListener('click', () => sellItem(i));
    ow.appendChild(card);
  });
}

function buyJoker(i) {
  const id = S.shop.jokers[i];
  const j = jokerById(id);
  if (S.jokers.includes(id)) { Sound.error(); toast('Already in your deck.'); return; }
  if (S.jokers.length >= JOKER_SLOTS) { Sound.error(); toast('Joker slots full — sell one first.'); return; }
  if (S.money < j.cost) { Sound.error(); toast('Not enough gold.'); return; }
  S.money -= j.cost;
  S.jokers.push(id);
  S.stats.bought++;
  S.shop.jokers.splice(i, 1);
  Sound.buy();
  toast(`${j.name} joins the deck!`, 'good');
  renderShop();
  save();
}

function buyItem(i) {
  const id = S.shop.items[i];
  const c = CONSUMABLES[id];
  if (S.items.length >= ITEM_SLOTS) { Sound.error(); toast('Item slots full — use or sell one first.'); return; }
  if (S.money < c.cost) { Sound.error(); toast('Not enough gold.'); return; }
  S.money -= c.cost;
  S.items.push(id);
  S.shop.items.splice(i, 1);
  Sound.buy();
  toast(`${c.name} tucked away.`, 'good');
  renderShop();
  save();
}

function sellJoker(i) {
  const id = S.jokers[i];
  const j = jokerById(id);
  const sell = Math.ceil(j.cost / 2);
  S.money += sell;
  S.stats.earned += sell;
  S.jokers.splice(i, 1);
  Sound.sell();
  toast(`Sold ${j.name} for $${sell}.`);
  renderShop();
  save();
}

function sellItem(i) {
  const id = S.items[i];
  const c = CONSUMABLES[id];
  S.money += 1;
  S.items.splice(i, 1);
  Sound.sell();
  toast(`Sold ${c.name} for $1.`);
  renderShop();
  save();
}

function reroll() {
  if (S.money < S.shop.rerollCost) { Sound.error(); toast('Not enough gold.'); return; }
  S.money -= S.shop.rerollCost;
  S.shop.rerollCost++;
  S.shop.jokers = pickJokerOffers();
  S.shop.items = pickItemOffers();
  Sound.click();
  renderShop();
  save();
}

function nextRound() {
  Sound.click();
  S.ante = S.pendingAnte != null ? S.pendingAnte : S.ante + 1;
  S.pendingAnte = null;
  S.shop = null;
  S.round = null;
  startRound();
}

/* ---------------------------------------------------------------- items */
function useItem(slot) {
  if (!S || S.phase !== 'round') { toast('Items work inside a round.'); return; }
  const id = S.items[slot];
  if (!id) return;
  if (id === 'rollback') {
    if (!undoSnap) { Sound.error(); toast('Nothing to rewind yet.'); return; }
    S.items.splice(slot, 1);
    S.board = undoSnap.board;
    S.round.score = undoSnap.score;
    S.totalScore = undoSnap.totalScore;
    S.round.movesLeft = undoSnap.movesLeft;
    S.money = undoSnap.money;
    S.stats.merges = undoSnap.merges;
    undoSnap = null;
    scoreShown = S.round.score;
    Sound.item();
    renderBoard();
    updateHUD();
    toast('Time rewinds one move.', 'good');
    save();
    return;
  }
  if (id === 'hammer') {
    if (targeting) { cancelTargeting(); return; }
    targeting = true;
    boardEl().classList.add('targeting');
    toast('Click a tile to smash it. Esc to cancel.');
    return;
  }
  if (id === 'die') {
    S.items.splice(slot, 1);
    S.forcedSpawn = 8;
    Sound.item();
    toast('Next tile will be an 8.', 'good');
    renderRail();
    save();
    return;
  }
}

function cancelTargeting() {
  targeting = false;
  boardEl().classList.remove('targeting');
}

function smashTile(pos) {
  const cell = S.board[pos];
  if (!cell) return;
  // find and consume the hammer
  const slot = S.items.indexOf('hammer');
  if (slot === -1) return;
  S.items.splice(slot, 1);
  S.board[pos] = null;
  const t = tileEls.get(cell.id);
  if (t) {
    t.classList.add('smash');
    const elm = t;
    setTimeout(() => elm.remove(), 250);
    tileEls.delete(cell.id);
  }
  cancelTargeting();
  Sound.smash();
  shakeBoard();
  renderRail();
  save();
}

/* ---------------------------------------------------------------- modals */
let modalOpen = null;
function modal(html, opts) {
  closeModal();
  const overlay = el('div', 'modal-overlay');
  if (opts && opts.closable) overlay.dataset.closable = '1';
  overlay.appendChild(el('div', 'modal-panel', html));
  overlay.addEventListener('click', e => {
    if (e.target === overlay && overlay.dataset.closable) { closeModal(); Sound.click(); }
  });
  document.body.appendChild(overlay);
  modalOpen = overlay;
  requestAnimationFrame(() => overlay.classList.add('show'));
  return overlay;
}
function closeModal() {
  if (modalOpen) { modalOpen.remove(); modalOpen = null; }
}

function helpModal() {
  const m = modal(`
    <div class="modal-band">HOW TO PLAY</div>
    <h2>Slide. Merge. Survive eight blinds.</h2>
    <div class="help-grid">
      <div class="help-block">
        <h3>The run</h3>
        <p>Each ante is a <b>blind</b>: reach its <b>target score</b> before your <b>moves</b> run out and before the board locks. Clear it, hit the shop, push deeper. Fall at ante 8 and the run is over.</p>
      </div>
      <div class="help-block">
        <h3>Moving</h3>
        <p><b>Arrow keys</b> or <b>WASD</b> (or swipe). Every slide that changes the board costs one move. Merging two equal tiles scores the new tile's value.</p>
      </div>
      <div class="help-block">
        <h3>Combos</h3>
        <p>Several merges in one slide stack a combo: <b>&times;1, &times;1.5, &times;2, &times;2.5, &times;3</b> max. Plan slides that cascade.</p>
      </div>
      <div class="help-block">
        <h3>Jokers &amp; gold</h3>
        <p>Bounty gold after each blind buys <b>jokers</b> (passive power, 5 slots) and <b>consumables</b> (2 slots, keys <b>1</b>/<b>2</b>). Sell unwanted cards for half price. Reroll the shop for a small fee.</p>
      </div>
      <div class="help-block">
        <h3>Mult</h3>
        <p>Your score chip shows live <b>Mult</b>. Jokers raise it flat (+Mult) or multiplicatively (&times;Mult). Dragon's Hoard pays you for staying rich.</p>
      </div>
      <div class="help-block">
        <h3>Keys</h3>
        <p><b>1 / 2</b> use items &middot; <b>M</b> mute &middot; <b>Esc</b> close or cancel.</p>
      </div>
    </div>
    <div class="modal-actions"><button class="btn primary big" id="m-ok">Shuffle up</button></div>
  `, { closable: true });
  $('#m-ok', m).addEventListener('click', () => { Sound.click(); closeModal(); });
}

function menuModal() {
  const m = modal(`
    <div class="modal-band">PAUSED</div>
    <h2>Take a breath</h2>
    <div class="modal-actions col">
      <button class="btn primary big" id="m-resume">Resume</button>
      <button class="btn" id="m-help2">How to play</button>
      <button class="btn danger" id="m-abandon">Abandon run</button>
    </div>
  `, { closable: true });
  $('#m-resume', m).addEventListener('click', () => { Sound.click(); closeModal(); });
  $('#m-help2', m).addEventListener('click', () => { Sound.click(); helpModal(); });
  $('#m-abandon', m).addEventListener('click', () => {
    Sound.click(); closeModal();
    clearSave(); S = null; toTitle();
    toast('Run abandoned.');
  });
}

/* ---------------------------------------------------------------- title */
function toTitle() {
  showScreen('title');
  $('#best-val').textContent = fmt(getBest());
  $('#wins-val').textContent = fmt(getWins());
  const saveData = loadSave();
  const btn = $('#btn-continue');
  if (saveData && !saveData.over) {
    btn.disabled = false;
    btn.innerHTML = `Continue &mdash; Ante ${saveData.ante}`;
  } else {
    btn.disabled = true;
    btn.innerHTML = 'Continue';
  }
  decoTitle();
}

function decoTitle() {
  const wrap = $('#title-deco');
  wrap.innerHTML = '';
  const vals = [2, 4, 8, 16, 32, 64, 128, 256, 512];
  const spots = [
    { x: 6, y: 12, s: 0.9, d: 0 }, { x: 88, y: 10, s: 1.1, d: 0.7 },
    { x: 12, y: 74, s: 1.05, d: 1.3 }, { x: 84, y: 70, s: 0.85, d: 0.4 },
    { x: 46, y: 88, s: 0.8, d: 1.8 }, { x: 70, y: 30, s: 0.6, d: 2.2 },
    { x: 26, y: 34, s: 0.55, d: 1.0 },
  ];
  spots.forEach((sp, i) => {
    const v = vals[(i * 3 + 1) % vals.length];
    const t = el('div', 'deco-tile v' + v, `<span class="num">${v}</span>`);
    t.style.left = sp.x + '%';
    t.style.top = sp.y + '%';
    t.style.animationDelay = sp.d + 's';
    t.style.setProperty('--s', sp.s);
    wrap.appendChild(t);
  });
}

/* ---------------------------------------------------------------- run control */
function startRun() {
  S = newRunState();
  Logic.resetId(1);
  startRound();
}

function continueRun() {
  const data = loadSave();
  if (!data || data.over) { startRun(); return; }
  S = data;
  Logic.resetId(S.nextId || 1);
  if (S.phase === 'shop') {
    if (!S.shop) S.shop = { jokers: pickJokerOffers(), items: pickItemOffers(), rerollCost: 2 };
    showScreen('shop');
    renderShop();
  } else {
    showScreen('game');
    renderBoard();
    scoreShown = S.round ? S.round.score : 0;
    updateHUD();
  }
}

/* ---------------------------------------------------------------- input */
function bindInput() {
  window.addEventListener('keydown', e => {
    const k = e.key;
    if (k === 'm' || k === 'M') { updateMuteBtn(Sound.toggleMute()); return; }
    if (modalOpen) {
      if (k === 'Escape' && modalOpen.dataset.closable) { closeModal(); Sound.click(); }
      if (k === 'Enter') {
        const primary = $('.modal-panel .btn.primary');
        if (primary) primary.click();
      }
      return;
    }
    if (!S) return;
    let dir = null;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') dir = 'left';
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') dir = 'right';
    else if (k === 'ArrowUp' || k === 'w' || k === 'W') dir = 'up';
    else if (k === 'ArrowDown' || k === 's' || k === 'S') dir = 'down';
    if (dir) {
      e.preventDefault();
      if (targeting) cancelTargeting();
      doMove(dir);
      return;
    }
    if (k === '1') { useItem(0); return; }
    if (k === '2') { useItem(1); return; }
    if (k === 'Escape' && targeting) cancelTargeting();
  });

  // touch / swipe on board
  const b = boardEl();
  let tx = 0, ty = 0, tracking = false;
  b.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) return;
    tx = e.touches[0].clientX; ty = e.touches[0].clientY; tracking = true;
    Sound.unlock();
  }, { passive: true });
  b.addEventListener('touchend', e => {
    if (!tracking) return;
    tracking = false;
    const dx = e.changedTouches[0].clientX - tx;
    const dy = e.changedTouches[0].clientY - ty;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) doMove(dx > 0 ? 'right' : 'left');
    else doMove(dy > 0 ? 'down' : 'up');
  }, { passive: true });

  // tile clicks (hammer targeting)
  tilesEl().addEventListener('click', e => {
    const t = e.target.closest('.tile');
    if (!t || !S) return;
    if (targeting) {
      const pos = S.board.findIndex(c => c && String(c.id) === t.dataset.id);
      if (pos !== -1) smashTile(pos);
    }
  });
}

function updateMuteBtn(muted) {
  $$('.mute-btn').forEach(b => {
    b.classList.toggle('muted', muted);
    b.setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
    b.title = muted ? 'Unmute (M)' : 'Mute (M)';
  });
}

/* ---------------------------------------------------------------- boot */
function boot() {
  // static board cells
  const cells = el('div', 'cells');
  for (let i = 0; i < 16; i++) cells.appendChild(el('div', 'cell'));
  boardEl().prepend(cells);

  // buttons
  $('#btn-play').addEventListener('click', () => { Sound.unlock(); Sound.click(); startRun(); });
  $('#btn-continue').addEventListener('click', () => { Sound.unlock(); Sound.click(); continueRun(); });
  $('#btn-help-title').addEventListener('click', () => { Sound.unlock(); Sound.click(); helpModal(); });
  $('#btn-help').addEventListener('click', () => { Sound.click(); helpModal(); });
  $('#btn-menu').addEventListener('click', () => { Sound.click(); menuModal(); });
  $$('.mute-btn').forEach(b => b.addEventListener('click', () => { Sound.unlock(); updateMuteBtn(Sound.toggleMute()); }));
  $('#btn-reroll').addEventListener('click', reroll);
  $('#btn-next-round').addEventListener('click', () => {
    // pendingAnte handling: shop is for the blind AFTER the one just cleared
    nextRound();
  });

  window.addEventListener('resize', computeMetrics);
  if (window.ResizeObserver) new ResizeObserver(computeMetrics).observe(boardEl());

  bindInput();
  updateMuteBtn(Sound.muted);
  toTitle();
}

document.addEventListener('DOMContentLoaded', boot);

/* expose for QA/testing */
window.JF = {
  get state() { return S; },
  startRun, doMove, openShop, startRound,
  giveJoker(id) { if (S && !S.jokers.includes(id)) S.jokers.push(id); },
  giveMoney(n) { if (S) { S.money += n; updateHUD(); if (S.phase === 'shop') renderShop(); } },
  setScore(n) { if (S && S.round) { S.round.score = n; S.totalScore += n; updateHUD(); } },
};