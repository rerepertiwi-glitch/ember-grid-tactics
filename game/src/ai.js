// ai.js — the Ashen Tide thinks in expected damage: every foe scores every
// reachable tile × every target it could hit from there, then takes the best.
// Cover, high banks, finishing blows and not standing in oil all count.
import { CLASSES } from './units.js';
import { reachableTiles, inAttackRange, hasLineOfSight, dist, key } from './board.js';
import { forecast } from './combat.js';
import { tileAt, TILE } from './maps.js';

export function planFoeTurn(state, foe) {
  const reach = reachableTiles(state.map, state.units, foe);
  const targets = state.units.filter(u => u.alive && u.side === 'party');
  let best = null;

  for (const tile of reach.values()) {
    const ghost = { ...foe, x: tile.x, y: tile.y };
    let tileScore = positionScore(state, foe, tile.x, tile.y);
    for (const target of targets) {
      if (!inAttackRange(state.map, foe, tile.x, tile.y, target)) continue;
      if (dist(ghost, target) > 1 && !hasLineOfSight(state.map, tile.x, tile.y, target.x, target.y)) continue;
      const f = forecast(state.map, state.units, ghost, target);
      let score = tileScore + (f.hit / 100) * f.dmg * 2;
      if (f.dmg >= target.hp) score += 14;               // finish a keeper
      if (target.classId === 'keeper') score += 2;        // silence the lantern
      if (target.marked > 0) score += 1;
      if (!best || score > best.score) best = { score, moveTo: tile, target };
    }
    // No shot from here: value closing distance, so the Tide keeps coming.
    if (targets.length) {
      const nearest = Math.min(...targets.map(t => Math.abs(tile.x - t.x) + Math.abs(tile.y - t.y)));
      const approach = tileScore - nearest * 1.6;
      if (!best || approach > best.score) best = { score: approach, moveTo: tile, target: null };
    }
  }
  return best || { moveTo: { x: foe.x, y: foe.y, path: [[foe.x, foe.y]] }, target: null };
}

function positionScore(state, foe, x, y) {
  let s = 0;
  const t = tileAt(state.map, x, y);
  s += TILE[t].cover / 12;                    // reeds hide a spitter
  if (TILE[t].high) s += 2.5;                 // the bank is worth holding
  if (t === 'o' || state.oil.has(key(x, y))) s -= 6;   // never stand in oil
  if (state.fire.has(key(x, y))) s -= 12;     // certainly not in fire
  if (t === ',') s -= 1.5;                    // shallows are slow footing
  if (foe.classId === 'spitter') {
    const adjacent = state.units.some(u => u.alive && u.side === 'party' && Math.abs(u.x - x) + Math.abs(u.y - y) === 1);
    if (adjacent) s -= 5;                     // a spitter kites
  }
  if (foe.classId === 'shade') {
    const lonely = state.units.some(u => u.alive && u.side === 'party'
      && Math.abs(u.x - x) + Math.abs(u.y - y) === 1
      && !state.units.some(v => v.alive && v.side === 'party' && v.id !== u.id && dist(v, u) === 1));
    if (lonely) s += 4;                       // hunt the unguarded
  }
  return s;
}

export function foeVerb(foe) { return CLASSES[foe.classId].verb; }
