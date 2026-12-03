// 2D-Seitenansicht: Kamera, Himmel, Parallax-Schichten, Gelände mit Deko, Schütze, Pfeile, Partikel.
// Alles wird mit Canvas-Pfaden gezeichnet, ohne Bilder: flach, ruhig, mit Tiefe durch Dunst.

import { clamp, lerp, rng, makeNoise, fbm, smooth, css, shade, easeOut } from './util.js';

export const SC = 1.4; // Größe der Figur (Faktor auf Meter)
const TAU = Math.PI * 2;

// ---------- Kamera ----------
export class Cam2D {
  constructor() {
    this.x = 0;   // Weltpunkt in Bildschirmmitte (horizontal)
    this.y = 0;   // Welthöhe, die auf gy*H liegt
    this.s = 30;  // Pixel pro Meter
    this.gy = 0.7;
    this.W = 800;
    this.H = 600;
  }
  sx(x) { return this.W / 2 + (x - this.x) * this.s; }
  sy(y) { return this.H * this.gy - (y - this.y) * this.s; }
  wx(sx) { return this.x + (sx - this.W / 2) / this.s; }
  // Bezugsmaßstab für die Parallaxe (unabhängig vom Zoom, damit der Hintergrund beim Zoomen nicht rutscht)
  get ref() { return this.H / 22; }
}

// Ganzzahliger Hash → [0,1)
export function hash(i, s) {
  let h = (Math.imul(i | 0, 374761393) + Math.imul(s | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const mod = (a, n) => ((a % n) + n) % n;

// ---------- Theme-Cache (Rauschen, Wolken, Sterne) ----------
const CACHE = new WeakMap();
function prep(th) {
  let c = CACHE.get(th);
  if (c) return c;
  c = { layers: [], clouds: [], stars: [], fg: makeNoise(rng(4242)) };
  for (const L of th.layers) {
    const r = rng(L.seed || 1);
    c.layers.push({ n1: makeNoise(r), n2: makeNoise(r) });
  }
  const r = rng(99);
  const cn = (th.clouds && th.clouds.n) || 0;
  for (let i = 0; i < cn; i++) {
    const puffs = [];
    const np = 3 + Math.floor(r() * 3);
    for (let k = 0; k < np; k++) {
      const rr = 0.13 + r() * 0.12;
      puffs.push([(k / (np - 1) - 0.5) * 0.62 + (r() - 0.5) * 0.08, rr]);
    }
    c.clouds.push({ u: (i + r() * 0.7) / cn, v: r(), w: 0.06 + r() * 0.07, puffs, spd: 0.6 + r() * 0.8 });
  }
  for (let i = 0; i < (th.stars || 0); i++) c.stars.push({ u: r(), v: Math.pow(r(), 1.4) * 0.62, s: 0.5 + r() * 1.3, ph: r() * TAU });
  CACHE.set(th, c);
  return c;
}

// ---------- Himmel ----------
function drawSky(ctx, W, H, th) {
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  for (const [o, col] of th.sky) g.addColorStop(o, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function drawCelestial(ctx, W, H, th, t) {
  const b = th.sun || th.moon;
  if (!b) return;
  const x = W * b.x, y = H * b.y, r = H * b.r;
  const g = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 7);
  g.addColorStop(0, hexA(b.glow, b.glowA));
  g.addColorStop(1, hexA(b.glow, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r * 7, y - r * 7, r * 14, r * 14);
  ctx.fillStyle = b.color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  if (th.moon) {
    ctx.fillStyle = 'rgba(150,165,190,0.22)';
    ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.2, r * 0.22, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(x + r * 0.28, y + r * 0.3, r * 0.15, 0, TAU); ctx.fill();
  }
}

function drawStars(ctx, W, H, th, t) {
  const c = prep(th);
  ctx.fillStyle = '#ffffff';
  for (const s of c.stars) {
    const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.7 + s.ph));
    ctx.globalAlpha = a * 0.9;
    ctx.fillRect(s.u * W, s.v * H, s.s, s.s);
  }
  ctx.globalAlpha = 1;
}

function drawAurora(ctx, W, H, th, t) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  th.aurora.forEach((col, k) => {
    const top = [], bot = [];
    for (let sx = -20; sx <= W + 20; sx += 18) {
      const u = sx / W;
      const yb = H * (0.3 + 0.07 * k + 0.05 * Math.sin(u * 5 + t * 0.17 + k * 1.7) + 0.025 * Math.sin(u * 13 - t * 0.31 + k));
      bot.push([sx, yb]);
      top.push([sx, yb - H * (0.14 + 0.06 * Math.sin(u * 7 + t * 0.23 + k * 2.3))]);
    }
    const g = ctx.createLinearGradient(0, H * 0.08, 0, H * 0.45);
    g.addColorStop(0, hexA(col, 0));
    g.addColorStop(0.75, hexA(col, 0.16 - k * 0.03));
    g.addColorStop(1, hexA(col, 0.02));
    ctx.fillStyle = g;
    ctx.beginPath();
    top.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    for (let i = bot.length - 1; i >= 0; i--) ctx.lineTo(bot[i][0], bot[i][1]);
    ctx.closePath();
    ctx.fill();
  });
  ctx.restore();
}

function drawClouds(ctx, W, H, th, t, off) {
  const c = prep(th);
  if (!c.clouds.length) return;
  const cl = th.clouds;
  const pad = W * 0.25;
  const wrap = W + pad * 2;
  for (const k of c.clouds) {
    const w = k.w * Math.max(W, H);
    const x = mod(k.u * wrap - off * 0.04 - t * 4 * k.spd, wrap) - pad;
    const y = H * lerp(cl.y[0], cl.y[1], k.v);
    ctx.globalAlpha = cl.alpha;
    // Schattenseite unten, dann helle Wolke darüber
    ctx.fillStyle = cl.shade;
    cloudShape(ctx, x, y + w * 0.05, w, k.puffs);
    ctx.fillStyle = cl.color;
    cloudShape(ctx, x, y, w, k.puffs);
  }
  ctx.globalAlpha = 1;
}
function cloudShape(ctx, x, y, w, puffs) {
  const h = w * 0.16;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x - w / 2, y - h, w, h, h / 2);
  else ctx.rect(x - w / 2, y - h, w, h);
  for (const [dx, rr] of puffs) {
    const r = rr * w;
    ctx.moveTo(x + dx * w + r, y - h * 0.6);
    ctx.arc(x + dx * w, y - h * 0.6, r, 0, TAU);
  }
  ctx.fill();
}

function drawBirds(ctx, W, H, th, t) {
  if (!th.birds) return;
  ctx.strokeStyle = th.birds;
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  for (let f = 0; f < 2; f++) {
    const period = 38 + f * 17;
    const ph = mod(t + f * 21, period) / period;
    if (ph > 0.55) continue;
    const bx = -60 + ph / 0.55 * (W + 120);
    const by = H * (0.2 + f * 0.09) + Math.sin(t * 0.4 + f) * 10;
    for (let i = 0; i < 3 + f; i++) {
      const x = bx - i * 16 - (i % 2) * 6, y = by + i * 7 * (i % 2 ? 1 : -0.6);
      const flap = Math.sin(t * 7 + i * 1.3) * 3.5;
      const s = th.gulls ? 7 : 5;
      ctx.beginPath();
      ctx.moveTo(x - s, y - flap);
      ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.4, x, y);
      ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.4, x + s, y - flap);
      ctx.stroke();
    }
  }
}

