// Floßfahrt: Boote, Wellen am Rumpf, Spritzer, Kielwasser und der Strand am Ende.
// Boote: { x (Mitte), w (halbe Länge), deck (Höhe über dem Wasser), type }

import { clamp, lerp } from './util.js';
import { waterY } from './flat.js';

const TAU = Math.PI * 2;

// Reihenfolge der Boote, die man nacheinander trifft
export const BOAT_TYPES = ['ruderboot', 'kanu', 'schwan', 'ente', 'segelboot', 'luftmatratze', 'ruderboot'];
// Höhe des Decks über dem Wasser (Meter): darauf landen Pfeile und steht der Schütze
export const DECK = { floss: 0.42, ruderboot: 0.6, kanu: 0.5, schwan: 0.62, ente: 0.75, segelboot: 0.62, luftmatratze: 0.3 };

// sanftes Schaukeln; bei Dünung setzt die Wanderung b.bob (auf und ab) und b.roll (Neigung)
export function calmBob(b, t) { return Math.sin(t * 1.6 + b.x * 0.7) * 0.05; }
export function bobOf(b, t) { return b.bob != null ? b.bob : calmBob(b, t); }
// Deckhöhe bei x (mit Schaukeln und Neigung): darauf stecken Pfeile und Fahnen
export function deckAt(b, x, t) { return b.deck + bobOf(b, t) + (x - b.x) * Math.tan(b.roll || 0); }

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

// Rumpf: oben gerade (Deck), unten gerundet, Bug und Heck leicht hochgezogen
function hull(ctx, x0, x1, yd, depth, rise, col) {
  const xm = (x0 + x1) / 2;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(x0 - rise * 0.4, yd - rise);
  ctx.lineTo(x1 + rise * 0.4, yd - rise);
  ctx.quadraticCurveTo(x1, yd + depth, xm, yd + depth);
  ctx.quadraticCurveTo(x0, yd + depth, x0 - rise * 0.4, yd - rise);
  ctx.fill();
}

