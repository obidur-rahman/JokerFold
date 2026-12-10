/* Jokerfold — game data: blinds, jokers, consumables, SVG glyphs. */
'use strict';

const RARITY = {
  common:   { name: 'Common',   color: '#9fb3c8', glow: 'rgba(159,179,200,.35)' },
  uncommon: { name: 'Uncommon', color: '#4f9cf9', glow: 'rgba(79,156,249,.45)' },
  rare:     { name: 'Rare',     color: '#ff4d6d', glow: 'rgba(255,77,109,.5)'  },
};

/* Eight blinds. Beyond ante 8 the run continues endlessly (targetFor scales). */
const BLINDS = [
  { name: 'First Fold',   target: 150,   moves: 22 },
  { name: 'Warm Up',      target: 400,   moves: 24 },
  { name: 'Double Down',  target: 900,   moves: 26 },
  { name: 'Crossfire',    target: 1800,  moves: 28 },
  { name: 'The Gauntlet', target: 3500,  moves: 30 },
  { name: 'Molten Core',  target: 6500,  moves: 32 },
  { name: 'Nightfall',    target: 12000, moves: 34 },
  { name: 'Final Fold',   target: 22000, moves: 36 },
];

function targetFor(ante) {
  if (ante <= BLINDS.length) {
    const b = BLINDS[ante - 1];
    return { name: b.name, target: b.target, moves: b.moves };
  }
  const over = ante - BLINDS.length;
  const last = BLINDS[BLINDS.length - 1];
  const mult = Math.pow(1.85, over);
  return {
    name: 'Endless ' + over,
    target: Math.round(last.target * mult / 50) * 50,
    moves: last.moves + over * 2,
  };
}

/* ---------------------------------------------------------------- glyphs
   Simple 64x64 vector marks drawn in two tones: --g1 (main) and --g2 (cut). */
