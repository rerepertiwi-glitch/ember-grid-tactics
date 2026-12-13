// render.js — all drawing: the dawn river board, distinct unit silhouettes,
// move/attack overlays that never hide the tiles, the initiative strip,
// the damage forecast panel and the battle log that explains every miss.
import { CLASSES } from './units.js';
import { TILE, tileAt } from './maps.js';
import { W, H, key } from './board.js';

export const VIEW = { w: 1280, h: 800, ox: 28, oy: 104, tile: 76 };
export const tileCenter = (x, y) => [VIEW.ox + x * VIEW.tile + VIEW.tile / 2, VIEW.oy + y * VIEW.tile + VIEW.tile / 2];

const INK = '#f4ead8';
const DIM = '#b8a888';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function panel(ctx, x, y, w, h, fill = 'rgba(24,20,32,0.88)') {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
}
function text(ctx, s, x, y, size = 16, color = INK, weight = 600, align = 'left') {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function wrap(ctx, s, x, y, maxW, size = 15, color = INK, lh = 20) {
  const words = s.split(' ');
  let line = '', yy = y;
  ctx.font = `500 ${size}px Georgia, serif`;
  for (const w of words) {
    if (ctx.measureText(line + ' ' + w).width > maxW && line) {
      text(ctx, line, x, yy, size, color, 500); yy += lh; line = w;
    } else line = line ? line + ' ' + w : w;
  }
  if (line) text(ctx, line, x, yy, size, color, 500);
  return yy + lh;
}

const TILE_COLORS = {
  '.': ['#8a6b46', '#7d603d'], ',': ['#3e6b7a', '#35606e'], '~': ['#1d3a52', '#183146'],
  'f': ['#4a6b3a', '#415f33'], '^': ['#a07a4a', '#93703f'], '#': ['#4c4238', '#42382e'],
  'o': ['#5c4a63', '#52425a'], '*': ['#8a6b46', '#7d603d'],
};

function drawTile(ctx, state, x, y, t) {
  const { ox, oy, tile } = VIEW;
  const px = ox + x * tile, py = oy + y * tile;
  const [a, b] = TILE_COLORS[tileAt(state.map, x, y)];
  ctx.fillStyle = (x + y) % 2 ? a : b;
  ctx.fillRect(px, py, tile, tile);
  const kind = tileAt(state.map, x, y);
  ctx.save();
  ctx.beginPath(); ctx.rect(px, py, tile, tile); ctx.clip();
  if (kind === '.' || kind === '*') { // dock planks
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(px, py + i * tile / 4); ctx.lineTo(px + tile, py + i * tile / 4); ctx.stroke(); }
  }
  if (kind === '~' || kind === ',') { // river shimmer
    ctx.strokeStyle = 'rgba(180,220,255,0.35)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 22 + Math.sin(t / 700 + x * 1.3 + i) * 2;
      ctx.beginPath(); ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + tile / 2, wy - 5, px + tile - 8, wy); ctx.stroke();
    }
  }
  if (kind === 'f') { // reeds
    ctx.strokeStyle = '#7fae56'; ctx.lineWidth = 3;
    for (let i = 0; i < 7; i++) {
      const rx = px + 10 + i * 9, sway = Math.sin(t / 900 + x + i) * 3;
      ctx.beginPath(); ctx.moveTo(rx, py + tile - 6);
      ctx.quadraticCurveTo(rx + sway, py + tile / 2, rx + sway * 1.6, py + 12 + (i % 3) * 6); ctx.stroke();
    }
  }
  if (kind === '^') { // high bank contour
    ctx.strokeStyle = 'rgba(255,225,160,0.55)'; ctx.lineWidth = 2.5;
    rr(ctx, px + 6, py + 6, tile - 12, tile - 12, 8); ctx.stroke();
    rr(ctx, px + 15, py + 15, tile - 30, tile - 30, 6); ctx.stroke();
    text(ctx, '▲', px + tile - 13, py + 14, 13, '#ffe1a0', 700, 'center');
  }
  if (kind === '#') { // wreck ribs
    ctx.strokeStyle = '#2c241b'; ctx.lineWidth = 6;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.arc(px + 16 + i * 22, py + tile - 8, 20, Math.PI, 0); ctx.stroke();
    }
  }
  if (kind === '*') { // lantern post
    const [cx, cy] = tileCenter(x, y);
    const glow = ctx.createRadialGradient(cx, cy - 14, 2, cx, cy - 14, 52);
    glow.addColorStop(0, 'rgba(255,205,90,0.55)'); glow.addColorStop(1, 'rgba(255,205,90,0)');
    ctx.fillStyle = glow; ctx.fillRect(px - 20, py - 20, tile + 40, tile + 40);
    ctx.strokeStyle = '#33241a'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(cx + 22, py + tile - 6); ctx.lineTo(cx + 22, py + 18); ctx.lineTo(cx + 6, py + 18); ctx.stroke();
    ctx.fillStyle = '#ffd166'; rr(ctx, cx - 2, py + 18, 16, 20, 4); ctx.fill();
    ctx.strokeStyle = '#8a5a12'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(10,8,16,0.45)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, tile - 1, tile - 1);
}

