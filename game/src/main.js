// main.js — Ember Grid's state machine: title → initiative turns across three
// maps → dawn. Owns input (mouse + keyboard), animation timing, the enemy
// phase, staged screenshot scenes (?shot=cover|battle|combo|victory) and the
// seeded RNG so every screenshot is a real, reproducible render.
import { MAPS, tileAt } from './maps.js';
import { CLASSES, PARTY_ORDER, makeUnit, resetUnitIds } from './units.js';
import { reachableTiles, inAttackRange, hasLineOfSight, unitAt, dist, key, W, H } from './board.js';
import { forecast, counterForecast, resolveAttack } from './combat.js';
import { planFoeTurn } from './ai.js';
import { draw, VIEW, tileCenter } from './render.js';
import { sfx, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let seed = Number(params.get('seed') || 458);
function rng() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }

const state = {
  screen: 'title', mapIndex: 0, map: MAPS[0], units: [], queue: [], active: null,
  round: 1, objective: MAPS[0].objective, oil: new Set(), fire: new Map(),
  log: [], floaters: [], particles: [], projectile: null,
  stats: { rounds: 0, shots: 0, hits: 0, combos: 0 },
  endText: '', grade: '', gradeText: '', busy: false,
};
const ui = {
  hover: null, hoverTile: null, focusUnit: null, moveTiles: null,
  attackTiles: null, pathPreview: null, forecast: null, forecastTarget: null,
  promptTitle: '', prompt: '', movedFrom: null, cursor: { x: 1, y: 6 },
};

function logLine(s) { state.log.push(s); if (state.log.length > 30) state.log.shift(); }
function floater(x, y, label, color, big = false) {
  state.floaters.push({ x, y, label, color, big, born: performance.now() });
}
function burst(x, y, color, n = 14) {
  const [cx, cy] = tileCenter(x, y);
  for (let i = 0; i < n; i++) {
    state.particles.push({
      x: cx, y: cy, vx: (rng() - 0.5) * 130, vy: -rng() * 90,
      r: 2 + rng() * 3.5, color, born: performance.now(), life: 550 + rng() * 450,
    });
  }
}

function loadMap(index, keepPartyHp = null) {
  resetUnitIds();
  state.mapIndex = index;
  state.map = MAPS[index];
  state.objective = state.map.objective;
  state.oil = new Set(); state.fire = new Map();
  state.round = 1; state.floaters = []; state.particles = []; state.projectile = null;
  state.units = [];
  PARTY_ORDER.forEach((classId, i) => {
    const [x, y] = state.map.party[i];
    const u = makeUnit(classId, x, y);
    if (keepPartyHp && keepPartyHp[classId] != null) u.hp = Math.min(u.maxHp, keepPartyHp[classId] + 6);
    state.units.push(u);
  });
  for (const [classId, x, y] of state.map.foes) state.units.push(makeUnit(classId, x, y));
  // Seed the map's printed oil slicks into the live oil layer.
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (tileAt(state.map, x, y) === 'o') state.oil.add(key(x, y));
  }
  state.log = [];
  logLine(state.map.brief);
  logLine('Blue tiles: move. Red brackets: strike. The strip above is the turn order.');
  buildQueue();
}

function buildQueue() {
  state.queue = state.units.filter(u => u.alive)
    .sort((a, b) => CLASSES[b.classId].speed - CLASSES[a.classId].speed || a.id - b.id);
  advanceTurn(true);
}

function startOfTurnEffects(unit) {
  if (unit.burning > 0) {
    unit.hp -= 4; unit.burning--;
    floater(unit.x, unit.y, 'BURN −4', '#ff7b54', true);
    burst(unit.x, unit.y, '#ff7b54', 16);
    logLine(`${CLASSES[unit.classId].name} burns for 4.`);
    sfx.fire();
    if (unit.hp <= 0) { unit.alive = false; logLine(`${CLASSES[unit.classId].name} is ash.`); }
  }
  const k = key(unit.x, unit.y);
  if (unit.alive && state.fire.has(k)) {
    unit.hp -= 3;
    floater(unit.x, unit.y, 'FIRE −3', '#ffb84d');
    if (unit.hp <= 0) unit.alive = false;
  }
  if (unit.marked > 0) unit.marked--;
  if (unit.soaked > 0) unit.soaked--;
}

