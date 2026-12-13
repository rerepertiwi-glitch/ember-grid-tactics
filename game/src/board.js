// board.js — grid maths: movement reach (Dijkstra over terrain cost),
// attack reach (Manhattan ring, high bank extends it), line of sight.
import { TILE, tileAt } from './maps.js';
import { CLASSES } from './units.js';

export const W = 10, H = 8;
export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

export function unitAt(units, x, y) {
  return units.find(u => u.alive && u.x === x && u.y === y) || null;
}

// Every tile the unit can end its move on, with the cheapest path to each.
// Foes block passage; allies can be passed through but not stopped on.
export function reachableTiles(map, units, unit) {
  const budget = CLASSES[unit.classId].move;
  const cost = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const queue = [[0, unit.x, unit.y]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [c, x, y] = queue.shift();
    if (c > cost.get(key(x, y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = TILE[tileAt(map, nx, ny)].cost;
      if (!isFinite(step)) continue;
      const blocker = unitAt(units, nx, ny);
      if (blocker && blocker.side !== unit.side) continue;
      const nc = c + step;
      if (nc > budget) continue;
      if (nc < (cost.get(key(nx, ny)) ?? Infinity)) {
        cost.set(key(nx, ny), nc);
        prev.set(key(nx, ny), [x, y]);
        queue.push([nc, nx, ny]);
      }
    }
  }
  const out = new Map();
  for (const [k, c] of cost) {
    const [x, y] = k.split(',').map(Number);
    if (unitAt(units, x, y) && !(x === unit.x && y === unit.y)) continue;
    const path = [];
    let cur = [x, y];
    while (cur) { path.unshift(cur); cur = prev.get(key(cur[0], cur[1])); }
    out.set(k, { x, y, cost: c, path });
  }
  return out;
}

// Attack ring from a tile: min..max Manhattan range; the high bank adds +1 max.
export function attackRangeAt(map, unit, x, y) {
  const [lo, hi] = CLASSES[unit.classId].range;
  const bonus = TILE[tileAt(map, x, y)].high && hi > 1 ? 1 : 0;
  return [lo, hi + bonus];
}

export function inAttackRange(map, unit, fromX, fromY, target) {
  const [lo, hi] = attackRangeAt(map, unit, fromX, fromY);
  const d = Math.abs(fromX - target.x) + Math.abs(fromY - target.y);
  return d >= lo && d <= hi;
}

// Wrecks and lantern posts break a ranged shot's line; reeds do not (they hide, not block).
export function hasLineOfSight(map, ax, ay, bx, by) {
  const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2;
  for (let i = 1; i < steps; i++) {
    const x = Math.round(ax + (bx - ax) * i / steps);
    const y = Math.round(ay + (by - ay) * i / steps);
    if ((x === ax && y === ay) || (x === bx && y === by)) continue;
    const t = tileAt(map, x, y);
    if (t === '#' || t === '*') return false;
  }
  return true;
}

export function coverOf(map, unit) {
  return TILE[tileAt(map, unit.x, unit.y)].cover;
}
export function onHighBank(map, unit) {
  return TILE[tileAt(map, unit.x, unit.y)].high;
}