const GLYPHS = {
  hourglass: `<path d="M12 6h40v7L34 32l18 19v7H12v-7l18-19L12 13z" fill="var(--g1)"/><rect x="10" y="4" width="44" height="5" rx="2.5" fill="var(--g2)"/><rect x="10" y="55" width="44" height="5" rx="2.5" fill="var(--g2)"/>`,
  coin: `<circle cx="32" cy="32" r="23" fill="var(--g1)"/><rect x="24" y="24" width="16" height="16" rx="3" fill="var(--g2)"/>`,
  sword: `<polygon points="32,3 39,14 39,37 32,44 25,37 25,14" fill="var(--g1)"/><rect x="16" y="40" width="32" height="7" rx="3.5" fill="var(--g2)"/><rect x="28" y="47" width="8" height="12" rx="3" fill="var(--g1)"/><circle cx="32" cy="60" r="3.5" fill="var(--g2)"/>`,
  apple: `<circle cx="32" cy="39" r="17" fill="var(--g1)"/><rect x="30.5" y="14" width="3.5" height="10" rx="1.75" fill="var(--g2)"/><path d="M34 22q3-9 12-10-1 9-12 10z" fill="var(--g2)"/>`,
  piggy: `<rect x="8" y="20" width="42" height="28" rx="11" fill="var(--g1)"/><polygon points="16,22 22,10 28,22" fill="var(--g1)"/><rect x="14" y="46" width="7" height="9" rx="2" fill="var(--g1)"/><rect x="33" y="46" width="7" height="9" rx="2" fill="var(--g1)"/><rect x="24" y="27" width="14" height="4" rx="2" fill="var(--g2)"/><circle cx="42" cy="33" r="2.4" fill="var(--g2)"/>`,
  cap: `<polygon points="32,12 60,24 32,36 4,24" fill="var(--g1)"/><path d="M18 30v11q14 9 28 0V30l-14 6z" fill="var(--g2)"/><rect x="45" y="24" width="3" height="18" rx="1.5" fill="var(--g2)"/><circle cx="46.5" cy="45" r="3.5" fill="var(--g1)"/>`,
  rayedcoin: `<g fill="var(--g1)"><rect x="29.5" y="2" width="5" height="12" rx="2.5"/><rect x="29.5" y="50" width="5" height="12" rx="2.5"/><rect x="2" y="29.5" width="12" height="5" rx="2.5"/><rect x="50" y="29.5" width="12" height="5" rx="2.5"/><rect x="10" y="10" width="5" height="12" rx="2.5" transform="rotate(-45 12.5 16)"/><rect x="49" y="42" width="5" height="12" rx="2.5" transform="rotate(-45 51.5 48)"/><rect x="42" y="10" width="5" height="12" rx="2.5" transform="rotate(45 44.5 16)"/><rect x="17" y="42" width="5" height="12" rx="2.5" transform="rotate(45 19.5 48)"/></g><circle cx="32" cy="32" r="14" fill="var(--g1)"/><rect x="27" y="27" width="10" height="10" rx="2" fill="var(--g2)"/>`,
  cannon: `<g transform="rotate(-24 32 32)"><rect x="14" y="24" width="38" height="15" rx="7" fill="var(--g1)"/><rect x="46" y="21" width="8" height="21" rx="4" fill="var(--g2)"/></g><circle cx="22" cy="48" r="9" fill="var(--g2)"/><circle cx="22" cy="48" r="3.5" fill="var(--g1)"/><path d="M50 10l3 6 6 1-4.5 4.5 1 6-5.5-3-5.5 3 1-6L41 17l6-1z" fill="var(--g2)"/>`,
  star: `<polygon points="32,4 39.5,23 60,23 43.5,35.5 50,55 32,43 14,55 20.5,35.5 4,23 24.5,23" fill="var(--g1)"/>`,
  gems: `<polygon points="32,6 48,24 32,56 16,24" fill="var(--g1)"/><polygon points="32,6 40,24 32,56 24,24" fill="var(--g2)" opacity=".35"/><circle cx="14" cy="52" r="6" fill="var(--g1)"/><circle cx="50" cy="52" r="6" fill="var(--g1)"/>`,
  clock: `<circle cx="32" cy="32" r="23" fill="none" stroke="var(--g1)" stroke-width="6"/><path d="M32 32V17M32 32l11 5" stroke="var(--g2)" stroke-width="5" stroke-linecap="round" fill="none"/><circle cx="32" cy="32" r="3.5" fill="var(--g1)"/>`,
  crystal: `<polygon points="32,4 52,26 32,60 12,26" fill="var(--g1)"/><polyline points="12,26 32,34 52,26" fill="none" stroke="var(--g2)" stroke-width="3.5"/><line x1="32" y1="4" x2="32" y2="34" stroke="var(--g2)" stroke-width="3.5"/><path d="M52 8l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="var(--g2)"/>`,
  moon: `<path d="M42 6a26 26 0 1 0 0 52 21 21 0 1 1 0-52z" fill="var(--g1)"/><circle cx="24" cy="24" r="3" fill="var(--g2)"/><circle cx="20" cy="38" r="2" fill="var(--g2)"/>`,
  wyrm: `<path d="M8 46l12-14 9 9 11-16 9 9" fill="none" stroke="var(--g1)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="52" cy="20" r="7" fill="var(--g1)"/><polygon points="50,12 54,4 57,13" fill="var(--g2)"/><circle cx="54.5" cy="19" r="1.8" fill="var(--g2)"/>`,
  crown: `<polygon points="8,46 8,20 21,31 32,12 43,31 56,20 56,46" fill="var(--g1)"/><rect x="8" y="48" width="48" height="7" rx="3" fill="var(--g2)"/><circle cx="32" cy="36" r="4" fill="var(--g2)"/>`,
  ruler: `<polygon points="10,54 54,54 10,10" fill="none" stroke="var(--g1)" stroke-width="6" stroke-linejoin="round"/><polygon points="22,46 40,46 22,28" fill="none" stroke="var(--g2)" stroke-width="4" stroke-linejoin="round"/>`,
  undo: `<path d="M14 26a20 20 0 1 1 2 14" fill="none" stroke="var(--g1)" stroke-width="7" stroke-linecap="round"/><polygon points="4,14 26,16 12,32" fill="var(--g1)"/>`,
  hammer: `<rect x="10" y="8" width="44" height="16" rx="5" fill="var(--g1)"/><rect x="27" y="24" width="10" height="34" rx="4" fill="var(--g2)"/>`,
  die: `<rect x="8" y="8" width="48" height="48" rx="12" fill="none" stroke="var(--g1)" stroke-width="6"/><g fill="var(--g1)"><circle cx="22" cy="22" r="4.5"/><circle cx="42" cy="22" r="4.5"/><circle cx="32" cy="32" r="4.5"/><circle cx="22" cy="42" r="4.5"/><circle cx="42" cy="42" r="4.5"/></g><circle cx="32" cy="32" r="2" fill="var(--g2)"/>`,
};