function checkEnd() {
  const party = state.units.filter(u => u.alive && u.side === 'party');
  const foes = state.units.filter(u => u.alive && u.side === 'foe');
  if (foes.length === 0) {
    state.stats.rounds += state.round;
    if (state.mapIndex >= MAPS.length - 1) {
      state.screen = 'victory';
      const standing = party.length;
      state.grade = standing === 4 && state.round <= 6 ? 'S' : standing >= 3 ? 'A' : standing === 2 ? 'B' : 'C';
      state.gradeText = { S: 'the fog itself applauds', A: 'the ferry bell rings twice', B: 'held, barely, beautifully', C: 'one lantern is enough' }[state.grade];
      state.endText = 'The last keeper steps aboard as the sky goes amber. Behind you the causeway smoulders, the oil burns itself out, and the Ashen Tide — what is left of it — goes back to being only fog.';
      sfx.victory();
    } else {
      state.screen = 'mapclear';
      state.endText = `${state.map.name.split('· ')[1]} is held. The keepers catch their breath (+6 HP) while the ferry bell counts the fog. Ahead: ${MAPS[state.mapIndex + 1].name.split('· ')[1]}.`;
      sfx.bell();
    }
    return true;
  }
  if (party.length === 0) {
    state.screen = 'defeat';
    state.endText = 'The last lantern tips into the river and the fog closes over the dock like a lid. Somewhere across the water, a bell rings for a ferry that will not come. (The grid remembers: oil, then fire; mark, then strike.)';
    sfx.defeat();
    return true;
  }
  return false;
}

function advanceTurn(first = false) {
  if (checkEnd()) return;
  if (!first) state.queue.shift();
  state.queue = state.queue.filter(u => u.alive);
  if (state.queue.length === 0) {
    state.round++;
    for (const [k, v] of [...state.fire]) { if (v <= 1) state.fire.delete(k); else state.fire.set(k, v - 1); }
    logLine(`— Round ${state.round}. The fog thickens; the lanterns hold. —`);
    sfx.bell();
    buildQueue();
    return;
  }
  state.active = state.queue[0];
  ui.movedFrom = null;
  ui.forecast = null; ui.forecastTarget = null;
  startOfTurnEffects(state.active);
  if (!state.active.alive) { advanceTurn(); return; }
  if (checkEnd()) return;
  refreshOverlays();
  if (state.active.side === 'foe') {
    state.busy = true;
    ui.promptTitle = 'The Ashen Tide moves…';
    ui.prompt = `${CLASSES[state.active.classId].name}: ${CLASSES[state.active.classId].blurb}`;
    if (!shot) setTimeout(() => foeAct(state.active), 620);
  } else {
    state.busy = false;
    const c = CLASSES[state.active.classId];
    ui.promptTitle = `${c.name} — your move`;
    ui.prompt = `${c.blurb} Move on blue, strike red brackets, or press Space to wait.`;
    sfx.select();
  }
}

function refreshOverlays() {
  const u = state.active;
  ui.moveTiles = null; ui.attackTiles = null; ui.pathPreview = null;
  if (!u || !u.alive || u.side !== 'party' || state.screen !== 'battle') return;
  if (!ui.movedFrom) ui.moveTiles = reachableTiles(state.map, state.units, u);
  ui.attackTiles = attackableFrom(u, u.x, u.y).map(t => [t.x, t.y]);
  ui.focusUnit = u;
}

function attackableFrom(unit, fromX, fromY) {
  return state.units.filter(t => {
    if (!t.alive) return false;
    if (unit.classId === 'keeper' && t.side === 'party') {
      return t.id !== unit.id && t.hp < t.maxHp && dist({ x: fromX, y: fromY }, t) <= 2;
    }
    if (t.side === unit.side) return false;
    if (!inAttackRange(state.map, unit, fromX, fromY, t)) return false;
    if (dist({ x: fromX, y: fromY }, t) > 1 && !hasLineOfSight(state.map, fromX, fromY, t.x, t.y)) return false;
    return true;
  });
}