function drawOilAndFire(ctx, state, t) {
  const { ox, oy, tile } = VIEW;
  for (const k of state.oil) {
    const [x, y] = k.split(',').map(Number);
    const px = ox + x * tile, py = oy + y * tile;
    ctx.fillStyle = 'rgba(38,26,54,0.72)';
    ctx.beginPath(); ctx.ellipse(px + tile / 2, py + tile / 2, tile * 0.42, tile * 0.3, 0.4, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(150,120,220,0.35)';
    ctx.beginPath(); ctx.ellipse(px + tile * 0.38, py + tile * 0.4, tile * 0.16, tile * 0.07, 0.4, 0, 7); ctx.fill();
  }
  for (const k of state.fire.keys()) {
    const [x, y] = k.split(',').map(Number);
    const [cx, cy] = tileCenter(x, y);
    ctx.fillStyle = 'rgba(120,40,16,0.55)';
    ctx.beginPath(); ctx.ellipse(cx, cy + 24, 34, 10, 0, 0, 7); ctx.fill();
    for (let i = 0; i < 5; i++) {
      const fx = cx - 26 + i * 13, fh = 44 + Math.sin(t / 90 + i * 2.1 + x) * 12;
      ctx.fillStyle = i % 2 ? 'rgba(255,123,54,0.92)' : 'rgba(255,180,60,0.95)';
      ctx.beginPath();
      ctx.moveTo(fx - 9, cy + 28); ctx.quadraticCurveTo(fx, cy + 28 - fh, fx + 9, cy + 28);
      ctx.fill();
    }
  }
}

// Distinct silhouette per class — drawn with paths, never a coloured circle.
function drawUnitFigure(ctx, unit, cx, cy, scale = 1, t = 0) {
  const c = CLASSES[unit.classId];
  const s = scale;
  const bob = Math.sin(t / 600 + unit.id * 1.7) * 1.6 * s;
  cy += bob;
  ctx.save();
  ctx.translate(cx, cy);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 26 * s, 20 * s, 6 * s, 0, 0, 7); ctx.fill();
  const body = (w, h, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-w * s, 26 * s); ctx.lineTo(-w * 0.72 * s, -h * s);
    ctx.quadraticCurveTo(0, -(h + 7) * s, w * 0.72 * s, -h * s);
    ctx.lineTo(w * s, 26 * s); ctx.closePath(); ctx.fill();
  };
  const head = (r, color, y = -22) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(0, y * s, r * s, 0, 7); ctx.fill();
  };
  switch (c.glyph) {
    case 'lantern': // Sari: hooded robe + raised lantern on a pole
      body(17, 12, c.color); head(9, '#f2c99a');
      ctx.fillStyle = c.dark; ctx.beginPath(); ctx.arc(0, -25 * s, 11 * s, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#33241a'; ctx.lineWidth = 3.5 * s;
      ctx.beginPath(); ctx.moveTo(14 * s, 24 * s); ctx.lineTo(20 * s, -30 * s); ctx.stroke();
      const glow = ctx.createRadialGradient(20 * s, -22 * s, 1, 20 * s, -22 * s, 30 * s);
      glow.addColorStop(0, 'rgba(255,215,110,0.85)'); glow.addColorStop(1, 'rgba(255,215,110,0)');
      ctx.fillStyle = glow; ctx.fillRect(-14 * s, -54 * s, 68 * s, 68 * s);
      ctx.fillStyle = '#ffe9a8'; rr(ctx, 13 * s, -30 * s, 14 * s, 17 * s, 3 * s); ctx.fill();
      ctx.strokeStyle = c.dark; ctx.lineWidth = 2 * s; ctx.stroke();
      break;
    case 'harpoon': // Bimo: broad shoulders, harpoon held high, rope coil
      body(20, 10, c.color); head(9.5, '#c98a5e');
      ctx.fillStyle = c.dark; ctx.fillRect(-10 * s, -32 * s, 20 * s, 6 * s);
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 3.5 * s;
      ctx.beginPath(); ctx.moveTo(-16 * s, 22 * s); ctx.lineTo(24 * s, -34 * s); ctx.stroke();
      ctx.fillStyle = '#dfe6ea';
      ctx.beginPath(); ctx.moveTo(24 * s, -40 * s); ctx.lineTo(18 * s, -28 * s); ctx.lineTo(29 * s, -27 * s); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#a8845a'; ctx.lineWidth = 2.5 * s;
      ctx.beginPath(); ctx.arc(-14 * s, 12 * s, 7 * s, 0, 7); ctx.stroke();
      break;
    case 'flask': // Tini: small, big backpack of flasks, one flask raised
      body(14, 8, c.color); head(8.5, '#f2c99a');
      ctx.fillStyle = c.dark; rr(ctx, -20 * s, -14 * s, 12 * s, 26 * s, 4 * s); ctx.fill();
      ctx.fillStyle = '#8a5adf'; ctx.beginPath(); ctx.arc(-14 * s, -18 * s, 5 * s, 0, 7); ctx.fill();
      ctx.strokeStyle = '#f2c99a'; ctx.lineWidth = 4 * s;
      ctx.beginPath(); ctx.moveTo(10 * s, 2 * s); ctx.lineTo(20 * s, -16 * s); ctx.stroke();
      ctx.fillStyle = '#6a3fb5'; ctx.beginPath(); ctx.arc(22 * s, -20 * s, 7 * s, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(200,170,255,0.8)'; ctx.beginPath(); ctx.arc(20 * s, -23 * s, 2.4 * s, 0, 7); ctx.fill();
      break;
    case 'bow': // Raka: lean, tall bow, ember arrow nocked
      body(13, 13, c.color); head(8.5, '#a86a42');
      ctx.fillStyle = c.dark; ctx.beginPath(); ctx.moveTo(-9 * s, -28 * s); ctx.lineTo(9 * s, -28 * s); ctx.lineTo(0, -38 * s); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = 3.5 * s;
      ctx.beginPath(); ctx.arc(16 * s, -4 * s, 26 * s, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,230,210,0.9)'; ctx.lineWidth = 1.6 * s;
      ctx.beginPath(); ctx.moveTo(16 * s + 26 * s * Math.cos(-1.25), -4 * s + 26 * s * Math.sin(-1.25));
      ctx.lineTo(16 * s + 26 * s * Math.cos(1.25), -4 * s + 26 * s * Math.sin(1.25)); ctx.stroke();
      ctx.strokeStyle = '#ff9a3c'; ctx.lineWidth = 2.5 * s;
      ctx.beginPath(); ctx.moveTo(2 * s, -4 * s); ctx.lineTo(30 * s, -4 * s); ctx.stroke();
      break;
    case 'claw': // Ash Husk: hunched, long arms, ash-grey
      body(16, 4, c.color); head(9, '#cbb8a6', -16);
      ctx.fillStyle = '#241d2e';
      ctx.beginPath(); ctx.arc(-3.5 * s, -17 * s, 1.8 * s, 0, 7); ctx.arc(3.5 * s, -17 * s, 1.8 * s, 0, 7); ctx.fill();
      ctx.strokeStyle = c.dark; ctx.lineWidth = 5 * s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-13 * s, -2 * s); ctx.lineTo(-22 * s, 22 * s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(13 * s, -2 * s); ctx.lineTo(22 * s, 22 * s); ctx.stroke();
      ctx.strokeStyle = '#e8e0d0'; ctx.lineWidth = 2 * s;
      for (const sx of [-22, 22]) for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.moveTo(sx * s, 22 * s); ctx.lineTo((sx + i * 4) * s, 29 * s); ctx.stroke();
      }
      break;
    case 'spit': // Cinder Spitter: swollen throat sac glowing
      body(15, 8, c.color); head(9, '#d89a7a');
      const sac = ctx.createRadialGradient(0, -8 * s, 1, 0, -8 * s, 13 * s);
      sac.addColorStop(0, '#ffd166'); sac.addColorStop(1, 'rgba(224,82,82,0.15)');
      ctx.fillStyle = sac; ctx.beginPath(); ctx.arc(0, -8 * s, 12 * s, 0, 7); ctx.fill();
      ctx.fillStyle = '#3a1414'; ctx.beginPath(); ctx.ellipse(0, -20 * s, 5 * s, 3.4 * s, 0, 0, 7); ctx.fill();
      break;
    case 'dagger': // Fog Shade: tattered cloak, twin daggers, no face
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.moveTo(0, -34 * s); ctx.lineTo(16 * s, 26 * s); ctx.lineTo(8 * s, 18 * s);
      ctx.lineTo(0, 27 * s); ctx.lineTo(-8 * s, 18 * s); ctx.lineTo(-16 * s, 26 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#14142a'; ctx.beginPath(); ctx.arc(0, -20 * s, 8.5 * s, 0, 7); ctx.fill();
      ctx.fillStyle = '#bfe3ff';
      ctx.beginPath(); ctx.arc(-3 * s, -21 * s, 1.7 * s, 0, 7); ctx.arc(3 * s, -21 * s, 1.7 * s, 0, 7); ctx.fill();
      ctx.strokeStyle = '#dfe6ea'; ctx.lineWidth = 2.6 * s;
      ctx.beginPath(); ctx.moveTo(-14 * s, 6 * s); ctx.lineTo(-24 * s, 16 * s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(14 * s, 6 * s); ctx.lineTo(24 * s, 16 * s); ctx.stroke();
      break;
    case 'maul': // Tide Brute: enormous, maul over one shoulder
      body(24, 12, c.color); head(11, '#b07a4e', -24);
      ctx.fillStyle = c.dark; ctx.fillRect(-12 * s, -36 * s, 24 * s, 7 * s);
      ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 5 * s;
      ctx.beginPath(); ctx.moveTo(10 * s, 10 * s); ctx.lineTo(28 * s, -30 * s); ctx.stroke();
      ctx.fillStyle = '#6b5636'; rr(ctx, 18 * s, -46 * s, 22 * s, 18 * s, 4 * s); ctx.fill();
      ctx.strokeStyle = '#3a2a16'; ctx.lineWidth = 2 * s; ctx.stroke();
      break;
  }
  ctx.restore();
}

function drawUnit(ctx, state, unit, t) {
  const [cx, cy] = tileCenter(unit.px, unit.py);
  const c = CLASSES[unit.classId];
  const shakeX = unit.shake > 0 ? Math.sin(t / 24) * 4 * unit.shake : 0;
  // side ring: gold for keepers, ash-red for the Tide
  ctx.strokeStyle = unit.side === 'party' ? 'rgba(255,209,102,0.95)' : 'rgba(255,90,80,0.95)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(cx, cy + 27, 24, 8, 0, 0, 7); ctx.stroke();
  drawUnitFigure(ctx, unit, cx + shakeX, cy - 2, 1, t);
  if (unit.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${unit.flash * 0.55})`;
    ctx.beginPath(); ctx.arc(cx, cy, 30, 0, 7); ctx.fill();
  }
  // HP bar + number
  const w = 52, frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(10,8,16,0.75)'; rr(ctx, cx - w / 2, cy + 32, w, 9, 4); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? '#7fd356' : frac > 0.25 ? '#ffb84d' : '#ff5a50';
  if (frac > 0) { rr(ctx, cx - w / 2 + 1, cy + 33, (w - 2) * frac, 7, 3); ctx.fill(); }
  text(ctx, `${unit.hp}`, cx, cy + 37, 10, '#fff', 800, 'center');
  // status pips
  let pip = cx - 20;
  const pipDraw = (label, color) => {
    ctx.fillStyle = color; rr(ctx, pip, cy - 52, 19, 15, 4); ctx.fill();
    text(ctx, label, pip + 9.5, cy - 44, 10, '#14101e', 800, 'center');
    pip += 22;
  };
  if (unit.marked > 0) pipDraw('◎', '#ffd166');
  if (unit.soaked > 0) pipDraw('OIL', '#b79aff');
  if (unit.burning > 0) pipDraw('🔥'.slice(0, 1) === '🔥' ? 'FIRE' : 'FIRE', '#ff7b54');
  void c;
}

function drawOverlays(ctx, state, ui) {
  const { ox, oy, tile } = VIEW;
  if (ui.moveTiles) {
    for (const t of ui.moveTiles.values()) {
      ctx.fillStyle = 'rgba(110,200,255,0.15)';
      ctx.fillRect(ox + t.x * tile + 3, oy + t.y * tile + 3, tile - 6, tile - 6);
      ctx.strokeStyle = 'rgba(160,225,255,0.8)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(ox + t.x * tile + 3.5, oy + t.y * tile + 3.5, tile - 7, tile - 7);
    }
  }
  if (ui.attackTiles) {
    for (const [x, y] of ui.attackTiles) {
      ctx.strokeStyle = 'rgba(255,90,80,0.95)'; ctx.lineWidth = 3;
      const px = ox + x * tile, py = oy + y * tile, m = 7, L = 16;
      for (const [cx, cy, dx, dy] of [[px + m, py + m, 1, 1], [px + tile - m, py + m, -1, 1], [px + m, py + tile - m, 1, -1], [px + tile - m, py + tile - m, -1, -1]]) {
        ctx.beginPath(); ctx.moveTo(cx + dx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * L); ctx.stroke();
      }
    }
  }
  if (ui.pathPreview && ui.pathPreview.length > 1) {
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.setLineDash([2, 9]);
    ctx.beginPath();
    ui.pathPreview.forEach(([x, y], i) => {
      const [cx, cy] = tileCenter(x, y);
      i ? ctx.lineTo(cx, cy) : ctx.moveTo(cx, cy);
    });
    ctx.stroke(); ctx.setLineDash([]);
  }
  if (ui.hover) {
    const { x, y } = ui.hover;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
    ctx.strokeRect(ox + x * tile + 1.5, oy + y * tile + 1.5, tile - 3, tile - 3);
  }
  const active = state.active;
  if (active && active.alive) {
    const [cx, cy] = tileCenter(active.px, active.py);
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.ellipse(cx, cy + 27, 30, 10, 0, 0, 7); ctx.stroke();
    text(ctx, '▼', cx, cy - 62, 18, '#ffd166', 800, 'center');
  }
}

function drawTurnStrip(ctx, state) {
  panel(ctx, 28, 14, 760, 78);
  text(ctx, state.map.name, 44, 36, 19, '#ffd166', 700);
  text(ctx, `Round ${state.round} · ${state.objective}`, 44, 60, 13.5, DIM, 500);
  text(ctx, 'TURN ORDER →', 44, 80, 10.5, DIM, 700);
  const order = state.queue.slice(0, 7);
  order.forEach((unit, i) => {
    const x = 356 + i * 62, y = 50;
    const c = CLASSES[unit.classId];
    ctx.fillStyle = i === 0 ? 'rgba(255,209,102,0.28)' : 'rgba(255,255,255,0.06)';
    rr(ctx, x - 27, y - 30, 54, 62, 9); ctx.fill();
    ctx.strokeStyle = unit.side === 'party' ? '#ffd166' : '#ff5a50';
    ctx.lineWidth = i === 0 ? 3 : 1.5; ctx.stroke();
    drawUnitFigure(ctx, unit, x, y - 4, 0.5, 0);
    text(ctx, c.name.split(' ').pop(), x, y + 24, 10, i === 0 ? '#ffd166' : DIM, 700, 'center');
    void c;
  });
}

function drawSidePanel(ctx, state, ui) {
  const x = 812, w = 440;
  panel(ctx, x, 14, w, 78);
  text(ctx, 'EMBER GRID', x + 18, 38, 26, '#ffd166', 800);
  text(ctx, 'the last lantern ferry · 4:58 a.m.', x + 18, 66, 14, DIM, 500);
  text(ctx, `Keepers ${state.units.filter(u => u.alive && u.side === 'party').length}/4`, x + w - 18, 38, 16, '#7fd356', 700, 'right');
  text(ctx, `Ashen Tide ${state.units.filter(u => u.alive && u.side === 'foe').length} left`, x + w - 18, 62, 16, '#ff8a80', 700, 'right');

  panel(ctx, x, 104, w, 300);
  const focus = ui.focusUnit || state.active;
  if (focus) {
    const c = CLASSES[focus.classId];
    drawUnitFigure(ctx, focus, x + 52, 168, 1.15, 0);
    text(ctx, c.name, x + 96, 140, 23, c.color, 800);
    text(ctx, c.who, x + 96, 164, 14, DIM, 500);
    text(ctx, `HP ${focus.hp}/${focus.maxHp}   Move ${c.move}   Range ${c.range[0]}–${c.range[1]}   Speed ${c.speed}`, x + 18, 212, 16, INK, 700);
    text(ctx, `${c.verb}: ${c.dmg} dmg · ${c.hit}% base hit`, x + 18, 238, 16, INK, 600);
    wrap(ctx, c.blurb, x + 18, 266, w - 36, 15, DIM, 20);
    const status = [
      focus.marked > 0 ? '◎ MARKED — next keeper shot cannot miss' : '',
      focus.soaked > 0 ? 'OIL-SOAKED — fire will ignite it' : '',
      focus.burning > 0 ? 'BURNING — 4 dmg at its turn start' : '',
    ].filter(Boolean);
    status.forEach((s, i) => text(ctx, s, x + 18, 324 + i * 21, 15, '#ffb84d', 700));
    if (!ui.hoverTile) {
      text(ctx, 'Reeds = 35% cover · High bank ▲ = +1 range, +2 dmg', x + 18, 388, 13.5, DIM, 600);
    }
    if (ui.hoverTile) {
      const t = TILE[ui.hoverTile];
      text(ctx, `Tile: ${t.name}${t.cover ? ` · ${t.cover}% cover` : ''}${t.high ? ' · +1 range, +2 dmg' : ''}${isFinite(t.cost) && t.cost > 1 ? ' · slow (2 move)' : ''}`,
        x + 18, 390, 14, '#9fd8ff', 600);
    }
  }

  // Forecast / prompt panel
  panel(ctx, x, 416, w, 196, ui.forecast ? 'rgba(52,26,20,0.92)' : 'rgba(24,20,32,0.88)');
  if (ui.forecast) {
    const f = ui.forecast;
    text(ctx, '⚔ DAMAGE FORECAST — click again to strike', x + 18, 442, 16, '#ffd166', 800);
    text(ctx, `${f.attackerName} → ${f.defenderName}`, x + 18, 472, 20, INK, 800);
    text(ctx, `${f.hit}% to hit`, x + 18, 508, 30, f.hit >= 80 ? '#7fd356' : f.hit >= 55 ? '#ffb84d' : '#ff5a50', 800);
    text(ctx, `${f.dmg}±1 dmg${f.kills ? ' · LETHAL ☠' : ''}`, x + 196, 508, 22, INK, 800);
    let yy = 540;
    for (const r of f.reasons) { text(ctx, '· ' + r, x + 18, yy, 14.5, DIM, 600); yy += 20; }
    if (f.counter) text(ctx, `Counter if it survives: ${f.counter.hit}% for ${f.counter.dmg} dmg`, x + 18, yy + 2, 14.5, '#ff8a80', 700);
    else text(ctx, 'No counter — outside its range.', x + 18, yy + 2, 14.5, '#7fd356', 600);
  } else {
    text(ctx, ui.promptTitle || 'Your move', x + 18, 442, 18, '#ffd166', 800);
    wrap(ctx, ui.prompt || '', x + 18, 472, w - 36, 15.5, INK, 22);
  }

  panel(ctx, x, 624, w, 162);
  text(ctx, 'CONTROLS', x + 18, 646, 13, DIM, 800);
  const lines = [
    'Click blue tile: move · Click red foe: forecast, click again: strike',
    'Keeper: click marked foe / hurt ally · Space: wait · Esc: undo move',
    'Arrows/WASD: cursor · Enter: confirm · Tab: next keeper · M: mute',
    'Oil + ember arrow = fire. Mark + any shot = certain. Harpoon = pull.',
  ];
  lines.forEach((s, i) => text(ctx, s, x + 18, 672 + i * 24, 13.5, DIM, 500));
}

function drawLog(ctx, state) {
  panel(ctx, 28, 724, 760, 62);
  const lines = state.log.slice(-2);
  lines.forEach((s, i) => text(ctx, s, 44, 744 + i * 24, 15, i === lines.length - 1 ? INK : DIM, 600));
}

function drawFloaters(ctx, state, t) {
  for (const f of state.floaters) {
    const age = (t - f.born) / 1300;
    if (age > 1) continue;
    const [cx, cy] = tileCenter(f.x, f.y);
    ctx.globalAlpha = 1 - age * age;
    text(ctx, f.label, cx, cy - 46 - age * 44, f.big ? 30 : 21, f.color, 800, 'center');
    ctx.globalAlpha = 1;
  }
  for (const p of state.particles) {
    const age = (t - p.born) / p.life;
    if (age > 1) continue;
    ctx.globalAlpha = 1 - age;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x + p.vx * age, p.y + p.vy * age + 60 * age * age, p.r * (1 - age * 0.5), 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (state.projectile) {
    const p = state.projectile;
    const age = Math.min(1, (t - p.born) / p.dur);
    const x = p.x0 + (p.x1 - p.x0) * age;
    const y = p.y0 + (p.y1 - p.y0) * age - Math.sin(age * Math.PI) * 70;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill();
    ctx.strokeStyle = p.color; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x - (p.x1 - p.x0) * 0.06, y + 8); ctx.lineTo(x, y); ctx.stroke();
  }
}

function drawOverlay(ctx, state, t) {
  if (state.screen === 'title') {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
    g.addColorStop(0, 'rgba(16,14,34,0.93)'); g.addColorStop(1, 'rgba(40,20,26,0.96)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    text(ctx, 'EMBER GRID', VIEW.w / 2, 150, 84, '#ffd166', 800, 'center');
    text(ctx, 'the last lantern ferry · 4:58 a.m.', VIEW.w / 2, 212, 26, INK, 600, 'center');
    wrap(ctx, 'Fog takes the far bank and the Ashen Tide comes for the ferry. Four keepers, three maps, one grid: oil waits for fire, a lantern mark makes the next shot certain, and a harpoon drags brutes into the river. Every attack previews its damage — and the log explains every miss.',
      VIEW.w / 2 - 420, 268, 840, 19, DIM, 27);
    // the four keepers in a row, named
    ['keeper', 'harpooner', 'slinger', 'archer'].forEach((id, i) => {
      const fake = { classId: id, id: i + 1 };
      const cx = VIEW.w / 2 - 330 + i * 220;
      drawUnitFigure(ctx, fake, cx, 452, 1.7, t);
      text(ctx, CLASSES[id].name, cx, 528, 18, CLASSES[id].color, 800, 'center');
      text(ctx, CLASSES[id].verb, cx, 554, 15, DIM, 600, 'center');
    });
    const pulse = 0.75 + Math.sin(t / 350) * 0.25;
    ctx.globalAlpha = pulse;
    text(ctx, 'Click or press Enter to light the lanterns', VIEW.w / 2, 648, 26, '#ffe9a8', 800, 'center');
    ctx.globalAlpha = 1;
    text(ctx, 'Mouse + keyboard · sound on (M to mute) · no network, runs from its own files', VIEW.w / 2, 700, 15, DIM, 500, 'center');
  }
  if (state.screen === 'mapclear' || state.screen === 'victory' || state.screen === 'defeat') {
    ctx.fillStyle = 'rgba(14,12,26,0.88)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    const titles = { mapclear: 'THE BELL RINGS — MAP HELD', victory: 'DAWN. THE FERRY SAILS.', defeat: 'THE LANTERNS GO OUT' };
    text(ctx, titles[state.screen], VIEW.w / 2, 240, 54, state.screen === 'defeat' ? '#ff8a80' : '#ffd166', 800, 'center');
    wrap(ctx, state.endText || '', VIEW.w / 2 - 380, 310, 760, 19, INK, 27);
    const s = state.stats;
    text(ctx, `Rounds ${s.rounds} · Shots ${s.shots} · Hits ${s.hits} (${s.shots ? Math.round(100 * s.hits / s.shots) : 0}%) · Combos lit ${s.combos} · Keepers standing ${state.units.filter(u => u.alive && u.side === 'party').length}/4`,
      VIEW.w / 2, 440, 19, DIM, 700, 'center');
    if (state.screen === 'victory') text(ctx, `Grade: ${state.grade} — ${state.gradeText}`, VIEW.w / 2, 486, 24, '#ffe9a8', 800, 'center');
    const pulse = 0.75 + Math.sin(t / 350) * 0.25;
    ctx.globalAlpha = pulse;
    text(ctx, state.screen === 'mapclear' ? 'Click to cross to the next map' : 'Click to play again', VIEW.w / 2, 580, 25, '#ffe9a8', 800, 'center');
    ctx.globalAlpha = 1;
  }
}

export function draw(ctx, state, ui, t) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, '#232038'); g.addColorStop(0.55, '#33243a'); g.addColorStop(1, '#1c1a30');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // dawn glow on the horizon
  const dawn = ctx.createRadialGradient(1150, 60, 10, 1150, 60, 520);
  dawn.addColorStop(0, 'rgba(255,170,90,0.35)'); dawn.addColorStop(1, 'rgba(255,170,90,0)');
  ctx.fillStyle = dawn; ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) drawTile(ctx, state, x, y, t);
  drawOilAndFire(ctx, state, t);
  drawOverlays(ctx, state, ui);
  const sorted = [...state.units].filter(u => u.alive).sort((a, b) => a.py - b.py);
  for (const u of sorted) drawUnit(ctx, state, u, t);
  drawFloaters(ctx, state, t);
  drawTurnStrip(ctx, state);
  drawSidePanel(ctx, state, ui);
  drawLog(ctx, state);
  drawOverlay(ctx, state, t);
  void key;
}