export function drawBoat(ctx, cam, b, t) {
  const k = cam.s;
  const bob = bobOf(b, t);
  const x0 = cam.sx(b.x - b.w), x1 = cam.sx(b.x + b.w), xm = cam.sx(b.x);
  const L = x1 - x0;
  const yd = cam.sy(b.deck + bob);
  const tilt = Math.sin(t * 1.3 + b.x) * 0.02 - (b.roll || 0);
  ctx.save();
  ctx.translate(xm, yd);
  ctx.rotate(tilt);
  ctx.translate(-xm, -yd);
  if (b.alpha != null) ctx.globalAlpha = b.alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (b.type) {
    case 'floss': {
      // Stämme von der Seite, mit Seilen zusammengebunden
      ctx.fillStyle = '#7a4e28';
      rr(ctx, x0 + k * 0.05, yd + k * 0.24, L - k * 0.1, k * 0.36, k * 0.18); ctx.fill();
      ctx.fillStyle = '#8a5a30';
      rr(ctx, x0, yd + k * 0.02, L, k * 0.36, k * 0.18); ctx.fill();
      ctx.fillStyle = '#a8713f';
      rr(ctx, x0 + k * 0.08, yd - k * 0.06, L - k * 0.16, k * 0.28, k * 0.14); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      rr(ctx, x0 + k * 0.2, yd - k * 0.02, L - k * 0.4, k * 0.06, k * 0.03); ctx.fill();
      ctx.fillStyle = '#e9d6a6';
      for (const u of [0.15, 0.5, 0.85]) ctx.fillRect(x0 + L * u - k * 0.05, yd - k * 0.06, k * 0.1, k * 0.42);
      // Stammenden
      ctx.fillStyle = '#c99a62';
      ctx.beginPath(); ctx.ellipse(x0 + k * 0.02, yd + k * 0.2, k * 0.08, k * 0.16, 0, 0, TAU); ctx.fill();
      // Mast mit Wimpel und ein Fass
      const mx = x0 + L * 0.22;
      ctx.strokeStyle = '#6e4626';
      ctx.lineWidth = Math.max(2, k * 0.08);
      ctx.beginPath(); ctx.moveTo(mx, yd); ctx.lineTo(mx, yd - k * 2.2); ctx.stroke();
      const wv = Math.sin(t * 4) * k * 0.08;
      ctx.fillStyle = '#e0483e';
      ctx.beginPath(); ctx.moveTo(mx, yd - k * 2.2); ctx.quadraticCurveTo(mx - k * 0.5, yd - k * 2.1 + wv, mx - k * 0.95, yd - k * 2.0 + wv); ctx.lineTo(mx, yd - k * 1.8); ctx.fill();
      ctx.fillStyle = '#7a4e2c';
      rr(ctx, x0 + L * 0.72, yd - k * 0.55, k * 0.42, k * 0.55, k * 0.1); ctx.fill();
      ctx.fillStyle = '#5a5f66';
      ctx.fillRect(x0 + L * 0.72, yd - k * 0.45, k * 0.42, k * 0.06);
      ctx.fillRect(x0 + L * 0.72, yd - k * 0.16, k * 0.42, k * 0.06);
      break;
    }
    case 'kanu': {
      hull(ctx, x0, x1, yd, k * (b.deck + 0.3), k * 0.22, '#d9543c');
      ctx.fillStyle = '#f08a5a';
      ctx.beginPath(); ctx.moveTo(x0 - k * 0.09, yd - k * 0.22); ctx.lineTo(x1 + k * 0.09, yd - k * 0.22); ctx.lineTo(x1, yd - k * 0.12); ctx.lineTo(x0, yd - k * 0.12); ctx.fill();
      ctx.strokeStyle = '#8a5a30';
      ctx.lineWidth = Math.max(2, k * 0.07);
      ctx.beginPath(); ctx.moveTo(x0 + L * 0.35, yd - k * 0.5); ctx.lineTo(x0 + L * 0.8, yd + k * 0.25); ctx.stroke();
      ctx.fillStyle = '#8a5a30';
      ctx.beginPath(); ctx.ellipse(x0 + L * 0.82, yd + k * 0.3, k * 0.12, k * 0.26, -0.9, 0, TAU); ctx.fill();
      break;
    }
    case 'ruderboot': {
      hull(ctx, x0, x1, yd, k * (b.deck + 0.35), k * 0.14, '#f4f1ea');
      ctx.fillStyle = '#3f7fd6';
      ctx.beginPath(); ctx.moveTo(x0 - k * 0.05, yd - k * 0.1); ctx.lineTo(x1 + k * 0.05, yd - k * 0.1); ctx.lineTo(x1 - L * 0.02, yd + k * 0.02); ctx.lineTo(x0 + L * 0.02, yd + k * 0.02); ctx.fill();
      ctx.fillStyle = '#d0483c';
      ctx.beginPath(); ctx.moveTo(x0 + L * 0.05, yd + k * 0.3); ctx.lineTo(x1 - L * 0.05, yd + k * 0.3); ctx.lineTo(x1 - L * 0.1, yd + k * 0.42); ctx.lineTo(x0 + L * 0.1, yd + k * 0.42); ctx.fill();
      const ow = Math.sin(t * 1.2 + b.x) * 0.1;
      ctx.strokeStyle = '#9a6a3e';
      ctx.lineWidth = Math.max(2, k * 0.06);
      ctx.beginPath(); ctx.moveTo(xm - L * 0.05, yd - k * 0.3); ctx.lineTo(xm + L * (0.25 + ow), yd + k * 0.5); ctx.stroke();
      ctx.fillStyle = '#9a6a3e';
      ctx.beginPath(); ctx.ellipse(xm + L * (0.27 + ow), yd + k * 0.55, k * 0.09, k * 0.22, -0.7, 0, TAU); ctx.fill();
      break;
    }
    case 'schwan': {
      hull(ctx, x0, x1, yd, k * (b.deck + 0.3), k * 0.1, '#ffffff');
      // Flügel an der Seite
      ctx.fillStyle = '#eef0f4';
      ctx.beginPath(); ctx.moveTo(x0 + L * 0.15, yd - k * 0.1);
      ctx.quadraticCurveTo(x0 + L * 0.35, yd - k * 0.7, x0 + L * 0.75, yd - k * 0.2);
      ctx.quadraticCurveTo(x0 + L * 0.45, yd + k * 0.25, x0 + L * 0.15, yd - k * 0.1); ctx.fill();
      ctx.strokeStyle = '#d5d9e0';
      ctx.lineWidth = Math.max(1, k * 0.03);
      for (const u of [0.35, 0.5, 0.62]) { ctx.beginPath(); ctx.moveTo(x0 + L * u, yd - k * 0.35); ctx.lineTo(x0 + L * (u - 0.08), yd - k * 0.02); ctx.stroke(); }
      // Hals und Kopf vorn
      const nx = x1 - L * 0.06;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(3, k * 0.26);
      ctx.beginPath(); ctx.moveTo(nx, yd); ctx.quadraticCurveTo(nx + k * 0.55, yd - k * 0.9, nx + k * 0.1, yd - k * 1.5); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(nx + k * 0.15, yd - k * 1.6, k * 0.2, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ff8a2a';
      ctx.beginPath(); ctx.moveTo(nx + k * 0.3, yd - k * 1.66); ctx.lineTo(nx + k * 0.68, yd - k * 1.56); ctx.lineTo(nx + k * 0.3, yd - k * 1.5); ctx.fill();
      ctx.fillStyle = '#26222b';
      ctx.beginPath(); ctx.arc(nx + k * 0.2, yd - k * 1.65, k * 0.04, 0, TAU); ctx.fill();
      break;
    }
    case 'ente': {
      // riesige Badeente
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.ellipse(xm - L * 0.05, yd + k * 0.62, L * 0.52, k * 0.66, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x0 - L * 0.02, yd + k * 0.3); ctx.quadraticCurveTo(x0 - L * 0.1, yd - k * 0.35, x0 + L * 0.08, yd - k * 0.05); ctx.lineTo(x0 + L * 0.18, yd + k * 0.4); ctx.fill();
      ctx.fillStyle = '#f5c22a';
      ctx.beginPath(); ctx.ellipse(xm - L * 0.12, yd + k * 0.42, L * 0.22, k * 0.24, -0.15, 0, TAU); ctx.fill();
      const hx = x1 - L * 0.05, hy = yd - k * 0.45;
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.arc(hx, hy, k * 0.6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ff8a2a';
      ctx.beginPath(); ctx.ellipse(hx + k * 0.62, hy + k * 0.12, k * 0.32, k * 0.13, 0.1, 0, TAU); ctx.fill();
      ctx.fillStyle = '#26222b';
      ctx.beginPath(); ctx.arc(hx + k * 0.22, hy - k * 0.15, k * 0.09, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(hx + k * 0.25, hy - k * 0.18, k * 0.03, 0, TAU); ctx.fill();
      break;
    }
    case 'segelboot': {
      hull(ctx, x0, x1, yd, k * (b.deck + 0.35), k * 0.18, '#2f5f9e');
      ctx.fillStyle = '#f4f1ea';
      ctx.fillRect(x0 + L * 0.05, yd - k * 0.12, L * 0.9, k * 0.07);
      const mx = x0 + L * 0.42;
      ctx.strokeStyle = '#6e4626';
      ctx.lineWidth = Math.max(2, k * 0.08);
      ctx.beginPath(); ctx.moveTo(mx, yd); ctx.lineTo(mx, yd - k * 3.2); ctx.stroke();
      const bl = Math.sin(t * 0.9) * k * 0.08;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(mx + k * 0.06, yd - k * 3.1); ctx.quadraticCurveTo(mx + L * 0.35 + bl, yd - k * 1.6, mx + L * 0.5, yd - k * 0.35); ctx.lineTo(mx + k * 0.06, yd - k * 0.35); ctx.fill();
      ctx.fillStyle = '#f2ece0';
      ctx.beginPath(); ctx.moveTo(mx - k * 0.06, yd - k * 2.7); ctx.lineTo(mx - L * 0.32, yd - k * 0.4); ctx.lineTo(mx - k * 0.06, yd - k * 0.4); ctx.fill();
      ctx.fillStyle = '#e0483e';
      ctx.beginPath(); ctx.moveTo(mx, yd - k * 3.2); ctx.lineTo(mx - k * 0.5, yd - k * 3.08 + Math.sin(t * 4) * k * 0.05); ctx.lineTo(mx, yd - k * 2.95); ctx.fill();
      break;
    }
    case 'luftmatratze': {
      const y0 = yd - k * 0.12, h = k * 0.32;
      const n = Math.max(4, Math.round(L / (k * 0.45)));
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = i % 2 ? '#ffffff' : '#ff7aa8';
        rr(ctx, x0 + (L / n) * i - 1, y0, L / n + 2, h, h * 0.5); ctx.fill();
      }
      ctx.fillStyle = '#ff9ec0';
      rr(ctx, x1 - L * 0.16, y0 - k * 0.12, L * 0.16, h * 0.6, h * 0.3); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      rr(ctx, x0 + k * 0.1, y0 + h * 0.12, L - k * 0.2, h * 0.18, h * 0.09); ctx.fill();
      break;
    }
  }
  ctx.restore();
}

// Wasser vor dem Rumpf: lässt die Boote im Wasser liegen
export function drawWaterFront(ctx, cam, boats, th, t, terrain) {
  const k = cam.s;
  ctx.save();
  for (const b of boats) {
    if (b.gone) continue;
    const xa = b.x - b.w - 0.6, xb = b.x + b.w + 0.6;
    const sa = cam.sx(xa), sb = cam.sx(xb);
    if (sb < -20 || sa > cam.W + 20) continue;
    const pts = [];
    const n = Math.max(6, Math.ceil((sb - sa) / 6));
    for (let i = 0; i <= n; i++) {
      const x = lerp(xa, xb, i / n);
      pts.push([cam.sx(x), waterY(cam, x, t, terrain) + k * 0.06]);
    }
    const yl = Math.max(...pts.map((p) => p[1]));
    const g = ctx.createLinearGradient(0, pts[0][1], 0, pts[0][1] + k * 0.6);
    g.addColorStop(0, hexA(th.ground.top, 0.82));
    g.addColorStop(1, hexA(th.ground.top, 0.95));
    ctx.fillStyle = g;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.lineTo(sb, yl + k * 0.7);
    ctx.lineTo(sa, yl + k * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = clamp(k * 0.06, 1.5, 3);
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.stroke();
  }
  ctx.restore();
}

// Kielwasser hinter einem fahrenden Boot
export function drawWake(ctx, cam, b, t, amount, terrain) {
  if (amount <= 0.02) return;
  const k = cam.s;
  const sw = (x) => (terrain && terrain.swell ? terrain.swell(x) : 0);
  const xs = cam.sx(b.x - b.w);
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${0.65 * amount})`;
  ctx.lineWidth = clamp(k * 0.06, 1.5, 3);
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const ph = (t * 1.8 + i / 4) % 1;
    const x = xs - ph * k * 3.2;
    const y = cam.sy(sw(cam.wx(x)));
    const len = k * (0.5 + ph * 0.6);
    ctx.globalAlpha = 1 - ph;
    ctx.beginPath(); ctx.moveTo(x, y + k * 0.02); ctx.lineTo(x - len, y + k * (0.04 + ph * 0.1)); ctx.stroke();
  }
  const bow = cam.sx(b.x + b.w), y = cam.sy(sw(b.x + b.w));
  ctx.globalAlpha = amount;
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.arc(bow + k * (0.1 + i * 0.12), y - k * (0.04 + Math.abs(Math.sin(t * 9 + i)) * 0.12), k * 0.06, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// Spritzer und Ringe, wenn ein Pfeil ins Wasser fällt
export function drawSplash(ctx, cam, s, t, terrain) {
  const age = t - s.t;
  if (age < 0 || age > 1.4) return;
  const k = cam.s;
  const x = cam.sx(s.x), y = cam.sy(terrain && terrain.swell ? terrain.swell(s.x) : 0);
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - age / 1.4)})`;
  ctx.lineWidth = clamp(k * 0.05, 1.2, 2.5);
  for (const d of [0, 0.3]) {
    const a = age - d;
    if (a <= 0) continue;
    ctx.beginPath(); ctx.ellipse(x, y + k * 0.03, k * (0.2 + a * 1.4), k * (0.05 + a * 0.18), 0, 0, TAU); ctx.stroke();
  }
  if (age < 0.7) {
    ctx.fillStyle = `rgba(255,255,255,${0.9 * (1 - age / 0.7)})`;
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.32;
      const v = k * (2.6 + (i % 3) * 0.7);
      const px = x + Math.cos(a) * v * age, py = y + Math.sin(a) * v * age + 0.5 * k * 9 * age * age;
      ctx.beginPath(); ctx.arc(px, py, k * 0.07, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

// Strand am Ende: Palmen, Sonnenschirm, Liegestuhl (leer, bis der Schütze sich hineinlegt),
// Sandburg und eine Krabbe. chairX: wo der Liegestuhl steht.
// opt (Urlaub): { crab: { x, dance, carry, hop }, castle (0..5 Baustufe), castleX, flat (0..1 eingeebnet), shovelOut }
export function drawBeach(ctx, cam, terrain, chairX, t, lounging, opt = {}) {
  const k = cam.s;
  const at = (x) => [cam.sx(x), cam.sy(terrain.floor(x))];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Palmen
  for (const [dx, h, lean] of [[6.8, 4.8, 0.8], [9.6, 4.0, -0.6], [12.5, 5.2, 0.5]]) {
    const [x, y] = at(chairX + dx);
    palm(ctx, x, y, k, h, lean, t, dx);
  }
  // Handtuch
  {
    const [x, y] = at(chairX + 2.8);
    ctx.fillStyle = '#5ab0e6';
    ctx.beginPath(); ctx.ellipse(x, y + k * 0.02, k * 1.0, k * 0.09, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - k * 0.5, y - k * 0.04, k * 0.16, k * 0.1);
    ctx.fillRect(x + k * 0.1, y - k * 0.04, k * 0.16, k * 0.1);
  }
  // Sandburg (wächst beim Bauen) mit Eimer und Schaufel daneben
  {
    const cxw = opt.castleX != null ? opt.castleX : chairX + 4.8;
    const [sx, sy] = at(cxw);
    drawCastle(ctx, sx, sy, k, opt.castle != null ? opt.castle : 5, t, opt.flat || 0);
    const [bx, by] = at(cxw + 1.35);
    ctx.fillStyle = '#ff6a3d';
    ctx.beginPath(); ctx.moveTo(bx - k * 0.22, by - k * 0.45); ctx.lineTo(bx + k * 0.22, by - k * 0.45); ctx.lineTo(bx + k * 0.16, by); ctx.lineTo(bx - k * 0.16, by); ctx.fill();
    ctx.fillStyle = '#e8552c';
    ctx.fillRect(bx - k * 0.23, by - k * 0.48, k * 0.46, k * 0.07);
    ctx.strokeStyle = '#e8552c';
    ctx.lineWidth = Math.max(1, k * 0.03);
    ctx.beginPath(); ctx.arc(bx, by - k * 0.45, k * 0.2, Math.PI, TAU); ctx.stroke();
    if (!opt.shovelOut) {
      ctx.strokeStyle = '#2f8fd6';
      ctx.lineWidth = Math.max(1.5, k * 0.05);
      ctx.beginPath(); ctx.moveTo(bx + k * 0.35, by - k * 0.75); ctx.lineTo(bx + k * 0.42, by - k * 0.15); ctx.stroke();
      ctx.fillStyle = '#2f8fd6';
      ctx.beginPath(); ctx.ellipse(bx + k * 0.43, by - k * 0.1, k * 0.1, k * 0.14, 0.1, 0, TAU); ctx.fill();
    }
  }
  // Krabbe läuft hin und her (oder macht im Urlaub mit)
  {
    const c = opt.crab || {};
    if (!c.hidden) {
      const cx = c.x != null ? c.x : chairX + 2.4 + Math.sin(t * 0.5) * 0.9;
      const [x, y] = at(cx);
      drawCrab(ctx, x, y - (c.hop || 0) * k, k, t, c);
    }
  }
  // Sonnenschirm
  {
    const [x, y] = at(chairX - 0.6);
    ctx.strokeStyle = '#f4f1ea';
    ctx.lineWidth = Math.max(2, k * 0.07);
    ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.lineTo(x + k * 0.25, y - k * 3.2); ctx.stroke();
    const cx = x + k * 0.25, cy = y - k * 3.2;
    const R = k * 1.9;
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a0 = Math.PI + (i / n) * Math.PI, a1 = Math.PI + ((i + 1) / n) * Math.PI;
      ctx.fillStyle = i % 2 ? '#ffffff' : '#ff6a5a';
      ctx.beginPath(); ctx.moveTo(cx, cy - k * 0.1);
      ctx.lineTo(cx + Math.cos(a0) * R, cy + k * 0.35);
      ctx.quadraticCurveTo(cx + Math.cos((a0 + a1) / 2) * R * 0.95, cy + k * 0.2, cx + Math.cos(a1) * R, cy + k * 0.35);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#ff6a5a';
    ctx.beginPath(); ctx.arc(cx, cy - k * 0.1, k * 0.1, 0, TAU); ctx.fill();
  }
  // leerer Liegestuhl
  if (!lounging) {
    const [x, y] = at(chairX);
    const wood = '#9a6a3e';
    const P = (dx, dy) => [x + dx * k * 1.4, y - dy * k * 1.4];
    const seg = (a, b, col, w) => { ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, w * k * 1.4); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); };
    seg(P(-0.75, 0), P(-0.45, 1.05), wood, 0.06);
    seg(P(-0.1, 0), P(-0.3, 0.42), wood, 0.06);
    seg(P(0.6, 0), P(0.75, 0.38), wood, 0.06);
    seg(P(-0.5, 0.42), P(0.75, 0.42), wood, 0.05);
    const cloth = [[-0.52, 1.1], [-0.12, 0.36], [0.8, 0.46]];
    for (let i = 0; i < 2; i++) {
      const [a, b] = [cloth[i], cloth[i + 1]];
      for (let s = 0; s < 4; s++) {
        const q0 = [lerp(a[0], b[0], s / 4), lerp(a[1], b[1], s / 4)], q1 = [lerp(a[0], b[0], (s + 1) / 4), lerp(a[1], b[1], (s + 1) / 4)];
        seg(P(...q0), P(...q1), s % 2 ? '#ffffff' : '#ff6a5a', 0.14);
      }
    }
  }
  ctx.restore();
}

// Krabbe an (x, y) in Pixeln; c: { dance, carry, fast }
export function drawCrab(ctx, x, y, k, t, c = {}) {
  const step = Math.sin(t * (c.fast ? 22 : 12)) * k * 0.04;
  const dz = c.dance ? Math.sin(t * 13) : 0;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#d9483c';
  ctx.lineWidth = Math.max(1, k * 0.04);
  for (const s of [-1, 1]) for (const i of [0, 1, 2]) {
    ctx.beginPath(); ctx.moveTo(x + s * k * 0.1, y - k * 0.12); ctx.lineTo(x + s * k * (0.22 + i * 0.05), y - k * 0.05 + (i % 2 ? step : -step)); ctx.lineTo(x + s * k * (0.26 + i * 0.05), y); ctx.stroke();
  }
  const by = y - k * 0.15 - Math.abs(dz) * k * 0.06;
  ctx.fillStyle = '#e8574a';
  ctx.beginPath(); ctx.ellipse(x, by, k * 0.2, k * 0.12, dz * 0.15, 0, TAU); ctx.fill();
  // Scheren: beim Tanzen im Takt hoch, beim Tragen oben
  for (const s of [-1, 1]) {
    const up = c.dance ? 0.2 + (s * dz > 0 ? 0.12 : 0) : c.carry ? 0.18 : 0;
    ctx.beginPath(); ctx.arc(x + s * k * 0.26, by - k * (0.17 + up), k * 0.08, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + s * k * 0.07, by - k * 0.15, k * 0.045, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#26222b';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + s * k * 0.07, by - k * 0.15, k * 0.02, 0, TAU); ctx.fill(); }
  ctx.restore();
}

// Sandburg in Stufen: 0 nichts, 1 Haufen, 2 Sockel, 3 Türme, 4 Zinnen und Tor, 5 Fahnen und Muscheln.
// Zwischenwerte lassen die nächste Stufe wachsen; flat (0..1) ebnet sie ein.
export function drawCastle(ctx, sx, sy, k, stage, t, flat = 0) {
  if (stage <= 0.01) return;
  const S = '#e3c27e', D = '#cfa964', L = '#efd49a';
  const g = (i) => clamp(stage - i, 0, 1);
  ctx.save();
  if (flat > 0) {
    ctx.translate(sx, sy);
    ctx.scale(1 + flat * 0.6, 1 - flat * 0.85);
    ctx.translate(-sx, -sy);
  }
  const g1 = g(0);
  ctx.fillStyle = D;
  ctx.beginPath(); ctx.ellipse(sx, sy, k * 1.05 * g1, k * 0.32 * g1, 0, Math.PI, TAU); ctx.fill();
  const g2 = g(1);
  if (g2 > 0) {
    const h = k * 0.55 * g2;
    ctx.fillStyle = S;
    ctx.fillRect(sx - k * 0.75, sy - h, k * 1.5, h);
    ctx.fillStyle = L;
    ctx.fillRect(sx - k * 0.75, sy - h, k * 1.5, k * 0.06);
  }
  const g3 = g(2);
  if (g3 > 0) {
    ctx.fillStyle = S;
    for (const dx of [-0.62, 0.62]) {
      const h = k * (0.55 + 0.5 * g3);
      ctx.fillRect(sx + dx * k - k * 0.2, sy - h, k * 0.4, h);
    }
    const h = k * (0.55 + 0.85 * g3);
    ctx.fillRect(sx - k * 0.25, sy - h, k * 0.5, h);
  }
  const g4 = g(3);
  if (g4 > 0) {
    ctx.globalAlpha = g4;
    ctx.fillStyle = S;
    const zin = (x0, w, y, n) => { for (let i = 0; i < n; i++) ctx.fillRect(x0 + (w / n) * i + (w / n) * 0.15, y - k * 0.14, (w / n) * 0.7, k * 0.15); };
    zin(sx - k * 0.82, k * 0.4, sy - k * 1.05, 2);
    zin(sx + k * 0.42, k * 0.4, sy - k * 1.05, 2);
    zin(sx - k * 0.25, k * 0.5, sy - k * 1.4, 3);
    ctx.fillStyle = '#9a7a48';
    ctx.beginPath(); ctx.moveTo(sx - k * 0.14, sy); ctx.lineTo(sx - k * 0.14, sy - k * 0.26); ctx.arc(sx, sy - k * 0.26, k * 0.14, Math.PI, TAU); ctx.lineTo(sx + k * 0.14, sy); ctx.fill();
    for (const dx of [-0.62, 0.62]) ctx.fillRect(sx + dx * k - k * 0.05, sy - k * 0.82, k * 0.1, k * 0.14);
    ctx.fillRect(sx - k * 0.05, sy - k * 1.12, k * 0.1, k * 0.16);
    ctx.globalAlpha = 1;
  }
  const g5 = g(4);
  if (g5 > 0) {
    const fl = (x, y, col, ph) => {
      const hh = k * 0.5 * g5;
      ctx.strokeStyle = '#6e4626';
      ctx.lineWidth = Math.max(1, k * 0.03);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - hh); ctx.stroke();
      const w = Math.sin(t * 5 + ph) * k * 0.04;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(x, y - hh); ctx.lineTo(x + k * 0.32 * g5, y - hh + k * 0.08 + w); ctx.lineTo(x, y - hh + k * 0.17); ctx.fill();
    };
    fl(sx, sy - k * 1.54, '#e0483e', 0);
    fl(sx - k * 0.62, sy - k * 1.19, '#2f8fd6', 1);
    fl(sx + k * 0.62, sy - k * 1.19, '#ffd23f', 2);
    ctx.fillStyle = '#ffb3c4';
    for (const dx of [-0.45, 0.35]) { ctx.beginPath(); ctx.arc(sx + dx * k, sy - k * 0.32, k * 0.07 * g5, Math.PI, TAU); ctx.fill(); }
    ctx.fillStyle = '#fff4dc';
    ctx.beginPath(); ctx.arc(sx + k * 0.05, sy - k * 0.62, k * 0.06 * g5, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function palm(ctx, x, y, k, h, lean, t, seed) {
  const tx = x + lean * k, ty = y - h * k;
  ctx.strokeStyle = '#9a7048';
  ctx.lineWidth = Math.max(2, k * 0.24);
  ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.quadraticCurveTo(x - lean * k * 0.4, y - h * k * 0.5, tx, ty); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = Math.max(1, k * 0.05);
  for (let q = 1; q < 8; q++) {
    const u = q / 8;
    const px = (1 - u) * (1 - u) * x + 2 * u * (1 - u) * (x - lean * k * 0.4) + u * u * tx;
    const py = (1 - u) * (1 - u) * y + 2 * u * (1 - u) * (y - h * k * 0.5) + u * u * ty;
    ctx.beginPath(); ctx.moveTo(px - k * 0.12, py); ctx.lineTo(px + k * 0.12, py - k * 0.04); ctx.stroke();
  }
  const sw = Math.sin(t * 1.2 + seed) * k * 0.12;
  for (const [dx, dy, dark] of [[-1.7, 0.6, 0], [-1.2, -0.35, 1], [-0.1, -0.75, 0], [1.1, -0.4, 1], [1.75, 0.55, 0], [0.5, 0.85, 1], [-0.7, 0.9, 1]]) {
    ctx.fillStyle = dark ? '#3c8a4c' : '#4ca35c';
    const ex = tx + dx * k + sw, ey = ty + dy * k;
    const mx = tx + dx * k * 0.5, my = ty - k * 0.5 + dy * k * 0.2;
    ctx.beginPath(); ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(mx, my - k * 0.25, ex, ey);
    ctx.quadraticCurveTo(mx, my + k * 0.12, tx, ty + k * 0.05);
    ctx.fill();
  }
  ctx.fillStyle = '#6b4a2c';
  ctx.beginPath(); ctx.arc(tx - k * 0.14, ty + k * 0.14, k * 0.15, 0, TAU); ctx.arc(tx + k * 0.14, ty + k * 0.16, k * 0.15, 0, TAU); ctx.fill();
}

function hexA(h, a) {
  let s = h.replace('#', '');
  if (s.length === 3) s = s.split('').map((x) => x + x).join('');
  return `rgba(${parseInt(s.slice(0, 2), 16)},${parseInt(s.slice(2, 4), 16)},${parseInt(s.slice(4, 6), 16)},${a})`;
}