function animateMove(unit, path, done) {
  if (!path || path.length < 2) { done(); return; }
  sfx.move();
  let i = 1;
  const step = () => {
    const [tx, ty] = path[i];
    const [sx, sy] = [unit.px, unit.py];
    const t0 = performance.now();
    const glide = (now) => {
      const a = Math.min(1, (now - t0) / 150);
      unit.px = sx + (tx - sx) * a;
      unit.py = sy + (ty - sy) * a;
      if (a < 1) requestAnimationFrame(glide);
      else {
        unit.x = tx; unit.y = ty; unit.px = tx; unit.py = ty;
        i++;
        if (i < path.length) step(); else done();
      }
    };
    requestAnimationFrame(glide);
  };
  step();
}

function narrate(events, attacker) {
  for (const e of events) {
    const name = u => CLASSES[u.classId].name;
    if (e.type === 'miss') {
      floater(e.defender.x, e.defender.y, 'MISS', '#cfd8dc', true);
      logLine(`${name(e.attacker)} misses ${name(e.defender)} — rolled ${e.roll} vs ${e.hit}% (${e.why}).`);
      sfx.miss();
    }
    if (e.type === 'hit') {
      floater(e.defender.x, e.defender.y, `−${e.dmg}`, e.defender.side === 'foe' ? '#ffe9a8' : '#ff8a80', true);
      burst(e.defender.x, e.defender.y, CLASSES[e.defender.classId].color, 12);
      logLine(`${name(e.attacker)} hits ${name(e.defender)} for ${e.dmg} (rolled ${e.roll} vs ${e.hit}%).`);
      sfx.hit();
    }
    if (e.type === 'mark') { floater(e.defender.x, e.defender.y, '◎ MARKED', '#ffd166'); logLine('The lantern mark settles: the next keeper shot cannot miss.'); sfx.mark(); }
    if (e.type === 'soak') floater(e.defender.x, e.defender.y, 'OIL-SOAKED', '#b79aff');
    if (e.type === 'ignite') { floater(e.defender.x, e.defender.y, 'IGNITED!', '#ff7b54', true); state.stats.combos++; sfx.fire(); }
    if (e.type === 'slick-fire') { logLine(`The oil slick catches — ${e.tiles} tiles of fire.`); state.stats.combos++; }
    if (e.type === 'pull') { floater(e.defender.x, e.defender.y, 'DRAGGED!', '#4cc9f0'); logLine(`Harpoon! ${name(e.defender)} is dragged to (${e.x + 1},${e.y + 1}).`); sfx.pull(); }
    if (e.type === 'splash') { floater(e.defender.x, e.defender.y, `−${e.dmg}`, '#ffb84d'); if (e.note) logLine(`${name(e.defender)} ${e.note}: −${e.dmg}.`); }
    if (e.type === 'death') {
      floater(e.defender.x, e.defender.y, 'ASH', '#e8e0d0', true);
      burst(e.defender.x, e.defender.y, '#9b8ea6', 22);
      logLine(e.defender.side === 'foe' ? `${name(e.defender)} crumbles to wet ash.` : `${name(e.defender)} falls. The lantern dims.`);
      sfx.death();
    }
  }
  void attacker;
}