// ---------- Parallax-Schichten ----------
function layerShape(L, c, u) {
  switch (L.kind) {
    case 'peaks': {
      let v = 0;
      const j0 = Math.floor(u);
      for (let j = j0 - 1; j <= j0 + 1; j++) {
        if (L.single && hash(j, L.seed + 3) > 0.45) continue;
        const cx = j + 0.2 + 0.6 * hash(j, L.seed);
        const hh = L.single ? 0.95 : 0.45 + 0.55 * hash(j, L.seed + 1);
        const ww = L.single ? 0.75 : 0.5 + 0.45 * hash(j, L.seed + 2);
        let p = Math.max(0, 1 - Math.abs(u - cx) / ww);
        p = L.single ? Math.min(0.9, Math.pow(p, 1.35)) : Math.pow(p, 1.12);
        v = Math.max(v, hh * p);
      }
      const base = L.single ? 0.1 + 0.08 * fbm(c.n1, u * 1.3, 2) : 0;
      return Math.max(v, base) + 0.02 * (c.n2(u * 11) - 0.5);
    }
    case 'mesa': {
      const n = fbm(c.n1, u * 1.2, 3);
      const v = clamp((n - 0.42) * 8, 0, 1);
      return v * (0.65 + 0.35 * c.n2(u * 0.6 + 4)) + 0.05 * fbm(c.n2, u * 3, 2);
    }
    case 'dunes': {
      const n = fbm(c.n1, u, 2);
      return clamp(n * n * 1.6, 0, 1);
    }
    case 'rows': {
      const n = fbm(c.n1, u, 2);
      return n * 0.9 + 0.06 * Math.abs(Math.sin(u * 55));
    }
    default:
      return clamp((fbm(c.n1, u, 3) - 0.18) / 0.64, 0, 1);
  }
}

function drawLayer(ctx, W, H, th, L, c, off, t) {
  const sc = H * (L.scale || 0.6);
  const yAt = (sx) => H * L.base - H * (L.amp || 0) * layerShape(L, c, (sx + off) / sc);
  if (L.kind === 'sea') {
    const y0 = H * L.base;
    const g = ctx.createLinearGradient(0, y0, 0, H * 0.8);
    g.addColorStop(0, L.far);
    g.addColorStop(1, L.color);
    ctx.fillStyle = g;
    ctx.fillRect(0, y0, W, H - y0);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 26; i++) {
      const yy = y0 + 4 + hash(i, 5) * H * 0.08;
      const len = 8 + hash(i, 6) * 22;
      const x = mod(hash(i, 7) * (W + 200) - off * 0.5 + Math.sin(t * 0.5 + i) * 6, W + 200) - 100;
      ctx.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.3 + i * 2.1));
      ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + len, yy); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Segelboote
    for (let i = 0; i < 2; i++) {
      const x = mod(hash(i, 8) * (W + 300) - off * 0.5 - t * (3 + i * 2), W + 300) - 150;
      const yy = y0 + H * (0.012 + i * 0.02);
      const s = H * (0.018 + i * 0.006);
      ctx.fillStyle = '#4f6b80';
      ctx.fillRect(x - s * 0.7, yy - s * 0.12, s * 1.4, s * 0.22);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(x, yy - s * 0.15); ctx.lineTo(x, yy - s * 1.5); ctx.lineTo(x + s * 0.8, yy - s * 0.2); ctx.closePath(); ctx.fill();
    }
    return;
  }
  // Fläche
  ctx.fillStyle = L.color;
  ctx.beginPath();
  ctx.moveTo(-10, H + 5);
  const step = 7;
  for (let sx = -10; sx <= W + 10; sx += step) ctx.lineTo(sx, yAt(sx));
  ctx.lineTo(W + 10, H + 5);
  ctx.closePath();
  ctx.fill();
  // Schnee auf Gipfeln
  if (L.snow) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = L.snow;
    const ys = H * L.base - H * L.amp * L.snowAt;
    ctx.beginPath();
    ctx.moveTo(-10, -10);
    for (let sx = -10; sx <= W + 10; sx += 10) ctx.lineTo(sx, ys + Math.sin((sx + off) * 0.06) * H * 0.008 + Math.sin((sx + off) * 0.017) * H * 0.012);
    ctx.lineTo(W + 10, -10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Gesteinsschichten im Canyon
  if (L.strata) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = L.strata;
    const top = H * (L.base - L.amp);
    const band = H * L.amp * 0.13;
    for (let k = 0; k < 8; k++) {
      if (k % 2) continue;
      ctx.fillRect(0, top + k * band + band * 0.4, W, band * 0.75);
    }
    ctx.restore();
  }
  // Bäume, Häuser, Leuchtturm
  if (L.trees) {
    const T = L.trees;
    const cw = H * T.size * (0.6 + T.spacing);
    const i0 = Math.floor((off - 40) / cw), i1 = Math.ceil((off + W + 40) / cw);
    ctx.fillStyle = T.color;
    for (let i = i0; i <= i1; i++) {
      if (hash(i, L.seed + 9) > T.density) continue;
      const tx = i * cw + hash(i, L.seed + 10) * cw * 0.6 - off;
      const sz = H * T.size * (0.7 + 0.6 * hash(i, L.seed + 11));
      layerTree(ctx, T, tx, yAt(tx) + sz * 0.06, sz, t, i);
    }
  }
  if (L.houses) {
    const cw = H * 0.22;
    const i0 = Math.floor((off - 40) / cw), i1 = Math.ceil((off + W + 40) / cw);
    for (let i = i0; i <= i1; i++) {
      if (hash(i, L.seed + 21) > L.houses.density) continue;
      const tx = i * cw + hash(i, L.seed + 22) * cw * 0.5 - off;
      const s = H * 0.03;
      const y = yAt(tx) + s * 0.1;
      ctx.fillStyle = L.houses.color;
      ctx.fillRect(tx - s, y - s * 0.8, s * 2, s * 0.8);
      ctx.fillStyle = L.houses.roof;
      ctx.beginPath(); ctx.moveTo(tx - s * 1.15, y - s * 0.78); ctx.lineTo(tx, y - s * 1.3); ctx.lineTo(tx + s * 1.15, y - s * 0.78); ctx.closePath(); ctx.fill();
    }
  }
  if (L.cabins) {
    const cw = H * 0.3;
    const i0 = Math.floor((off - 40) / cw), i1 = Math.ceil((off + W + 40) / cw);
    for (let i = i0; i <= i1; i++) {
      if (hash(i, L.seed + 31) > L.cabins.density * 3) continue;
      const tx = i * cw + hash(i, L.seed + 32) * cw * 0.5 - off;
      const s = H * 0.024;
      const y = yAt(tx) + s * 0.15;
      ctx.fillStyle = '#3b3640';
      ctx.fillRect(tx - s, y - s * 0.9, s * 2, s * 0.9);
      ctx.fillStyle = '#eef3fa';
      ctx.beginPath(); ctx.moveTo(tx - s * 1.25, y - s * 0.85); ctx.lineTo(tx, y - s * 1.55); ctx.lineTo(tx + s * 1.25, y - s * 0.85); ctx.closePath(); ctx.fill();
      const gl = ctx.createRadialGradient(tx + s * 0.35, y - s * 0.45, 0, tx + s * 0.35, y - s * 0.45, s * 1.6);
      gl.addColorStop(0, 'rgba(255,210,130,0.55)');
      gl.addColorStop(1, 'rgba(255,210,130,0)');
      ctx.fillStyle = gl;
      ctx.fillRect(tx - s * 1.4, y - s * 2, s * 3.6, s * 3.2);
      ctx.fillStyle = '#ffd68a';
      ctx.fillRect(tx + s * 0.2, y - s * 0.6, s * 0.32, s * 0.3);
    }
  }
  if (L.lighthouse) {
    const cw = W * 1.6;
    const i0 = Math.floor((off - 60) / cw), i1 = Math.ceil((off + W + 60) / cw);
    for (let i = i0; i <= i1; i++) {
      const tx = i * cw + cw * 0.62 - off;
      const s = H * 0.022;
      const y = yAt(tx) + 2;
      const lh = L.lighthouse;
      ctx.fillStyle = lh.color;
      ctx.beginPath(); ctx.moveTo(tx - s * 0.55, y); ctx.lineTo(tx - s * 0.35, y - s * 3.4); ctx.lineTo(tx + s * 0.35, y - s * 3.4); ctx.lineTo(tx + s * 0.55, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = lh.stripe;
      ctx.fillRect(tx - s * 0.5, y - s * 1.2, s, s * 0.45);
      ctx.fillRect(tx - s * 0.42, y - s * 2.4, s * 0.84, s * 0.45);
      ctx.fillStyle = '#3b4a55';
      ctx.fillRect(tx - s * 0.42, y - s * 3.9, s * 0.84, s * 0.5);
      const a = 0.35 + 0.3 * Math.sin(t * 1.5);
      ctx.fillStyle = `rgba(255,236,170,${a})`;
      ctx.beginPath(); ctx.arc(tx, y - s * 3.65, s * 0.9, 0, TAU); ctx.fill();
    }
  }
}

