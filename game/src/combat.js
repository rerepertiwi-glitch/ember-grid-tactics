// combat.js — the forecast every attack shows before it is committed, and
// the resolution that explains itself afterwards. One function prices a shot;
// the preview panel, the AI and the battle log all read the same numbers.
import { CLASSES } from './units.js';
import { coverOf, onHighBank, dist, unitAt } from './board.js';
import { tileAt } from './maps.js';

// Price attacker -> defender from the attacker's current tile.
// Returns { hit, dmg, reasons[] } — reasons are the human-readable modifiers.
export function forecast(map, units, attacker, defender) {
  const a = CLASSES[attacker.classId];
  const reasons = [];
  let hit = a.hit;
  let dmg = a.dmg;
  const cover = coverOf(map, defender);
  if (cover > 0 && dist(attacker, defender) > 1) {
    hit -= cover;
    reasons.push(`−${cover}% ${tileAt(map, defender.x, defender.y) === 'f' ? 'reed-bed cover' : 'lantern-post cover'}`);
  }
  if (onHighBank(map, attacker) && !onHighBank(map, defender)) {
    hit += 10; dmg += 2;
    reasons.push('+10% / +2 dmg high bank');
  }
  if (onHighBank(map, defender) && !onHighBank(map, attacker) && dist(attacker, defender) > 1) {
    hit -= 10;
    reasons.push('−10% shooting uphill');
  }
  if (defender.marked > 0 && attacker.side === 'party') {
    hit = 100; dmg += 4;
    reasons.push('LANTERN MARK: cannot miss, +4 dmg');
  }
  if (attacker.classId === 'shade') {
    const guarded = units.some(u => u.alive && u.side === 'party' && u.id !== defender.id && dist(u, defender) === 1);
    if (!guarded) { dmg += 4; reasons.push('+4 backstab: no ally beside the target'); }
  }
  if (defender.soaked > 0 && attacker.classId === 'archer') {
    reasons.push('soaked in oil: ember arrow sets it BURNING');
  }
  if (tileAt(map, defender.x, defender.y) === 'o' && attacker.classId === 'archer') {
    reasons.push('standing in an oil slick: the slick ignites');
  }
  hit = Math.max(5, Math.min(100, hit));
  return { hit, dmg, reasons };
}

// Would the defender counter if it survives? Melee and ranged both answer
// when the attacker stands inside the defender's own range ring.
export function counterForecast(map, units, attacker, defender) {
  const [lo, hi] = CLASSES[defender.classId].range;
  const d = dist(attacker, defender);
  if (d < lo || d > hi) return null;
  const f = forecast(map, units, defender, attacker);
  return { hit: f.hit, dmg: Math.max(1, Math.floor(f.dmg / 2)) };
}

// Resolve one attack. rng is injected so screenshots and tests are seeded.
// Returns an event list the renderer animates and the log narrates.
export function resolveAttack(state, attacker, defender, rng) {
  const events = [];
  const f = forecast(state.map, state.units, attacker, defender);
  const roll = Math.floor(rng() * 100) + 1;
  if (roll > f.hit) {
    const why = f.reasons.find(r => r.includes('cover')) || f.reasons[0] || 'the fog took it';
    events.push({ type: 'miss', attacker, defender, roll, hit: f.hit, why });
    return events;
  }
  const variance = Math.floor(rng() * 3) - 1; // −1..+1, shown in the preview as ±1
  const dmg = Math.max(1, f.dmg + variance);
  defender.hp -= dmg;
  defender.flash = 1; defender.shake = 1;
  events.push({ type: 'hit', attacker, defender, dmg, roll, hit: f.hit });
  if (defender.marked > 0 && attacker.side === 'party') defender.marked = 0;

  // Class verbs that ride on a hit.
  if (attacker.classId === 'keeper' && defender.side === 'foe') {
    defender.marked = 2;
    events.push({ type: 'mark', defender });
  }
  if (attacker.classId === 'slinger') {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const u = unitAt(state.units, defender.x + dx, defender.y + dy);
      if (u && u.side === 'foe') { u.soaked = 3; events.push({ type: 'soak', defender: u }); }
    }
    splashOil(state, defender.x, defender.y);
  }
  if (attacker.classId === 'archer') {
    if (defender.soaked > 0) { defender.burning = 2; defender.soaked = 0; events.push({ type: 'ignite', defender }); }
    if (tileAt(state.map, defender.x, defender.y) === 'o') igniteSlick(state, defender.x, defender.y, events);
  }
  if (attacker.classId === 'harpooner' && defender.alive && defender.hp > 0) {
    events.push(...pullToward(state, attacker, defender));
  }
  if (attacker.classId === 'brute') {
    for (const u of state.units) {
      if (u.alive && u.side === 'party' && u.id !== defender.id && dist(u, defender) === 1) {
        u.hp -= 3; u.flash = 1;
        events.push({ type: 'splash', defender: u, dmg: 3 });
      }
    }
  }
  if (defender.hp <= 0 && defender.alive) {
    defender.alive = false;
    events.push({ type: 'death', defender });
  }
  return events;
}

// Oil flask paints the tile (and wet neighbours) into the map's oil layer.
export function splashOil(state, cx, cy) {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = cx + dx, y = cy + dy;
    const t = tileAt(state.map, x, y);
    if (t && t !== '~' && t !== '#' && Math.abs(dx) + Math.abs(dy) < 2) {
      state.oil.add(x + ',' + y);
    }
  }
}

export function igniteSlick(state, cx, cy, events) {
  const seen = new Set();
  const stack = [[cx, cy]];
  while (stack.length) {
    const [x, y] = stack.pop();
    const k = x + ',' + y;
    if (seen.has(k)) continue;
    seen.add(k);
    const isOil = state.oil.has(k) || tileAt(state.map, x, y) === 'o';
    if (!isOil) continue;
    state.fire.set(k, 2);
    state.oil.delete(k);
    const u = unitAt(state.units, x, y);
    if (u) { u.burning = 2; events.push({ type: 'ignite', defender: u }); }
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  if (seen.size) events.push({ type: 'slick-fire', tiles: seen.size });
}

// Harpoon: drag the foe up to 2 tiles toward the harpooner, stopping at
// blocked tiles and other units. Landing in shallows costs it its footing.
export function pullToward(state, attacker, defender) {
  const events = [];
  for (let step = 0; step < 2; step++) {
    const dx = Math.sign(attacker.x - defender.x);
    const dy = Math.sign(attacker.y - defender.y);
    const tryX = Math.abs(attacker.x - defender.x) >= Math.abs(attacker.y - defender.y);
    const moves = tryX ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
    let moved = false;
    for (const [mx, my] of moves) {
      if (!mx && !my) continue;
      const nx = defender.x + mx, ny = defender.y + my;
      const t = tileAt(state.map, nx, ny);
      if (!t || t === '~' || t === '#') continue;
      if (unitAt(state.units, nx, ny)) continue;
      defender.x = nx; defender.y = ny; moved = true;
      break;
    }
    if (!moved) break;
  }
  events.push({ type: 'pull', defender, x: defender.x, y: defender.y });
  if (tileAt(state.map, defender.x, defender.y) === ',') {
    defender.hp -= 2;
    events.push({ type: 'splash', defender, dmg: 2, note: 'dragged into the shallows' });
    if (defender.hp <= 0 && defender.alive) { defender.alive = false; events.push({ type: 'death', defender }); }
  }
  return events;
}