function performAttack(attacker, defender, done) {
  const [ax, ay] = tileCenter(attacker.px, attacker.py);
  const [dx, dy] = tileCenter(defender.px, defender.py);
  const ranged = dist(attacker, defender) > 1;
  const finish = () => {
    state.projectile = null;
    if (attacker.classId === 'keeper' && defender.side === 'party') {
      defender.hp = Math.min(defender.maxHp, defender.hp + 8);
      floater(defender.x, defender.y, '+8 MEND', '#7fd356', true);
      burst(defender.x, defender.y, '#ffd166', 14);
      logLine(`Sari mends ${CLASSES[defender.classId].name} for 8.`);
      sfx.heal();
      done();
      return;
    }
    if (attacker.side === 'party') state.stats.shots++;
    const events = resolveAttack(state, attacker, defender, rng);
    if (attacker.side === 'party' && events.some(e => e.type === 'hit')) state.stats.hits++;
    if (attacker.classId === 'slinger') sfx.oil();
    narrate(events, attacker);
    // Counterattack, if the defender stands and can reach.
    const counter = defender.alive && counterForecast(state.map, state.units, attacker, defender);
    if (counter && rng() * 100 < counter.hit) {
      setTimeout(() => {
        attacker.hp -= counter.dmg; attacker.flash = 1; attacker.shake = 1;
        floater(attacker.x, attacker.y, `COUNTER −${counter.dmg}`, '#ff8a80');
        logLine(`${CLASSES[defender.classId].name} counters for ${counter.dmg}.`);
        if (attacker.hp <= 0 && attacker.alive) {
          attacker.alive = false;
          logLine(`${CLASSES[attacker.classId].name} falls to the counter.`);
        }
        done();
      }, shot ? 30 : 420);
    } else {
      if (counter) logLine(`${CLASSES[defender.classId].name}'s counter whiffs past.`);
      done();
    }
  };
  if (ranged) {
    sfx.shoot();
    state.projectile = {
      x0: ax, y0: ay - 18, x1: dx, y1: dy - 14, born: performance.now(), dur: shot ? 60 : 340,
      color: attacker.classId === 'archer' ? '#ff9a3c' : attacker.classId === 'slinger' ? '#b79aff' : '#ffe9a8',
    };
    setTimeout(finish, shot ? 70 : 360);
  } else {
    setTimeout(finish, shot ? 30 : 200);
  }
}

function foeAct(foe) {
  if (state.screen !== 'battle' || !foe.alive) { state.busy = false; advanceTurn(); return; }
  const plan = planFoeTurn(state, foe);
  const path = plan.moveTo.path || [[foe.x, foe.y]];
  animateMove(foe, path, () => {
    if (plan.target && plan.target.alive && inAttackRange(state.map, foe, foe.x, foe.y, plan.target)) {
      performAttack(foe, plan.target, () => { state.busy = false; advanceTurn(); });
    } else {
      logLine(`${CLASSES[foe.classId].name} advances through the fog.`);
      state.busy = false;
      advanceTurn();
    }
  });
}

function endPlayerTurn() {
  ui.forecast = null; ui.forecastTarget = null;
  advanceTurn();
}

function tryTileAction(x, y) {
  const u = state.active;
  if (!u || u.side !== 'party' || state.busy || state.screen !== 'battle') return;
  const target = unitAt(state.units, x, y);
  // Strike: a foe (or mendable ally) inside the red brackets.
  if (target && attackableFrom(u, u.x, u.y).includes(target)) {
    if (ui.forecastTarget === target) { // second click commits
      ui.forecast = null; ui.forecastTarget = null;
      state.busy = true;
      performAttack(u, target, () => { state.busy = false; endPlayerTurn(); });
    } else if (u.classId === 'keeper' && target.side === 'party') {
      state.busy = true;
      performAttack(u, target, () => { state.busy = false; endPlayerTurn(); });
    } else {
      const f = forecast(state.map, state.units, u, target);
      const counter = counterForecast(state.map, state.units, u, target);
      ui.forecast = {
        attackerName: CLASSES[u.classId].name, defenderName: CLASSES[target.classId].name,
        hit: f.hit, dmg: f.dmg, reasons: f.reasons, counter,
        kills: f.dmg - 1 >= target.hp,
      };
      ui.forecastTarget = target;
      ui.focusUnit = target;
      sfx.select();
    }
    return;
  }
  // Move: a blue tile.
  if (!ui.movedFrom && ui.moveTiles && ui.moveTiles.has(key(x, y)) && !(x === u.x && y === u.y)) {
    const tile = ui.moveTiles.get(key(x, y));
    ui.movedFrom = { x: u.x, y: u.y };
    ui.forecast = null; ui.forecastTarget = null;
    state.busy = true;
    animateMove(u, tile.path, () => {
      state.busy = false;
      ui.moveTiles = null;
      ui.attackTiles = attackableFrom(u, u.x, u.y).map(t => [t.x, t.y]);
      ui.promptTitle = `${CLASSES[u.classId].name} — strike or wait`;
      ui.prompt = ui.attackTiles.length
        ? 'Red brackets are in range: click a foe for the forecast, click again to strike. Esc undoes the move, Space waits.'
        : 'Nothing in range from here. Space to wait, Esc to undo the move.';
      if (state.fire.has(key(u.x, u.y))) logLine('Standing in fire — it will bite at your next turn.');
    });
    return;
  }
  if (target) { ui.focusUnit = target; sfx.select(); }
}