function layerTree(ctx, T, x, y, s, t, i) {
  switch (T.kind) {
    case 'pine':
    case 'snowpine': {
      const w = s * 0.42;
      ctx.fillStyle = T.color;
      for (let k = 0; k < 3; k++) {
        const ty = y - s * (0.22 + k * 0.26), bw = w * (1 - k * 0.22);
        ctx.beginPath(); ctx.moveTo(x - bw, ty + s * 0.16); ctx.lineTo(x, ty - s * 0.3); ctx.lineTo(x + bw, ty + s * 0.16); ctx.closePath(); ctx.fill();
      }
      ctx.fillRect(x - s * 0.04, y - s * 0.2, s * 0.08, s * 0.2);
      if (T.kind === 'snowpine') {
        ctx.fillStyle = T.snow;
        for (let k = 0; k < 3; k++) {
          const ty = y - s * (0.22 + k * 0.26), bw = w * (1 - k * 0.22);
          ctx.beginPath(); ctx.moveTo(x - bw * 0.45, ty - s * 0.05); ctx.lineTo(x, ty - s * 0.3); ctx.lineTo(x + bw * 0.45, ty - s * 0.05); ctx.closePath(); ctx.fill();
        }
      }
      break;
    }
    case 'round': {
      ctx.fillStyle = T.color;
      const r = s * 0.3;
      ctx.fillRect(x - s * 0.035, y - s * 0.45, s * 0.07, s * 0.45);
      ctx.beginPath();
      ctx.arc(x, y - s * 0.62, r, 0, TAU);
      ctx.arc(x - r * 0.7, y - s * 0.5, r * 0.72, 0, TAU);
      ctx.arc(x + r * 0.7, y - s * 0.52, r * 0.75, 0, TAU);
      ctx.fill();
      break;
    }
    case 'cypress': {
      ctx.fillStyle = T.color;
      ctx.beginPath(); ctx.ellipse(x, y - s * 0.55, s * 0.12, s * 0.55, 0, 0, TAU); ctx.fill();
      break;
    }
    case 'cactus': {
      ctx.fillStyle = T.color;
      const w = s * 0.12;
      ctx.fillRect(x - w / 2, y - s, w, s);
      ctx.fillRect(x - w * 2.2, y - s * 0.55, w * 1.7, w * 0.8);
      ctx.fillRect(x - w * 2.2, y - s * 0.85, w * 0.8, s * 0.32);
      ctx.fillRect(x + w * 0.5, y - s * 0.45, w * 1.6, w * 0.8);
      ctx.fillRect(x + w * 1.3, y - s * 0.72, w * 0.8, s * 0.28);
      break;
    }
    case 'beachgrass': {
      ctx.strokeStyle = T.color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let k = -2; k <= 2; k++) { ctx.moveTo(x + k * s * 0.08, y); ctx.quadraticCurveTo(x + k * s * 0.15, y - s * 0.5, x + k * s * 0.3 + Math.sin(t + i) * s * 0.05, y - s * 0.8); }
      ctx.stroke();
      break;
    }
  }
}

// ---------- Gelände ----------
export class Terrain {
  // flat: ebener Boden (Zahlenstrahl). ampFn(x): Hügelhöhe abhängig vom Weg.
  constructor(seed = 1, opt = {}) {
    const r = rng(seed);
    this.n1 = makeNoise(r);
    this.n2 = makeNoise(r);
    this.flat = !!opt.flat;
    this.ampFn = opt.ampFn || (() => 2.6);
  }
  h(x) {
    if (this.flat) return 0;
    const a = this.ampFn(x);
    const n = (fbm(this.n1, x / 24 + 20, 3) - 0.5) * 2.5 + (this.n2(x / 8 + 3) - 0.5) * 0.3;
    return a * n * smooth(clamp((x + 6) / 18, 0, 1));
  }
  slope(x) { return (this.h(x + 0.4) - this.h(x - 0.4)) / 0.8; }
}

function drawGround(ctx, cam, terrain, th, t) {
  const W = cam.W, H = cam.H, G = th.ground;
  const step = 4;
  const pts = [];
  let minY = H;
  for (let sx = -step * 2; sx <= W + step * 2; sx += step) {
    const y = cam.sy(terrain.h(cam.wx(sx)));
    pts.push(sx, y);
    if (y < minY) minY = y;
  }
  ctx.beginPath();
  ctx.moveTo(pts[0], H + 5);
  for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.lineTo(pts[pts.length - 2], H + 5);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, Math.min(minY, H - 10), 0, H);
  g.addColorStop(0, G.top);
  g.addColorStop(1, G.bottom);
  ctx.fillStyle = g;
  ctx.fill();
  // Körnung im Boden (dezent)
  ctx.save();
  ctx.clip();
  ctx.fillStyle = G.bottom;
  const cx0 = Math.floor(cam.wx(-20) / 1.7), cx1 = Math.ceil(cam.wx(W + 20) / 1.7);
  for (let i = cx0; i <= cx1; i++) {
    for (let d = 0; d < 5; d++) {
      const r1 = hash(i, d * 7 + 3);
      if (r1 > 0.55) continue;
      const wxp = (i + hash(i, d * 7 + 4)) * 1.7;
      const y = cam.sy(terrain.h(wxp) - 0.7 - d * 1.1 - r1 * 0.8);
      if (y > H + 4) continue;
      ctx.globalAlpha = 0.13;
      ctx.beginPath();
      ctx.ellipse(cam.sx(wxp), y, Math.max(1.5, cam.s * (0.12 + r1 * 0.12)), Math.max(1, cam.s * 0.05), 0, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  // Kante
  ctx.strokeStyle = G.rim;
  ctx.lineWidth = clamp(cam.s * 0.12, 2, 5);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) (i ? ctx.lineTo(pts[i], pts[i + 1] + ctx.lineWidth * 0.3) : ctx.moveTo(pts[i], pts[i + 1] + ctx.lineWidth * 0.3));
  ctx.stroke();
}

// ---------- Deko auf dem Gelände ----------
const CELL = 0.9;
function decoKind(th, r) {
  let acc = 0;
  for (const d of th.deco) {
    acc += d.p;
    if (r < acc) return d;
  }
  return null;
}
const BIG = new Set(['pine', 'round', 'cypress', 'olive', 'cactus', 'snowpine']);

function drawDeco(ctx, cam, terrain, th, t, wind, opt) {
  if (!th.deco.length || opt.deco === 'none') return;
  const seed = th.id.length * 131 + th.id.charCodeAt(0);
  const i0 = Math.floor(cam.wx(-60) / CELL), i1 = Math.ceil(cam.wx(cam.W + 60) / CELL);
  const k = cam.s;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = i0; i <= i1; i++) {
      const d = decoKind(th, hash(i, seed));
      if (!d) continue;
      const big = BIG.has(d.kind);
      if ((pass === 0) !== big) continue;
      if (big && opt.deco === 'small') continue;
      const x = (i + 0.15 + 0.7 * hash(i, seed + 1)) * CELL;
      if (big && opt.clear && opt.clear.some(([a, b]) => x > a && x < b)) continue;
      const r2 = hash(i, seed + 2);
      const sx = cam.sx(x), sy = cam.sy(terrain.h(x));
      if (sx < -80 || sx > cam.W + 80) continue;
      decoItem(ctx, d, sx, sy, k, r2, t, wind, i);
    }
  }
}