function glyphSvg(name) {
  return `<svg class="glyph" viewBox="0 0 64 64" aria-hidden="true">${GLYPHS[name] || GLYPHS.star}</svg>`;
}

/* ---------------------------------------------------------------- jokers */
const JOKERS = [
  // commons
  { id: 'steady',  name: 'Steady Hands', cost: 4, rarity: 'common', hue: 205, glyph: 'hourglass', desc: '+6 moves every round.' },
  { id: 'coin',    name: 'Lucky Coin',   cost: 4, rarity: 'common', hue: 45,  glyph: 'coin',      desc: 'Merges of 16 or higher pay +$1.' },
  { id: 'piggy',   name: 'Piggy Bank',   cost: 3, rarity: 'common', hue: 340, glyph: 'piggy',     desc: '+$2 when a blind is cleared.' },
  { id: 'blade',   name: 'Rusty Blade',  cost: 5, rarity: 'common', hue: 15,  glyph: 'sword',     desc: '+3 Mult, but -3 moves every round.' },
  { id: 'grocer',  name: 'Greengrocer',  cost: 6, rarity: 'common', hue: 130, glyph: 'apple',     desc: '4-tiles spawn 25% of the time instead of 10%.' },
  // uncommons
  { id: 'tutor',   name: 'Combo Tutor',  cost: 6, rarity: 'uncommon', hue: 260, glyph: 'cap',     desc: 'Combos ramp harder: x1, x2, x3, x4 (max).' },
  { id: 'midas',   name: 'Midas Touch',  cost: 8, rarity: 'uncommon', hue: 48, glyph: 'rayedcoin',desc: 'Merges of 64 or higher pay +$2.' },
  { id: 'glass',   name: 'Glass Cannon', cost: 9, rarity: 'uncommon', hue: 190, glyph: 'cannon',  desc: 'x2.5 Mult, but -6 moves every round.' },
  { id: 'bigone',  name: 'Big One',      cost: 8, rarity: 'uncommon', hue: 0,  glyph: 'star',     desc: '6% chance new tiles are 8s.' },
  { id: 'hoard',   name: "Dragon's Hoard", cost: 7, rarity: 'uncommon', hue: 95, glyph: 'gems',   desc: '+0.5 Mult for every $5 you hold.' },
  { id: 'sharp',   name: 'Sharp Planner', cost: 7, rarity: 'uncommon', hue: 220, glyph: 'ruler',  desc: '+4 moves every round, but -1 Mult.' },
  // rares
  { id: 'chrono',  name: 'Chronomancer', cost: 12, rarity: 'rare', hue: 175, glyph: 'clock',   desc: '12% of moves cost no move at all.' },
  { id: 'stone',   name: "Sorcerer's Stone", cost: 11, rarity: 'rare', hue: 285, glyph: 'crystal', desc: 'Every merge pays +$1.' },
  { id: 'moon',    name: 'Moon Card',    cost: 12, rarity: 'rare', hue: 230, glyph: 'moon',    desc: 'x2 Mult.' },
  { id: 'crown',   name: 'Crown Jewel',  cost: 10, rarity: 'rare', hue: 50,  glyph: 'crown',   desc: '+$4 when a blind is cleared.' },
  { id: 'dragon',  name: 'Green Dragon', cost: 15, rarity: 'rare', hue: 140, glyph: 'wyrm',    desc: 'x3 Mult. Absolute unit.' },
];

/* ------------------------------------------------------------ consumables */
const CONSUMABLES = {
  rollback: { id: 'rollback', name: 'Rollback', cost: 3, hue: 210, glyph: 'undo',   desc: 'Rewind your last move. Use anytime during a round.' },
  hammer:   { id: 'hammer',   name: 'Hammer',   cost: 3, hue: 20,  glyph: 'hammer', desc: 'Smash one tile off the board. Then click a tile.' },
  die:      { id: 'die',      name: 'Lucky Die', cost: 4, hue: 300, glyph: 'die',    desc: 'Your next spawned tile is an 8.' },
};

const JOKER_SLOTS = 5;
const ITEM_SLOTS = 2;
const START_MONEY = 5;

function jokerById(id) { return JOKERS.find(j => j.id === id); }