function undoMove() {
  const u = state.active;
  if (!u || !ui.movedFrom || state.busy) return;
  u.x = ui.movedFrom.x; u.y = ui.movedFrom.y; u.px = u.x; u.py = u.y;
  ui.movedFrom = null;
  ui.forecast = null; ui.forecastTarget = null;
  refreshOverlays();
  logLine('Move undone — the fog forgets.');
}

function startBattle() {
  state.stats = { rounds: 0, shots: 0, hits: 0, combos: 0 };
  loadMap(0);
  state.screen = 'battle';
  refreshOverlays();
  sfx.bell();
}

function nextScreen() {
  if (state.screen === 'title') startBattle();
  else if (state.screen === 'mapclear') {
    const hp = {};
    for (const u of state.units) if (u.side === 'party') hp[u.classId] = u.alive ? u.hp : 8;
    loadMap(state.mapIndex + 1, hp);
    state.screen = 'battle';
    refreshOverlays();
  } else if (state.screen === 'victory' || state.screen === 'defeat') {
    state.screen = 'title';
    loadMap(0);
  }
}

// ---- staged screenshot scenes: real game states, arranged deterministically
function stageShot(name) {
  startBattle();
  const byClass = id => state.units.find(u => u.classId === id);
  if (name === 'cover') {
    state.screen = 'title';
    // a lively board behind the title: mid-battle positions
    const husk = state.units.filter(u => u.classId === 'husk');
    husk[0].x = 6; husk[0].y = 3; husk[0].px = 6; husk[0].py = 3;
    byClass('archer').x = 3; byClass('archer').y = 4; byClass('archer').px = 3; byClass('archer').py = 4;
    return;
  }
  if (name === 'battle') {
    // Archer active, move overlay + forecast on a marked, oil-soaked husk.
    const archer = byClass('archer');
    archer.x = 3; archer.y = 5; archer.px = 3; archer.py = 5;
    const husk = state.units.find(u => u.classId === 'husk');
    husk.x = 6; husk.y = 4; husk.px = 6; husk.py = 4; husk.marked = 2; husk.soaked = 3; husk.hp = 11;
    const shade = byClass('shade'); shade.x = 7; shade.y = 6; shade.px = 7; shade.py = 6;
    state.queue = [archer, shade, byClass('slinger'), state.units.find(u => u.classId === 'spitter'), byClass('keeper'), byClass('harpooner')];
    state.active = archer;
    state.busy = false;
    ui.movedFrom = null;
    refreshOverlays();
    ui.promptTitle = 'Ember Archer — your move';
    tryTileAction(husk.x, husk.y); // opens the forecast panel
    logLine('Sari marks the husk. Tini soaks it in oil. Raka, the shot is yours.');
    return;
  }
  if (name === 'combo') {
    loadMap(1);
    state.screen = 'battle';
    const slinger = byClass('slinger');
    slinger.x = 4; slinger.y = 5; slinger.px = 4; slinger.py = 5;
    const brute = byClass('brute');
    brute.x = 5; brute.y = 3; brute.px = 5; brute.py = 3; brute.hp = 26; brute.soaked = 3;
    const husk = state.units.find(u => u.classId === 'husk');
    husk.x = 4; husk.y = 3; husk.px = 4; husk.py = 3; husk.burning = 2; husk.hp = 9;
    state.fire.set(key(4, 3), 2); state.fire.set(key(3, 3), 2);
    state.queue = [slinger, brute, byClass('archer'), byClass('keeper'), husk, byClass('harpooner')];
    state.active = slinger;
    state.busy = false;
    ui.movedFrom = null;
    refreshOverlays();
    ui.promptTitle = 'Oil Slinger — your move';
    ui.prompt = 'Tini bottles lamp oil and grudges.';
    tryTileAction(brute.x, brute.y);
    logLine('The market oil catches! Brute soaked, husk burning — one ember arrow ends this.');
    floater(4, 3, 'IGNITED!', '#ff7b54', true);
    return;
  }
  if (name === 'victory') {
    loadMap(2);
    state.screen = 'victory';
    state.stats = { rounds: 14, shots: 31, hits: 24, combos: 5 };
    state.grade = 'A'; state.gradeText = 'the ferry bell rings twice';
    state.endText = 'The last keeper steps aboard as the sky goes amber. Behind you the causeway smoulders, the oil burns itself out, and the Ashen Tide — what is left of it — goes back to being only fog.';
    for (const u of state.units) if (u.side === 'foe') u.alive = false;
    return;
  }
}