function decoItem(ctx, d, x, y, k, r, t, wind, i) {
  const sway = Math.sin(t * 1.6 + i * 0.7) * 0.06 + wind * 0.02;
  switch (d.kind) {
    case 'grass':
    case 'drygrass': {
      ctx.strokeStyle = d.color;
      ctx.lineWidth = Math.max(1, k * 0.035);
      ctx.lineCap = 'round';
      const h = k * (0.28 + r * 0.2);
      ctx.beginPath();
      for (let b = -1; b <= 1; b++) {
        ctx.moveTo(x + b * k * 0.06, y + 1);
        ctx.quadraticCurveTo(x + b * k * 0.08, y - h * 0.5, x + b * k * 0.12 + sway * h * 1.5, y - h * (1 - Math.abs(b) * 0.25));
      }
      ctx.stroke();
      break;
    }
    case 'flower': {
      const h = k * (0.25 + r * 0.18);
      ctx.strokeStyle = '#4f8a3c';
      ctx.lineWidth = Math.max(1, k * 0.025);
      const tx = x + sway * h * 1.2;
      ctx.beginPath(); ctx.moveTo(x, y + 1); ctx.quadraticCurveTo(x, y - h * 0.5, tx, y - h); ctx.stroke();
      ctx.fillStyle = d.colors[Math.floor(r * 97) % d.colors.length];
      ctx.beginPath(); ctx.arc(tx, y - h, Math.max(1.6, k * 0.055), 0, TAU); ctx.fill();
      break;
    }
    case 'rock':
    case 'snowrock': {
      const w = k * (0.4 + r * 0.5), h = w * (0.45 + r * 0.2);
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.moveTo(x - w / 2, y + 2);
      ctx.quadraticCurveTo(x - w * 0.5, y - h * 0.8, x - w * 0.1, y - h);
      ctx.quadraticCurveTo(x + w * 0.45, y - h * 0.9, x + w / 2, y + 2);
      ctx.closePath();
      ctx.fill();
      if (d.kind === 'snowrock') {
        ctx.fillStyle = '#f2f6fb';
        ctx.beginPath(); ctx.ellipse(x - w * 0.05, y - h * 0.88, w * 0.32, h * 0.2, 0, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.beginPath(); ctx.ellipse(x - w * 0.12, y - h * 0.75, w * 0.18, h * 0.12, -0.3, 0, TAU); ctx.fill();
      }
      break;
    }
    case 'pebble': {
      ctx.fillStyle = d.color;
      ctx.beginPath(); ctx.ellipse(x, y, k * (0.08 + r * 0.08), k * 0.05, 0, 0, TAU); ctx.fill();
      break;
    }
    case 'pine':
    case 'snowpine': {
      const h = k * (3 + r * 2.2), w = h * 0.28;
      ctx.fillStyle = '#5d4433';
      ctx.fillRect(x - k * 0.09, y - h * 0.18, k * 0.18, h * 0.2);
      for (let q = 0; q < 4; q++) {
        const ty = y - h * (0.14 + q * 0.21), bw = w * (1 - q * 0.2);
        ctx.fillStyle = q % 2 ? d.color2 || d.color : d.color;
        ctx.beginPath(); ctx.moveTo(x - bw, ty); ctx.lineTo(x, ty - h * 0.34); ctx.lineTo(x + bw, ty); ctx.closePath(); ctx.fill();
        if (d.kind === 'snowpine') {
          ctx.fillStyle = d.snow;
          ctx.beginPath(); ctx.moveTo(x - bw * 0.5, ty - h * 0.15); ctx.lineTo(x, ty - h * 0.34); ctx.lineTo(x + bw * 0.5, ty - h * 0.15); ctx.quadraticCurveTo(x, ty - h * 0.1, x - bw * 0.5, ty - h * 0.15); ctx.fill();
        }
      }
      break;
    }
    case 'round': {
      const h = k * (2.2 + r * 1.2), cr = k * (0.9 + r * 0.5);
      ctx.fillStyle = d.trunk;
      ctx.fillRect(x - k * 0.1, y - h, k * 0.2, h);
      const cols = d.colors;
      const c0 = cols[Math.floor(r * 31) % cols.length], c1 = cols[(Math.floor(r * 31) + 1) % cols.length];
      ctx.fillStyle = c1;
      ctx.beginPath(); ctx.arc(x - cr * 0.6, y - h - cr * 0.1, cr * 0.75, 0, TAU); ctx.arc(x + cr * 0.65, y - h, cr * 0.7, 0, TAU); ctx.fill();
      ctx.fillStyle = c0;
      ctx.beginPath(); ctx.arc(x, y - h - cr * 0.45, cr, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath(); ctx.arc(x - cr * 0.3, y - h - cr * 0.75, cr * 0.45, 0, TAU); ctx.fill();
      break;
    }
    case 'olive': {
      const h = k * (1.4 + r * 0.6), cr = k * (0.8 + r * 0.3);
      ctx.fillStyle = d.trunk;
      ctx.fillRect(x - k * 0.08, y - h, k * 0.16, h);
      ctx.fillStyle = d.color;
      ctx.beginPath(); ctx.ellipse(x, y - h - cr * 0.3, cr * 1.2, cr * 0.75, 0, 0, TAU); ctx.fill();
      break;
    }
    case 'cypress': {
      const h = k * (3.5 + r * 1.8);
      ctx.fillStyle = d.color;
      ctx.beginPath(); ctx.ellipse(x, y - h / 2, k * 0.45, h / 2, 0, 0, TAU); ctx.fill();
      break;
    }
    case 'bush': {
      const w = k * (0.6 + r * 0.5);
      ctx.fillStyle = d.color;
      ctx.beginPath(); ctx.arc(x - w * 0.4, y - w * 0.25, w * 0.4, 0, TAU); ctx.arc(x + w * 0.35, y - w * 0.22, w * 0.36, 0, TAU); ctx.arc(x, y - w * 0.45, w * 0.45, 0, TAU); ctx.fill();
      break;
    }
    case 'lavender': {
      const w = k * (0.42 + r * 0.15), h = k * (0.42 + r * 0.12);
      ctx.fillStyle = d.color2;
      ctx.beginPath(); ctx.ellipse(x, y, w, h * 0.55, 0, Math.PI, TAU); ctx.fill();
      ctx.strokeStyle = d.color;
      ctx.lineWidth = Math.max(1.2, k * 0.05);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let b = -2; b <= 2; b++) {
        const bx = x + b * w * 0.35;
        ctx.moveTo(bx, y - h * 0.35);
        ctx.lineTo(bx + b * k * 0.05 + sway * h, y - h * (0.95 - Math.abs(b) * 0.12));
      }
      ctx.stroke();
      break;
    }
    case 'leaves':
    case 'petals': {
      for (let q = 0; q < 3; q++) {
        ctx.fillStyle = d.colors[(Math.floor(r * 17) + q) % d.colors.length];
        ctx.beginPath();
        ctx.ellipse(x + (q - 1) * k * 0.22 + r * k * 0.1, y + 1, Math.max(1.5, k * 0.07), Math.max(1, k * 0.03), (r + q) * 2, 0, TAU);
        ctx.fill();
      }
      break;
    }
    case 'mushroom': {
      const h = k * 0.22;
      ctx.fillStyle = '#f3e7d6';
      ctx.fillRect(x - k * 0.03, y - h, k * 0.06, h);
      ctx.fillStyle = d.color;
      ctx.beginPath(); ctx.ellipse(x, y - h, k * 0.12, k * 0.08, 0, Math.PI, TAU); ctx.fill();
      break;
    }
    case 'cactus': {
      const h = k * (1.6 + r * 1.2), w = k * 0.28;
      ctx.fillStyle = d.color;
      ctx.lineCap = 'round';
      ctx.strokeStyle = d.color;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x, y - h);
      ctx.moveTo(x, y - h * 0.45); ctx.lineTo(x - w * 1.6, y - h * 0.45); ctx.lineTo(x - w * 1.6, y - h * 0.75);
      ctx.moveTo(x, y - h * 0.6); ctx.lineTo(x + w * 1.5, y - h * 0.6); ctx.lineTo(x + w * 1.5, y - h * 0.85);
      ctx.stroke();
      break;
    }
    case 'beachgrass': {
      ctx.strokeStyle = d.color;
      ctx.lineWidth = Math.max(1, k * 0.03);
      ctx.lineCap = 'round';
      const h = k * (0.5 + r * 0.35);
      ctx.beginPath();
      for (let b = -2; b <= 2; b++) {
        ctx.moveTo(x + b * k * 0.04, y + 1);
        ctx.quadraticCurveTo(x + b * k * 0.1, y - h * 0.6, x + b * k * 0.28 + sway * h * 2, y - h * (1 - Math.abs(b) * 0.15));
      }
      ctx.stroke();
      break;
    }
    case 'shell': {
      ctx.fillStyle = d.color;
      ctx.beginPath(); ctx.arc(x, y, k * 0.09, Math.PI, TAU); ctx.fill();
      break;
    }
    case 'driftwood': {
      ctx.strokeStyle = d.color;
      ctx.lineWidth = Math.max(2, k * 0.1);
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - k * 0.5, y); ctx.lineTo(x + k * 0.5, y - k * 0.06); ctx.stroke();
      break;
    }
    case 'lantern': {
      const h = k * 1.3;
      ctx.fillStyle = '#3a3b45';
      ctx.fillRect(x - k * 0.04, y - h, k * 0.08, h);
      const gl = ctx.createRadialGradient(x, y - h, 0, x, y - h, k * 1.3);
      gl.addColorStop(0, 'rgba(255,214,138,0.6)');
      gl.addColorStop(1, 'rgba(255,214,138,0)');
      ctx.fillStyle = gl;
      ctx.fillRect(x - k * 1.3, y - h - k * 1.3, k * 2.6, k * 2.6);
      ctx.fillStyle = d.color;
      ctx.fillRect(x - k * 0.1, y - h - k * 0.12, k * 0.2, k * 0.22);
      break;
    }
    case 'sparkle': {
      const a = Math.max(0, Math.sin(t * 2.2 + i * 1.9));
      if (a < 0.6) break;
      ctx.fillStyle = `rgba(255,255,255,${(a - 0.6) * 2})`;
      const s = Math.max(1.2, k * 0.05);
      ctx.fillRect(x - s / 2, y - s * 2 - r * k * 0.4, s, s);
      break;
    }
  }
}