// ---- input
function eventTile(e) {
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (VIEW.w / rect.width);
  const my = (e.clientY - rect.top) * (VIEW.h / rect.height);
  const x = Math.floor((mx - VIEW.ox) / VIEW.tile);
  const y = Math.floor((my - VIEW.oy) / VIEW.tile);
  return x >= 0 && y >= 0 && x < W && y < H ? { x, y } : null;
}
canvas.addEventListener('mousemove', e => {
  const t = eventTile(e);
  ui.hover = t;
  ui.hoverTile = t ? tileAt(state.map, t.x, t.y) : null;
  if (t) {
    ui.cursor = t;
    const u = unitAt(state.units, t.x, t.y);
    if (u && !ui.forecast) ui.focusUnit = u;
    if (ui.moveTiles && ui.moveTiles.has(key(t.x, t.y))) ui.pathPreview = ui.moveTiles.get(key(t.x, t.y)).path;
    else ui.pathPreview = null;
  }
});
canvas.addEventListener('click', e => {
  if (state.screen !== 'battle') { nextScreen(); return; }
  const t = eventTile(e);
  if (t) tryTileAction(t.x, t.y);
});
canvas.addEventListener('contextmenu', e => {
  e.preventDefault();
  ui.forecast = null; ui.forecastTarget = null;
});
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'm') { logLine(toggleMute() ? 'Sound off.' : 'Sound on.'); return; }
  if (state.screen !== 'battle') {
    if (k === 'enter' || k === ' ') { e.preventDefault(); nextScreen(); }
    return;
  }
  const cur = ui.cursor;
  if (k === 'arrowleft' || k === 'a') cur.x = Math.max(0, cur.x - 1);
  else if (k === 'arrowright' || k === 'd') cur.x = Math.min(W - 1, cur.x + 1);
  else if (k === 'arrowup' || k === 'w') cur.y = Math.max(0, cur.y - 1);
  else if (k === 'arrowdown' || k === 's') cur.y = Math.min(H - 1, cur.y + 1);
  else if (k === 'enter') { tryTileAction(cur.x, cur.y); return; }
  else if (k === ' ') {
    e.preventDefault();
    if (state.active && state.active.side === 'party' && !state.busy) {
      logLine(`${CLASSES[state.active.classId].name} waits, lantern steady.`);
      endPlayerTurn();
    }
    return;
  } else if (k === 'escape') { undoMove(); return; }
  else if (k === 'tab') {
    e.preventDefault();
    const party = state.queue.filter(u => u.side === 'party');
    if (party.length) ui.focusUnit = party[(party.indexOf(ui.focusUnit) + 1) % party.length];
    return;
  } else return;
  e.preventDefault();
  ui.hover = { ...cur };
  ui.hoverTile = tileAt(state.map, cur.x, cur.y);
  const u = unitAt(state.units, cur.x, cur.y);
  if (u && !ui.forecast) ui.focusUnit = u;
  if (ui.moveTiles && ui.moveTiles.has(key(cur.x, cur.y))) ui.pathPreview = ui.moveTiles.get(key(cur.x, cur.y)).path;
  else ui.pathPreview = null;
});

function frame(now) {
  for (const u of state.units) {
    if (u.flash > 0) u.flash = Math.max(0, u.flash - 0.04);
    if (u.shake > 0) u.shake = Math.max(0, u.shake - 0.05);
  }
  state.floaters = state.floaters.filter(f => now - f.born < 1300);
  state.particles = state.particles.filter(p => now - p.born < p.life);
  draw(ctx, state, ui, now);
  requestAnimationFrame(frame);
}

loadMap(0);
if (shot) stageShot(shot);
requestAnimationFrame(frame);