// ---------- Vordergrund: dunklere Bodenwelle ganz unten, zieht schneller vorbei ----------
function drawForeground(ctx, cam, terrain, th, t) {
  const W = cam.W, H = cam.H;
  if (!th.ground.amp && th.ground.amp !== undefined) return;
  const c = prep(th);
  const off = cam.x * cam.ref * 1.4;
  const sc = H * 0.4;
  const col = css(shade(th.ground.bottom, th.night ? -0.06 : -0.14));
  const pts = [];
  for (let sx = -10; sx <= W + 10; sx += 8) {
    const yFg = H * 0.955 - H * 0.05 * fbm(c.fg, (sx + off) / sc, 3);
    const yT = cam.sy(terrain.h(cam.wx(sx))) + H * 0.14;
    pts.push(sx, Math.max(yFg, yT));
  }
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(-10, H + 5);
  for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.lineTo(W + 10, H + 5);
  ctx.closePath();
  ctx.fill();
  if (th.ground.noTufts) return;
  // Halme als Silhouette
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const cw = 26;
  const i0 = Math.floor(off / cw) - 1, i1 = Math.ceil((off + W) / cw) + 1;
  for (let i = i0; i <= i1; i++) {
    if (hash(i, 501) > 0.5) continue;
    const x = i * cw + hash(i, 502) * cw - off;
    const k = Math.round((x + 10) / 8) * 2;
    if (k < 0 || k >= pts.length) continue;
    const y = pts[k + 1] + 3;
    const h = H * (0.018 + 0.02 * hash(i, 503));
    const sw = Math.sin(t * 1.3 + i) * h * 0.12;
    for (let b = -1; b <= 1; b++) {
      ctx.moveTo(x + b * 3, y);
      ctx.quadraticCurveTo(x + b * 4, y - h * 0.6, x + b * 7 + sw, y - h * (1 - Math.abs(b) * 0.3));
    }
  }
  ctx.stroke();
}

// ---------- Gesamtbild ----------
// opt: theme, theme2 (Überblendung), f (0..1), t, terrain, wind, deco ('all'|'small'|'none'), clear (Bereiche ohne Bäume)
export function drawWorld(ctx, cam, opt) {
  const W = cam.W, H = cam.H;
  const off = cam.x * cam.ref;
  const pass = (th, a) => {
    if (a <= 0.001) return;
    ctx.globalAlpha = a;
    drawSky(ctx, W, H, th);
    if (th.stars) drawStars(ctx, W, H, th, opt.t);
    ctx.globalAlpha = a;
    if (th.aurora) drawAurora(ctx, W, H, th, opt.t);
    drawCelestial(ctx, W, H, th, opt.t);
    drawClouds(ctx, W, H, th, opt.t, off);
    ctx.globalAlpha = a;
    drawBirds(ctx, W, H, th, opt.t);
    const c = prep(th);
    th.layers.forEach((L, i) => {
      ctx.globalAlpha = a;
      drawLayer(ctx, W, H, th, L, c.layers[i], off * L.par, opt.t);
      if (i === 0) {
        // Dunst zwischen fernen und nahen Schichten
        const g = ctx.createLinearGradient(0, H * 0.45, 0, H * L.base + H * 0.04);
        const hz = th.sky[th.sky.length - 1][1];
        g.addColorStop(0, hexA(hz, 0));
        g.addColorStop(1, hexA(hz, 0.45));
        ctx.fillStyle = g;
        ctx.fillRect(0, H * 0.45, W, H * (L.base - 0.41));
      }
    });
    ctx.globalAlpha = a;
    drawGround(ctx, cam, opt.terrain, th, opt.t);
    ctx.globalAlpha = a;
    drawDeco(ctx, cam, opt.terrain, th, opt.t, opt.wind || 0, opt);
    if (!opt.noForeground) {
      ctx.globalAlpha = a;
      drawForeground(ctx, cam, opt.terrain, th, opt.t);
    }
    ctx.globalAlpha = 1;
  };
  pass(opt.theme, 1);
  if (opt.theme2 && opt.f > 0) pass(opt.theme2, opt.f);
}

// ---------- Zielbereich ----------
// zone: { x, w (halbe Breite), c (halbe Breite Mitte) }, a: Deckkraft
export function drawZone(ctx, cam, terrain, zone, t, a = 1) {
  if (a <= 0) return;
  const k = cam.s;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.lineCap = 'round';
  const band = (x0, x1, col, w) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.beginPath();
    const n = Math.max(4, Math.ceil(((x1 - x0) * k) / 6));
    for (let i = 0; i <= n; i++) {
      const x = lerp(x0, x1, i / n);
      const sx = cam.sx(x), sy = cam.sy(terrain.h(x)) + w * 0.15;
      i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
    }
    ctx.stroke();
  };
  const w = clamp(k * 0.32, 5, 12);
  const pulse = 0.5 + 0.5 * Math.sin(t * 3);
  band(zone.x - zone.w, zone.x + zone.w, 'rgba(40,40,50,0.25)', w + 4);
  band(zone.x - zone.w, zone.x + zone.w, `rgba(255,255,255,${0.75 + 0.15 * pulse})`, w);
  band(zone.x - zone.c, zone.x + zone.c, '#ffc83d', w);
  // Pflöcke an den Rändern
  for (const ex of [zone.x - zone.w, zone.x + zone.w]) {
    const sx = cam.sx(ex), sy = cam.sy(terrain.h(ex));
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, k * 0.07);
    ctx.beginPath(); ctx.moveTo(sx, sy + 2); ctx.lineTo(sx, sy - k * 0.55); ctx.stroke();
  }
  // Fahne in der Mitte
  const fx = cam.sx(zone.x), fy = cam.sy(terrain.h(zone.x));
  const ph = k * 2.1;
  ctx.strokeStyle = '#f4f1ea';
  ctx.lineWidth = Math.max(2, k * 0.07);
  ctx.beginPath(); ctx.moveTo(fx, fy + 2); ctx.lineTo(fx, fy - ph); ctx.stroke();
  const fw = Math.max(16, k * 0.95), fh = Math.max(11, k * 0.6);
  const wv = Math.sin(t * 4.5) * fh * 0.12;
  ctx.fillStyle = '#ff6a3d';
  ctx.beginPath();
  ctx.moveTo(fx, fy - ph);
  ctx.quadraticCurveTo(fx + fw * 0.5, fy - ph + wv, fx + fw, fy - ph + fh * 0.5 + wv * 0.4);
  ctx.quadraticCurveTo(fx + fw * 0.5, fy - ph + fh + wv, fx, fy - ph + fh);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ---------- Pfeil ----------
// x,y = Spitze, (dx,dy) = Flugrichtung (normiert, y nach oben)
export function drawArrow(ctx, cam, x, y, dx, dy, opt = {}) {
  const k = cam.s;
  const L = 0.95 * SC * (opt.scale || 1);
  const sx = cam.sx(x), sy = cam.sy(y);
  const ux = dx, uy = -dy; // Bildschirmrichtung
  const ex = sx - ux * L * k, ey = sy - uy * L * k;
  const px = -uy, py = ux;
  ctx.save();
  if (opt.alpha != null) ctx.globalAlpha = opt.alpha;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#2b2630';
  ctx.lineWidth = Math.max(1.5, k * 0.04);
  ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(sx, sy); ctx.stroke();
  // Spitze
  const tl = Math.max(4, k * 0.14), tw = Math.max(2.2, k * 0.06);
  ctx.fillStyle = '#c9ced6';
  ctx.beginPath();
  ctx.moveTo(sx + ux * tl * 0.4, sy + uy * tl * 0.4);
  ctx.lineTo(sx - ux * tl * 0.6 + px * tw, sy - uy * tl * 0.6 + py * tw);
  ctx.lineTo(sx - ux * tl * 0.6 - px * tw, sy - uy * tl * 0.6 - py * tw);
  ctx.closePath();
  ctx.fill();
  // Federn
  const fl = Math.max(5, k * 0.2), fw = Math.max(2.5, k * 0.08);
  ctx.fillStyle = opt.color || '#ff6a3d';
  for (const sgn of [1, -1]) {
    ctx.beginPath();
    ctx.moveTo(ex + ux * fl * 0.1, ey + uy * fl * 0.1);
    ctx.lineTo(ex + ux * fl, ey + uy * fl);
    ctx.lineTo(ex + ux * fl * 0.25 + px * fw * sgn, ey + uy * fl * 0.25 + py * fw * sgn);
    ctx.lineTo(ex - ux * fl * 0.15 + px * fw * sgn, ey - uy * fl * 0.15 + py * fw * sgn);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Gestrichelte Flugspur aus Weltpunkten [x0,y0,x1,y1,...]
export function drawTrail(ctx, cam, pts, alpha, color = '255,255,255') {
  if (!pts || pts.length < 4 || alpha <= 0) return;
  ctx.save();
  ctx.setLineDash([3, 7]);
  ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(${color},${alpha})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  const st = Math.max(2, Math.floor(pts.length / 160) * 2);
  for (let i = 0; i < pts.length; i += st) {
    const x = cam.sx(pts[i]), y = cam.sy(pts[i + 1]);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.lineTo(cam.sx(pts[pts.length - 2]), cam.sy(pts[pts.length - 1]));
  ctx.stroke();
  ctx.restore();
}

// ---------- Schütze: „Bommel“, ein kleiner runder Kerl mit Bommelmütze ----------
// Schulter und Bogenhand in Figur-Einheiten (mal SC = Meter), Winkel ang im Bogenmaß (0 = waagrecht)
const SH = [0.06, 0.96];
const ARM = 0.5;
export function launchPoint(x, y, face, ang) {
  return { x: x + face * (SH[0] + Math.cos(ang) * ARM) * SC, y: y + (SH[1] + Math.sin(ang) * ARM) * SC };
}

const AC = {
  skin: '#ffd8b6', nose: '#f6ad8e', cheek: 'rgba(255,110,110,0.42)',
  sweater: '#f5a83a', sweaterDark: '#df8f22', stripe: '#fff3dc',
  pants: '#40618f', shoe: '#5b3a2b',
  hat: '#e4473d', hatDark: '#c23a32', band: '#fff4e4', pom: '#fffaf0',
  scarf: '#2f9f90', scarfDark: '#24806f',
  bow: '#7a4524', string: '#f6f1e7', eye: '#1e2330',
};

// pose: { x, y, face, ang, draw (0..1), walk (bool), t, vib, arrow (bool), alpha,
//         mood ('idle' | 'happy' | 'sad'), moodT (Sekunden seit dem Stimmungswechsel) }
export function drawArcher(ctx, cam, pose) {
  const bx = cam.sx(pose.x), by = cam.sy(pose.y);
  const k = cam.s * SC;
  const face = pose.face || 1;
  const t = pose.t || 0;
  const draw = clamp(pose.draw || 0, 0, 1);
  const walk = !!pose.walk;
  const mood = walk ? 'walk' : pose.mood || 'idle';
  const mt = pose.moodT || 0;
  const aimFace = draw > 0.15 && !walk;
  const P = (dx, dy) => [bx + dx * face * k, by - dy * k];
  const W = (w) => Math.max(1, w * k);
  const seg = (pts, col, w) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = W(w);
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.stroke();
  };
  const dot = (p, r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(0.5, r * k), 0, TAU); ctx.fill(); };
  const ell = (cx, cy, rx, ry, col, rot = 0) => {
    const p = P(cx, cy);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.ellipse(p[0], p[1], Math.max(0.5, rx * k), Math.max(0.5, ry * k), rot * face, 0, TAU); ctx.fill();
  };
  // Bogenstück in Figur-Koordinaten (y nach oben), Winkel in Grad gegen den Uhrzeigersinn
  const arcPts = (cx, cy, r, a0, a1, n = 10) => {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const a = (lerp(a0, a1, i / n) * Math.PI) / 180;
      out.push(P(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
    }
    return out;
  };

  // Sprung bei Treffer (ganze Figur), Wippen beim Gehen (nur Oberkörper), sonst Atmen
  let lift = 0, bob = 0;
  if (mood === 'happy' && mt < 1.0) lift = Math.abs(Math.sin((mt / 0.42) * Math.PI)) * 0.3 * Math.max(0, 1 - mt / 1.05);
  if (walk) bob = Math.abs(Math.sin(t * 9)) * 0.07;
  else bob = Math.sin(t * 2.3) * 0.01;
  const sad = mood === 'sad' ? easeOut(clamp(mt / 0.35, 0, 1)) : 0;
  const B = bob + lift - sad * 0.03;

  ctx.save();
  if (pose.alpha != null) ctx.globalAlpha = pose.alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Schatten (wird beim Springen kleiner)
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.ellipse(bx, by + 1, 0.36 * k * (1 - lift), 0.055 * k * (1 - lift), 0, 0, TAU); ctx.fill();

  // Schal-Ende flattert nach hinten
  const flap = walk ? 1.7 : 1;
  const tail = [];
  for (let i = 0; i <= 5; i++) {
    tail.push(P(-0.12 - i * 0.075, 1.05 + B - i * 0.03 + Math.sin(t * 6 * flap - i * 0.9) * 0.022 * i * flap));
  }
  seg(tail, AC.scarfDark, 0.085);

  // Köcher auf dem Rücken
  seg([P(-0.18, 0.62 + B), P(-0.31, 1.06 + B)], '#8a5530', 0.11);
  ['#ff6a3d', '#ffd23f', '#2ec4b6'].forEach((c, i) => ell(-0.3 - i * 0.03, 1.1 + i * 0.03 + B, 0.035, 0.06, c, -0.4));

  // Beine und Schuhe
  const sw = walk ? Math.sin(t * 9) * 0.13 : 0;
  const l1 = walk ? Math.max(0, Math.cos(t * 9)) * 0.07 : 0;
  const l2 = walk ? Math.max(0, -Math.cos(t * 9)) * 0.07 : 0;
  const footA = [-0.09 - sw, 0.07 + l1 + lift], footB = [0.1 + sw, 0.07 + l2 + lift];
  seg([P(-0.08, 0.46 + B), P(...footA)], '#34507a', 0.12);
  seg([P(0.09, 0.46 + B), P(...footB)], AC.pants, 0.12);
  ell(footA[0] + 0.04, footA[1] - 0.02, 0.115, 0.065, '#4a2f22');
  ell(footB[0] + 0.04, footB[1] - 0.02, 0.115, 0.065, AC.shoe);

  // Körper: runder Pulli, unten Hose, ein Streifen
  const bc = P(0, 0.76 + B);
  ctx.save();
  ctx.beginPath(); ctx.ellipse(bc[0], bc[1], 0.27 * k, 0.33 * k, 0, 0, TAU);
  ctx.fillStyle = AC.sweater; ctx.fill();
  ctx.clip();
  const r1 = P(-0.4, 0.62 + B), r2 = P(-0.4, 0.5 + B);
  ctx.fillStyle = AC.stripe; ctx.fillRect(Math.min(r1[0], bx + 0.4 * k * face), r1[1], 0.8 * k, 0.065 * k);
  ctx.fillStyle = AC.pants; ctx.fillRect(Math.min(r2[0], bx + 0.4 * k * face), r2[1], 0.8 * k, 0.5 * k);
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  ctx.beginPath(); ctx.ellipse(bc[0] - face * 0.1 * k, bc[1], 0.2 * k, 0.33 * k, 0, 0, TAU); ctx.fill();
  ctx.restore();

  // Kopf (beim Fehlschuss etwas gesenkt)
  const hx = 0.04 + sad * 0.02, hy = 1.36 + B - sad * 0.05;
  ell(hx, hy, 0.31, 0.3, AC.skin);
  // Schal um den Hals
  ctx.fillStyle = AC.scarf;
  const s1 = P(-0.2, 1.1 + B), s2 = P(0.25, 1.0 + B);
  ctx.beginPath();
  ctx.ellipse((s1[0] + s2[0]) / 2, (s1[1] + s2[1]) / 2, 0.25 * k, 0.065 * k, 0, 0, TAU);
  ctx.fill();

  // Mütze mit Bommel (wippt beim Gehen und Springen)
  const hatC = P(hx, hy + 0.07);
  ctx.fillStyle = AC.hat;
  ctx.beginPath(); ctx.ellipse(hatC[0], hatC[1], 0.33 * k, 0.31 * k, 0, Math.PI, TAU); ctx.fill();
  const sway = Math.sin(t * 2.6) * 0.02 + (walk ? Math.sin(t * 9 + 1) * 0.05 : 0) + (mood === 'happy' ? Math.sin(mt * 14) * 0.05 * Math.max(0, 1 - mt) : 0);
  const tip = [hx - 0.2 + sway - sad * 0.08, hy + 0.5 - sad * 0.08 + (walk ? bob * 0.4 : 0)];
  const ta = P(hx - 0.22, hy + 0.28), tb = P(hx + 0.12, hy + 0.36), tc = P(...tip), tm = P(hx - 0.02, hy + 0.55);
  ctx.beginPath(); ctx.moveTo(ta[0], ta[1]); ctx.quadraticCurveTo(tm[0], tm[1], tc[0], tc[1]); ctx.lineTo(tb[0], tb[1]); ctx.closePath(); ctx.fill();
  // Rippen auf der Mütze
  ctx.strokeStyle = AC.hatDark;
  ctx.lineWidth = W(0.018);
  for (const dx of [-0.16, -0.05, 0.06, 0.17]) {
    const p0 = P(hx + dx, hy + 0.12), p1 = P(hx + dx * 0.85, hy + 0.3);
    ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
  }
  // Krempe
  const k0 = P(hx - 0.33, hy + 0.13), k1 = P(hx + 0.33, hy + 0.04);
  ctx.fillStyle = AC.band;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(Math.min(k0[0], k1[0]), k0[1] - 0.02 * k, Math.abs(k1[0] - k0[0]), 0.11 * k, 0.05 * k);
  else ctx.rect(Math.min(k0[0], k1[0]), k0[1] - 0.02 * k, Math.abs(k1[0] - k0[0]), 0.11 * k);
  ctx.fill();
  // Bommel
  dot(tc, 0.105, AC.pom);
  dot([tc[0] - face * 0.03 * k, tc[1] + 0.03 * k], 0.06, 'rgba(0,0,0,0.06)');

  // Gesicht
  const ey = hy + 0.01;
  const eF = [hx + 0.18, ey], eB = [hx + 0.04, ey];
  const ang0 = pose.ang;
  const look = aimFace ? [Math.cos(ang0), Math.sin(ang0)] : sad ? [0.6, -0.8] : [1, 0.1];
  const blink = !aimFace && mood !== 'happy' && mood !== 'walk' && (t % 3.6) < 0.13;
  const eye = (c, open) => {
    if (open === 'closed') { seg(arcPts(c[0], c[1] + 0.02, 0.05, 200, 340, 6), AC.eye, 0.022); return; }
    if (open === 'happy') { seg(arcPts(c[0], c[1] - 0.025, 0.05, 20, 160, 6), AC.eye, 0.025); return; }
    ell(c[0], c[1], 0.062, 0.078, '#ffffff');
    dot(P(c[0] + look[0] * 0.022, c[1] + look[1] * 0.025), 0.036, AC.eye);
    dot(P(c[0] + look[0] * 0.022 + 0.012, c[1] + look[1] * 0.025 + 0.018), 0.012, '#ffffff');
    if (open === 'droopy') {
      ctx.fillStyle = AC.skin;
      const lc = P(c[0], c[1] + 0.035);
      ctx.beginPath(); ctx.ellipse(lc[0], lc[1], 0.07 * k, 0.05 * k, 0, Math.PI, TAU); ctx.fill();
      seg([P(c[0] - 0.06, c[1] + 0.035 + (c === eF ? 0 : 0.015)), P(c[0] + 0.06, c[1] + 0.035 + (c === eF ? 0.015 : 0))], AC.eye, 0.016);
    }
  };
  if (mood === 'happy' || mood === 'walk') { eye(eB, 'happy'); eye(eF, 'happy'); }
  else if (aimFace) { eye(eB, 'closed'); eye(eF, 'open'); }
  else if (blink) { eye(eB, 'closed'); eye(eF, 'closed'); }
  else if (sad) { eye(eB, 'droopy'); eye(eF, 'droopy'); }
  else { eye(eB, 'open'); eye(eF, 'open'); }
  // Nase und Bäckchen
  dot(P(hx + 0.29, ey - 0.07), 0.048, AC.nose);
  ell(hx + 0.17, ey - 0.12, 0.05, 0.03, AC.cheek);
  // Mund
  const mx = hx + 0.19, my = ey - 0.18;
  if (mood === 'happy' || mood === 'walk') {
    ctx.fillStyle = '#7a2a2a';
    ctx.beginPath();
    arcPts(mx, my + 0.03, 0.07, 180, 360, 12).forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath(); ctx.fill();
    ell(mx + 0.01, my - 0.02, 0.035, 0.018, '#ff8a8a');
  } else if (aimFace) {
    seg([P(mx - 0.06, my + 0.01), P(mx + 0.05, my + 0.01)], AC.eye, 0.018);
    ell(mx + 0.05, my - 0.02, 0.03, 0.035, '#ff7f86', 0.4);
  } else if (sad) {
    seg(arcPts(mx, my - 0.05, 0.055, 30, 150, 8), AC.eye, 0.02);
  } else {
    seg(arcPts(mx, my + 0.04, 0.055, 210, 330, 8), AC.eye, 0.02);
  }

  // Arme und Bogen
  let ang = pose.ang;
  if (mood === 'happy') ang = lerp(ang, -0.35, easeOut(clamp(mt / 0.3, 0, 1)));
  if (sad) ang = lerp(ang, -0.8, sad);
  const sh = [SH[0], SH[1] + B];
  const dir = [Math.cos(ang), Math.sin(ang)];
  const perp = [-Math.sin(ang), Math.cos(ang)];
  const bh = [sh[0] + dir[0] * ARM, sh[1] + dir[1] * ARM];
  const back = 0.08 + 0.1 * draw;
  const BL = 0.55;
  const tipT = [bh[0] + perp[0] * BL - dir[0] * back, bh[1] + perp[1] * BL - dir[1] * back];
  const tipB = [bh[0] - perp[0] * BL - dir[0] * back, bh[1] - perp[1] * BL - dir[1] * back];
  let nock = [bh[0] - dir[0] * (0.1 + 0.42 * draw), bh[1] - dir[1] * (0.1 + 0.42 * draw)];
  if (pose.vib > 0) {
    const v = Math.sin(t * 60) * pose.vib * 0.05;
    nock = [nock[0] + dir[0] * v, nock[1] + dir[1] * v];
  }
  // Bogenarm
  seg([P(...sh), P(...bh)], AC.sweaterDark, 0.095);
  // Bogen und Sehne
  const ctl = [bh[0] + dir[0] * 0.2, bh[1] + dir[1] * 0.2];
  ctx.strokeStyle = AC.bow;
  ctx.lineWidth = W(0.06);
  const a = P(...tipT), b = P(...ctl), c = P(...tipB);
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(b[0], b[1], c[0], c[1]); ctx.stroke();
  const n = P(...nock);
  ctx.strokeStyle = AC.string;
  ctx.lineWidth = Math.max(1, 0.018 * k);
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(n[0], n[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
  // Zieharm: zieht die Sehne, jubelt beim Treffer
  const sh2 = [sh[0] - 0.06, sh[1] - 0.02];
  if (mood === 'happy') {
    const wave = Math.sin(mt * 16) * 0.05;
    const hand = [-0.08 + wave, 1.62 + B];
    seg([P(...sh2), P(-0.2, 1.2 + B), P(...hand)], AC.sweater, 0.09);
    dot(P(...hand), 0.055, AC.skin);
  } else {
    const elbow = [nock[0] - dir[0] * 0.1 + perp[0] * 0.12, nock[1] - dir[1] * 0.1 + perp[1] * 0.12];
    seg([P(...sh2), P(...elbow), P(...nock)], AC.sweater, 0.09);
    dot(P(...nock), 0.05, AC.skin);
  }
  dot(P(...bh), 0.05, AC.skin);
  // Pfeil auf der Sehne
  if (pose.arrow) {
    const tipA = [nock[0] + dir[0] * 0.74, nock[1] + dir[1] * 0.74];
    seg([P(...nock), P(...tipA)], '#26222b', 0.022);
    const f1 = [nock[0] + dir[0] * 0.15, nock[1] + dir[1] * 0.15];
    ctx.fillStyle = '#ff6a3d';
    const ox = perp[0] * 0.05, oy = perp[1] * 0.05;
    const pa = P(...nock), pb = P(...f1), pc = P(f1[0] + ox, f1[1] + oy), pd = P(nock[0] + ox * 1.6, nock[1] + oy * 1.6);
    ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]); ctx.lineTo(pc[0], pc[1]); ctx.lineTo(pd[0], pd[1]); ctx.closePath(); ctx.fill();
    seg([P(...tipA), P(tipA[0] + dir[0] * 0.07, tipA[1] + dir[1] * 0.07)], '#c9ced6', 0.035);
  }
  ctx.restore();
}

// ---------- Partikel (Bildschirmraum) ----------
export class Particles {
  constructor(th) {
    this.set(th);
  }
  set(th) {
    this.def = th.particles || { type: 'none' };
    this.list = [];
    this.init = false;
  }
  spawn(p, W, H, top) {
    const r = Math.random;
    const d = this.def;
    p.x = r() * W;
    p.y = top ? -10 : r() * H;
    p.ph = r() * TAU;
    p.rot = r() * TAU;
    p.vr = (r() - 0.5) * 3;
    p.c = d.colors ? d.colors[Math.floor(r() * d.colors.length)] : d.color;
    p.z = 0.5 + r() * 0.8;
    switch (d.type) {
      case 'snow': p.s = 1.2 + r() * 2.2; p.vy = 22 + r() * 30; break;
      case 'leaf': p.s = 3 + r() * 3; p.vy = 18 + r() * 22; break;
      case 'petal': p.s = 2.5 + r() * 2; p.vy = 10 + r() * 16; break;
      case 'dust': p.s = 1 + r() * 1.6; p.vy = (r() - 0.5) * 6; break;
      default: p.s = 1 + r() * 1.8; p.vy = (r() - 0.5) * 6;
    }
    return p;
  }
  update(dt, W, H, wind, dxPx) {
    const d = this.def;
    if (d.type === 'none') return;
    if (!this.init || this.list.length !== d.n) {
      this.list = [];
      for (let i = 0; i < d.n; i++) this.list.push(this.spawn({}, W, H, false));
      this.init = true;
    }
    for (const p of this.list) {
      p.ph += dt * 2;
      p.rot += p.vr * dt;
      const drift = d.type === 'dust' ? 30 : d.type === 'snow' ? 8 : 6;
      p.x += (wind * 9 + drift + Math.sin(p.ph) * 8) * dt * p.z - dxPx * 0.4 * p.z;
      p.y += p.vy * dt * p.z + (d.type === 'leaf' || d.type === 'petal' ? Math.sin(p.ph * 1.3) * 14 * dt : 0);
      if (p.y > H + 12) this.spawn(p, W, H, true);
      if (p.y < -14) p.y = H + 10;
      if (p.x > W + 14) p.x -= W + 28;
      if (p.x < -14) p.x += W + 28;
    }
  }
  draw(ctx) {
    const d = this.def;
    if (d.type === 'none') return;
    for (const p of this.list) {
      ctx.fillStyle = p.c || '#ffffff';
      if (d.type === 'leaf' || d.type === 'petal') {
        ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, p.s * p.z, p.s * 0.45 * p.z, p.rot, 0, TAU); ctx.fill();
      } else {
        ctx.globalAlpha = d.type === 'snow' ? 0.85 : 0.35 + 0.35 * Math.sin(p.ph * 1.7) ** 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.s * p.z, 0, TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

export function vignette(ctx, W, H, a) {
  const g = ctx.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.8);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(10,15,30,${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

// Hex-Farbe mit Deckkraft
function hexA(h, a) {
  let s = h.replace('#', '');
  if (s.length === 3) s = s.split('').map((x) => x + x).join('');
  return `rgba(${parseInt(s.slice(0, 2), 16)},${parseInt(s.slice(2, 4), 16)},${parseInt(s.slice(4, 6), 16)},${a})`;
}
