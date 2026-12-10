// 2D-Seitenansicht: Kamera, Himmel, Parallax-Schichten, Gelände mit Deko, Schütze, Pfeile, Partikel.
// Alles wird mit Canvas-Pfaden gezeichnet, ohne Bilder: flach, ruhig, mit Tiefe durch Dunst.

import { clamp, lerp, rng, makeNoise, fbm, smooth, css, shade, easeOut } from './util.js';

import { SC, launchPoint, drawArcher, drawPuff, drawLounger, drawGlass } from './archer.js';
export { SC, launchPoint, drawArcher, drawPuff, drawLounger, drawGlass };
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

function drawPlanet(ctx, W, H, p, t) {
  const x = W * p.x, y = H * p.y, r = H * p.r;
  const g = ctx.createRadialGradient(x, y, r * 0.9, x, y, r * 2.6);
  g.addColorStop(0, 'rgba(120,180,255,0.3)');
  g.addColorStop(1, 'rgba(120,180,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = '#3f7fd6';
  ctx.fill();
  ctx.clip();
  // Kontinente wandern langsam vorbei
  ctx.fillStyle = '#5fb06a';
  for (const [u, v, q] of [[0.1, -0.3, 0.45], [0.75, 0.25, 0.38], [-0.55, 0.35, 0.3], [1.3, -0.15, 0.28]]) {
    const xx = x + (mod(u + t * 0.008 + 1, 2) - 1) * r * 1.5;
    ctx.beginPath(); ctx.ellipse(xx, y + v * r, q * r, q * r * 0.7, 0.4, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (const [u, v] of [[-0.3, -0.55], [0.35, 0.05], [-0.1, 0.6]]) {
    const xx = x + (mod(u + t * 0.012 + 1, 2) - 1) * r * 1.5;
    ctx.beginPath(); ctx.ellipse(xx, y + v * r, r * 0.42, r * 0.07, -0.1, 0, TAU); ctx.fill();
  }
  // Nachtseite
  ctx.fillStyle = 'rgba(4,8,22,0.6)';
  ctx.beginPath(); ctx.arc(x + r * 0.55, y + r * 0.25, r * 1.08, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawCelestial(ctx, W, H, th, t) {
  if (th.planet) drawPlanet(ctx, W, H, th.planet, t);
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
  ctx.lineWidth = th.parrots ? 2.4 : 1.4;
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
      const s = th.gulls ? 7 : th.parrots ? 6 : 5;
      if (th.parrots) ctx.strokeStyle = ['#e8443a', '#2f8fe0', '#f2c230', '#3fb26a'][(i + f) % 4];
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
    case 'volcano': {
      let v = 0.08 + 0.06 * fbm(c.n1, u * 1.3, 2);
      const j0 = Math.floor(u);
      for (let j = j0 - 1; j <= j0 + 1; j++) {
        const p = Math.max(0, 1 - Math.abs(u - (j + 0.5)) / 0.62);
        let h = Math.pow(p, 1.5);
        if (p > 0.86) h = Math.pow(0.86, 1.5) - (p - 0.86) * 0.35;
        v = Math.max(v, h);
      }
      return v;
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
  const step = 7;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(-10, H + 5);
    for (let sx = -10; sx <= W + 10; sx += step) ctx.lineTo(sx, yAt(sx));
    ctx.lineTo(W + 10, H + 5);
    ctx.closePath();
  };
  path();
  ctx.fill();
  // Krater (Mond)
  if (L.craters) {
    ctx.save();
    ctx.clip();
    const cw = H * 0.09;
    const i0 = Math.floor((off - 40) / cw), i1 = Math.ceil((off + W + 40) / cw);
    for (let i = i0; i <= i1; i++) {
      if (hash(i, L.seed + 41) > 0.55) continue;
      const x = i * cw + hash(i, L.seed + 42) * cw * 0.6 - off;
      const y = yAt(x) + H * (0.012 + 0.04 * hash(i, L.seed + 43));
      const rx = H * (0.012 + 0.02 * hash(i, L.seed + 44));
      ctx.fillStyle = L.craters;
      ctx.beginPath(); ctx.ellipse(x, y, rx, rx * 0.3, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath(); ctx.ellipse(x, y + rx * 0.12, rx, rx * 0.22, 0, 0, Math.PI); ctx.fill();
    }
    ctx.restore();
    path();
  }
  // Vulkan: Glut im Krater, Lavastrom, Rauchfahne
  if (L.kind === 'volcano') {
    const u0 = Math.floor((off - W) / sc), u1 = Math.ceil((off + 2 * W) / sc);
    for (let j = u0 - 1; j <= u1; j++) {
      const sx = (j + 0.5) * sc - off;
      if (sx < -W * 0.5 || sx > W * 1.5) continue;
      const yc = H * L.base - H * L.amp * 0.76;
      const pulse = 0.75 + 0.25 * Math.sin(t * 1.3 + j);
      const gl = ctx.createRadialGradient(sx, yc, 0, sx, yc, H * 0.09);
      gl.addColorStop(0, hexA(L.lava, 0.55 * pulse));
      gl.addColorStop(1, hexA(L.lava, 0));
      ctx.fillStyle = gl;
      ctx.fillRect(sx - H * 0.09, yc - H * 0.09, H * 0.18, H * 0.18);
      ctx.strokeStyle = hexA(L.lava, 0.75);
      ctx.lineWidth = Math.max(1.5, H * 0.004);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx + H * 0.006, yc + H * 0.004);
      ctx.quadraticCurveTo(sx + H * 0.03, yc + H * 0.05, sx + H * 0.025, yc + H * 0.1);
      ctx.quadraticCurveTo(sx + H * 0.02, yc + H * 0.14, sx + H * 0.05, yc + H * 0.17);
      ctx.stroke();
      for (let i = 0; i < 7; i++) {
        const ph = mod(t * 0.06 + i / 7, 1);
        const r = H * (0.012 + ph * 0.05);
        const x = sx + Math.sin(ph * 4 + i) * H * 0.012 + ph * H * 0.09;
        const y = yc - H * 0.01 - ph * H * 0.26;
        ctx.globalAlpha = 0.42 * (1 - ph) * Math.min(1, ph * 8);
        ctx.fillStyle = L.smoke;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    path();
  }
  // Schnee auf Gipfeln
  if (L.snow) {
    ctx.save();
    path();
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
  if (L.animals) {
    const A = L.animals;
    const cw = H * 0.35;
    const i0 = Math.floor((off - 80) / cw), i1 = Math.ceil((off + W + 80) / cw);
    for (let i = i0; i <= i1; i++) {
      if (hash(i, L.seed + 51) > A.density) continue;
      const tx = i * cw + hash(i, L.seed + 52) * cw * 0.6 - off;
      layerAnimal(ctx, A.kind, tx, yAt(tx) + 1, H * 0.026, A.color, t, i, hash(i, L.seed + 53) < 0.5 ? -1 : 1);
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
  if (L.mist) {
    const y0 = H * (L.base - (L.amp || 0) * 0.7), y1 = H * (L.base + 0.03);
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, hexA(L.mist, 0));
    g.addColorStop(1, hexA(L.mist, 0.62));
    ctx.fillStyle = g;
    ctx.fillRect(0, y0, W, y1 - y0);
  }
}

// Tiere als Silhouetten in der Ferne
function layerAnimal(ctx, kind, x, y, s, col, t, i, dir) {
  ctx.fillStyle = col;
  ctx.strokeStyle = col;
  ctx.lineCap = 'round';
  if (kind === 'giraffe') {
    const bob = Math.sin(t * 0.6 + i) * s * 0.08;
    ctx.lineWidth = Math.max(1, s * 0.1);
    ctx.beginPath();
    for (const lx of [-0.32, -0.2, 0.22, 0.34]) { ctx.moveTo(x + lx * s * dir, y); ctx.lineTo(x + lx * s * 0.9 * dir, y - s * 1.05); }
    ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y - s * 1.15, s * 0.5, s * 0.25, -0.12 * dir, 0, TAU); ctx.fill();
    ctx.lineWidth = Math.max(1.4, s * 0.17);
    ctx.beginPath(); ctx.moveTo(x + s * 0.35 * dir, y - s * 1.2); ctx.lineTo(x + s * 0.72 * dir, y - s * 2.35 + bob); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x + s * 0.82 * dir, y - s * 2.38 + bob, s * 0.2, s * 0.1, 0.4 * dir, 0, TAU); ctx.fill();
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.beginPath(); ctx.moveTo(x + s * 0.7 * dir, y - s * 2.45 + bob); ctx.lineTo(x + s * 0.68 * dir, y - s * 2.62 + bob); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - s * 0.48 * dir, y - s * 1.2); ctx.lineTo(x - s * 0.62 * dir, y - s * 0.75); ctx.stroke();
  } else if (kind === 'elephant') {
    const k = s * 1.2;
    ctx.beginPath(); ctx.ellipse(x, y - k * 0.78, k * 0.78, k * 0.5, 0, 0, TAU); ctx.fill();
    for (const lx of [-0.5, -0.25, 0.25, 0.5]) ctx.fillRect(x + lx * k * dir - k * 0.11, y - k * 0.6, k * 0.22, k * 0.6);
    ctx.beginPath(); ctx.arc(x + k * 0.78 * dir, y - k * 0.95, k * 0.36, 0, TAU); ctx.fill();
    ctx.lineWidth = Math.max(1.4, k * 0.14);
    const sw = Math.sin(t * 0.8 + i) * k * 0.08;
    ctx.beginPath(); ctx.moveTo(x + k * 1.0 * dir, y - k * 0.9); ctx.quadraticCurveTo(x + k * 1.25 * dir, y - k * 0.55, x + (k * 1.12 + sw) * dir, y - k * 0.2); ctx.stroke();
    ctx.lineWidth = Math.max(1, k * 0.05);
    ctx.beginPath(); ctx.moveTo(x - k * 0.75 * dir, y - k * 0.9); ctx.lineTo(x - k * 0.9 * dir, y - k * 0.55); ctx.stroke();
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
    case 'acacia': {
      ctx.fillStyle = T.color;
      ctx.strokeStyle = T.color;
      ctx.lineWidth = Math.max(1, s * 0.06);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + s * 0.05, y - s * 0.55); ctx.lineTo(x - s * 0.25, y - s * 0.85); ctx.moveTo(x + s * 0.05, y - s * 0.55); ctx.lineTo(x + s * 0.3, y - s * 0.86); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x, y - s * 0.9, s * 0.62, s * 0.11, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + s * 0.12, y - s * 0.98, s * 0.4, s * 0.09, 0, 0, TAU); ctx.fill();
      break;
    }
    case 'palm': {
      ctx.strokeStyle = T.color;
      ctx.lineCap = 'round';
      const lean = (hash(i, 77) - 0.5) * s * 0.5;
      const tx = x + lean, ty = y - s;
      ctx.lineWidth = Math.max(1, s * 0.06);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + lean * 0.1, y - s * 0.6, tx, ty); ctx.stroke();
      ctx.lineWidth = Math.max(1, s * 0.07);
      const sw = Math.sin(t * 1.2 + i) * s * 0.03;
      for (const [dx, dy] of [[-0.45, 0.15], [-0.3, -0.12], [0.05, -0.2], [0.35, -0.1], [0.48, 0.18]]) {
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo(tx + dx * s * 0.6, ty - s * 0.18, tx + dx * s + sw, ty + dy * s); ctx.stroke();
      }
      break;
    }
    case 'bamboo': {
      ctx.fillStyle = T.color;
      for (let q = 0; q < 3; q++) {
        const bx = x + (q - 1) * s * 0.09;
        const h = s * (0.75 + 0.35 * hash(i * 3 + q, 81));
        const sw = Math.sin(t * 0.9 + i + q) * s * 0.015;
        ctx.beginPath(); ctx.moveTo(bx - s * 0.018, y); ctx.lineTo(bx - s * 0.015 + sw, y - h); ctx.lineTo(bx + s * 0.015 + sw, y - h); ctx.lineTo(bx + s * 0.018, y); ctx.closePath(); ctx.fill();
        for (let l = 0; l < 3; l++) {
          const ly = y - h * (0.55 + l * 0.18);
          ctx.beginPath(); ctx.ellipse(bx + sw + (l % 2 ? 1 : -1) * s * 0.06, ly, s * 0.07, s * 0.016, (l % 2 ? -0.5 : 0.5), 0, TAU); ctx.fill();
        }
      }
      break;
    }
    case 'giantmush': {
      ctx.fillStyle = T.color;
      ctx.fillRect(x - s * 0.06, y - s * 0.7, s * 0.12, s * 0.7);
      ctx.fillStyle = T.cap || T.color;
      ctx.beginPath(); ctx.ellipse(x, y - s * 0.7, s * 0.38, s * 0.24, 0, Math.PI, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.arc(x - s * 0.12, y - s * 0.8, s * 0.04, 0, TAU); ctx.arc(x + s * 0.1, y - s * 0.86, s * 0.035, 0, TAU); ctx.fill();
      break;
    }
    case 'jungle': {
      ctx.fillStyle = T.color;
      ctx.fillRect(x - s * 0.03, y - s * 0.8, s * 0.06, s * 0.8);
      ctx.beginPath();
      ctx.arc(x, y - s * 0.92, s * 0.3, 0, TAU);
      ctx.arc(x - s * 0.3, y - s * 0.78, s * 0.24, 0, TAU);
      ctx.arc(x + s * 0.32, y - s * 0.8, s * 0.25, 0, TAU);
      ctx.arc(x + s * 0.05, y - s * 0.66, s * 0.22, 0, TAU);
      ctx.fill();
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

// ---------- Wasser (Floßfahrt): Spiegel bei 0, Boote mit Deck, am Ende ein Strand ----------
// Gegen Ende kommt Dünung auf: lange, langsame Wellen laufen Richtung Strand. Die Boote reiten
// darauf (heben, senken, neigen sich), und weil der Schütze mitkippt, ändert sich sein Bogenwinkel.
export const SWELL_A = 0.3;                 // Wellenhöhe (m) bei voller Dünung
export const SWELL_K = (Math.PI * 2) / 16;  // Wellenlänge 16 m
export const SWELL_W = (Math.PI * 2) / 4.6; // eine Welle alle 4,6 s
export class WaterTerrain {
  constructor() {
    this.boats = [];
    this.beachX = null;
    this.water = true;
    this.sea = 0; // Stärke der Dünung (0 = spiegelglatt, 1 = voll)
    this.t = 0;   // Zeit für die Wellen
  }
  // Höhe der Dünung bei x (vor dem Strand läuft sie flach aus)
  swell(x) {
    if (!(this.sea > 0)) return 0;
    let a = this.sea * SWELL_A;
    if (this.beachX != null) a *= clamp((this.beachX - 1 - x) / 10, 0, 1);
    return a * Math.sin(SWELL_K * x - SWELL_W * this.t);
  }
  swellSlope(x) { return this.sea > 0 ? (this.swell(x + 0.25) - this.swell(x - 0.25)) / 0.5 : 0; }
  // Grund: tief, nur vor dem Strand steigt er an und kommt bei beachX aus dem Wasser
  floor(x) {
    if (this.beachX == null) return -8;
    const d = x - this.beachX;
    // flacher Hang vor dem Strand, weiter draußen fällt er steil ab (bis unter den Bildrand)
    if (d < 0) return Math.max(-80, d * 0.5 - 0.06 * d * d);
    return 0.9 * smooth(clamp(d / 4, 0, 1)) + 0.12 * Math.sin(d * 0.35) * clamp((d - 4) / 4, 0, 1);
  }
  // Deck mit Schaukeln (b.bob: auf und ab, b.roll: Neigung; setzt die Wanderung jedes Bild)
  deck(x) {
    let y = -Infinity;
    for (const b of this.boats) {
      if (!b.gone && Math.abs(x - b.x) <= b.w) y = Math.max(y, b.deck + (b.bob || 0) + (x - b.x) * Math.tan(b.roll || 0));
    }
    return y;
  }
  // Deck ohne Schaukeln (für die Kamera, damit das Bild ruhig bleibt)
  deck0(x) {
    let y = -Infinity;
    for (const b of this.boats) if (!b.gone && Math.abs(x - b.x) <= b.w) y = Math.max(y, b.deck);
    return y;
  }
  // Worauf ein Pfeil trifft: Wasser, Strand oder Deck
  h(x) { return Math.max(this.swell(x), this.floor(x), this.deck(x)); }
  hs(x) { return Math.max(0, this.floor(x), this.deck0(x)); }
  slope(x) { return (this.h(x + 0.4) - this.h(x - 0.4)) / 0.8; }
  decoY(x) { return this.floor(x) > -0.4 || this.deck0(x) > -1 ? null : this.swell(x); }
}

// Wasserspiegel in Bildschirm-y (mit leichten Wellen, dazu die Dünung, wenn terrain sie hat)
export function waterY(cam, x, t, terrain) {
  const sw = terrain && terrain.swell ? terrain.swell(x) : 0;
  return cam.sy(sw) + Math.sin(x * 1.2 + t * 1.7) * cam.s * 0.035 + Math.sin(x * 0.45 - t * 0.9) * cam.s * 0.03;
}

function drawWater(ctx, cam, terrain, th, t) {
  const W = cam.W, H = cam.H, G = th.ground, k = cam.s;
  const step = 5;
  const hasBeach = terrain.beachX != null;
  // Sand: Strand und Hang unter Wasser
  if (hasBeach && cam.sx(terrain.beachX - 60) < W + 10) {
    const x0 = Math.max(-10, cam.sx(terrain.beachX - 60));
    const g = ctx.createLinearGradient(0, cam.sy(1), 0, H);
    g.addColorStop(0, G.sand);
    g.addColorStop(1, G.sandDark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0, H + 5);
    for (let sx = x0; sx <= W + 10; sx += step) ctx.lineTo(sx, Math.min(H + 5, cam.sy(terrain.floor(cam.wx(sx)))));
    ctx.lineTo(W + 10, H + 5);
    ctx.closePath();
    ctx.fill();
  }
  // Wasser vom Spiegel bis zum Grund
  const xs1 = hasBeach ? Math.min(W + 10, cam.sx(terrain.beachX)) : W + 10;
  if (xs1 <= -10) return;
  const xs = [];
  for (let sx = -10; sx < xs1; sx += step) xs.push(sx);
  xs.push(xs1);
  const surf = (sx) => waterY(cam, cam.wx(sx), t, terrain);
  ctx.beginPath();
  xs.forEach((sx, i) => (i ? ctx.lineTo(sx, surf(sx)) : ctx.moveTo(sx, surf(sx))));
  for (let i = xs.length - 1; i >= 0; i--) {
    const sx = xs[i];
    const fy = hasBeach ? Math.min(H + 5, cam.sy(terrain.floor(cam.wx(sx)))) : H + 5;
    ctx.lineTo(sx, Math.max(fy, surf(sx)));
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(0, cam.sy(0), 0, H);
  g.addColorStop(0, G.top);
  g.addColorStop(1, G.bottom);
  ctx.fillStyle = g;
  ctx.fill();
  // Lichtstreifen im Wasser
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = Math.max(1, k * 0.05);
  ctx.lineCap = 'round';
  const cw = 2.2;
  const i0 = Math.floor(cam.wx(-20) / cw), i1 = Math.ceil(cam.wx(W + 20) / cw);
  for (let i = i0; i <= i1; i++) {
    for (let d = 0; d < 3; d++) {
      if (hash(i, d * 5 + 11) > 0.5) continue;
      const x = (i + hash(i, d * 5 + 12)) * cw + Math.sin(t * 0.6 + i + d) * 0.3;
      const y = cam.sy(-0.35 - d * 1.1 - hash(i, d * 5 + 13) * 0.8);
      const len = k * (0.4 + hash(i, d * 5 + 14) * 0.8);
      ctx.beginPath(); ctx.moveTo(cam.sx(x), y); ctx.lineTo(cam.sx(x) + len, y); ctx.stroke();
    }
  }
  ctx.restore();
  // Schaumkante
  ctx.strokeStyle = G.rim;
  ctx.lineWidth = clamp(k * 0.07, 1.5, 3);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  xs.forEach((sx, i) => (i ? ctx.lineTo(sx, surf(sx)) : ctx.moveTo(sx, surf(sx))));
  ctx.stroke();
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
const BIG = new Set(['pine', 'round', 'cypress', 'olive', 'cactus', 'snowpine', 'acacia', 'palm', 'bamboo', 'bigmush', 'panda', 'rover']);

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
      const gy = terrain.decoY ? terrain.decoY(x) : terrain.h(x);
      if (gy == null) continue;
      const sx = cam.sx(x), sy = cam.sy(gy);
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
    case 'acacia': {
      const h = k * (2.4 + r * 1.1), cw = k * (1.5 + r * 0.5);
      ctx.strokeStyle = d.trunk;
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(2, k * 0.16);
      ctx.beginPath(); ctx.moveTo(x, y + 1); ctx.lineTo(x + k * 0.15, y - h * 0.55);
      ctx.lineTo(x - cw * 0.45, y - h * 0.95); ctx.moveTo(x + k * 0.15, y - h * 0.55); ctx.lineTo(x + cw * 0.5, y - h * 0.97); ctx.stroke();
      ctx.fillStyle = css(shade(d.color, -0.12));
      ctx.beginPath(); ctx.ellipse(x, y - h, cw, k * 0.34, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = d.color;
      ctx.beginPath(); ctx.ellipse(x - cw * 0.15, y - h - k * 0.12, cw * 0.8, k * 0.28, 0, 0, TAU); ctx.ellipse(x + cw * 0.35, y - h - k * 0.2, cw * 0.55, k * 0.22, 0, 0, TAU); ctx.fill();
      break;
    }
    case 'termite': {
      const h = k * (0.9 + r * 0.6);
      ctx.fillStyle = d.color;
      ctx.beginPath(); ctx.moveTo(x - k * 0.38, y + 2);
      ctx.quadraticCurveTo(x - k * 0.25, y - h * 0.5, x - k * 0.08, y - h);
      ctx.quadraticCurveTo(x + k * 0.02, y - h * 1.05, x + k * 0.08, y - h * 0.75);
      ctx.quadraticCurveTo(x + k * 0.2, y - h * 0.78, x + k * 0.22, y - h * 0.55);
      ctx.quadraticCurveTo(x + k * 0.3, y - h * 0.2, x + k * 0.36, y + 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.1)';
      ctx.beginPath(); ctx.ellipse(x + k * 0.12, y - h * 0.35, k * 0.12, h * 0.3, 0, 0, TAU); ctx.fill();
      break;
    }
    case 'palm': {
      const h = k * (3.2 + r * 1.6);
      const lean = (r - 0.5) * k * 1.6 + wind * k * 0.1;
      const tx = x + lean, ty = y - h;
      ctx.strokeStyle = d.trunk;
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(2, k * 0.22);
      ctx.beginPath(); ctx.moveTo(x, y + 1); ctx.quadraticCurveTo(x - lean * 0.2, y - h * 0.55, tx, ty); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.15)';
      ctx.lineWidth = Math.max(1, k * 0.05);
      for (let q = 1; q < 7; q++) {
        const u = q / 7, px = (1 - u) * (1 - u) * x + 2 * u * (1 - u) * (x - lean * 0.2) + u * u * tx, py = (1 - u) * (1 - u) * y + 2 * u * (1 - u) * (y - h * 0.55) + u * u * ty;
        ctx.beginPath(); ctx.moveTo(px - k * 0.1, py); ctx.lineTo(px + k * 0.1, py - k * 0.03); ctx.stroke();
      }
      const sw = Math.sin(t * 1.4 + i) * k * 0.12 + wind * k * 0.08;
      for (const [dx, dy, c2] of [[-1.5, 0.55, 0], [-1.05, -0.3, 1], [-0.1, -0.65, 0], [0.95, -0.35, 1], [1.55, 0.5, 0], [0.45, 0.75, 1], [-0.6, 0.8, 1]]) {
        ctx.fillStyle = c2 ? css(shade(d.color, -0.12)) : d.color;
        const ex = tx + dx * k + sw, ey = ty + dy * k;
        const mx = tx + dx * k * 0.5, my = ty - k * 0.45 + dy * k * 0.2;
        ctx.beginPath(); ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo(mx, my - k * 0.22, ex, ey);
        ctx.quadraticCurveTo(mx, my + k * 0.12, tx, ty + k * 0.05);
        ctx.fill();
      }
      ctx.fillStyle = '#6b4a2c';
      ctx.beginPath(); ctx.arc(tx - k * 0.12, ty + k * 0.12, k * 0.13, 0, TAU); ctx.arc(tx + k * 0.12, ty + k * 0.14, k * 0.13, 0, TAU); ctx.fill();
      break;
    }
    case 'fern': {
      ctx.strokeStyle = d.color;
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1.2, k * 0.06);
      const h = k * (0.5 + r * 0.35);
      ctx.beginPath();
      for (let b = -2; b <= 2; b++) {
        const ex = x + b * h * 0.55 + sway * h, ey = y - h * (1 - Math.abs(b) * 0.28);
        ctx.moveTo(x, y + 1); ctx.quadraticCurveTo(x + b * h * 0.15, y - h * 0.9, ex, ey);
      }
      ctx.stroke();
      break;
    }
    case 'monstera': {
      ctx.strokeStyle = css(shade(d.color, -0.15));
      ctx.lineWidth = Math.max(1, k * 0.04);
      for (const [dx, h, rot] of [[-0.25, 0.75, -0.5], [0.2, 0.95, 0.4], [0.02, 0.55, 0.05]]) {
        const lx = x + dx * k + sway * k * 0.6, ly = y - h * k;
        ctx.beginPath(); ctx.moveTo(x, y + 1); ctx.quadraticCurveTo(x + dx * k * 0.3, y - h * k * 0.5, lx, ly + k * 0.1); ctx.stroke();
        ctx.fillStyle = d.color;
        ctx.beginPath(); ctx.ellipse(lx, ly, k * 0.42, k * 0.28, rot, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.moveTo(lx - Math.cos(rot) * k * 0.38, ly - Math.sin(rot) * k * 0.38); ctx.lineTo(lx + Math.cos(rot) * k * 0.38, ly + Math.sin(rot) * k * 0.38); ctx.stroke();
      }
      break;
    }
    case 'bamboo': {
      for (let q = 0; q < 4; q++) {
        const rq = hash(i * 7 + q, 91);
        const bx = x + (q - 1.5) * k * 0.32;
        const h = k * (4 + rq * 3.5);
        const sw = (Math.sin(t * 1.1 + i + q) * 0.04 + wind * 0.02) * h;
        const w = k * 0.15;
        ctx.fillStyle = q % 2 ? d.color2 : d.color;
        ctx.beginPath(); ctx.moveTo(bx - w / 2, y + 1); ctx.lineTo(bx - w / 2 + sw, y - h); ctx.lineTo(bx + w / 2 + sw, y - h); ctx.lineTo(bx + w / 2, y + 1); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(30,50,20,0.35)';
        ctx.lineWidth = Math.max(1, k * 0.04);
        for (let n = 1; n * k * 0.75 < h; n++) {
          const u = (n * k * 0.75) / h;
          ctx.beginPath(); ctx.moveTo(bx - w / 2 + sw * u, y - n * k * 0.75); ctx.lineTo(bx + w / 2 + sw * u, y - n * k * 0.75); ctx.stroke();
        }
        ctx.fillStyle = q % 2 ? d.color : d.color2;
        for (let l = 0; l < 3; l++) {
          const u = 0.6 + l * 0.15;
          const lx = bx + sw * u, ly = y - h * u;
          const sd = (l + q) % 2 ? 1 : -1;
          ctx.beginPath(); ctx.ellipse(lx + sd * k * 0.35, ly + k * 0.08, k * 0.38, k * 0.07, sd * 0.35, 0, TAU); ctx.fill();
        }
      }
      break;
    }
    case 'panda': {
      const f = r < 0.5 ? -1 : 1;
      const s = k * 0.95;
      const B = '#26262c', Wt = '#f7f6f2';
      ctx.fillStyle = B;
      ctx.beginPath(); ctx.ellipse(x - s * 0.25 * f, y - s * 0.12, s * 0.22, s * 0.14, 0, 0, TAU); ctx.ellipse(x + s * 0.28 * f, y - s * 0.12, s * 0.22, s * 0.14, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = Wt;
      ctx.beginPath(); ctx.ellipse(x, y - s * 0.55, s * 0.45, s * 0.48, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = B;
      ctx.beginPath(); ctx.ellipse(x, y - s * 0.72, s * 0.46, s * 0.14, 0, 0, TAU); ctx.fill();
      const chew = Math.sin(t * 5 + i) * s * 0.03;
      ctx.lineCap = 'round';
      ctx.strokeStyle = B;
      ctx.lineWidth = s * 0.17;
      ctx.beginPath(); ctx.moveTo(x + s * 0.25 * f, y - s * 0.7); ctx.lineTo(x + s * 0.4 * f, y - s * 0.98 + chew); ctx.stroke();
      ctx.strokeStyle = '#7fae55';
      ctx.lineWidth = s * 0.07;
      ctx.beginPath(); ctx.moveTo(x + s * 0.2 * f, y - s * 0.6 + chew); ctx.lineTo(x + s * 0.62 * f, y - s * 1.3 + chew); ctx.stroke();
      const hx = x + s * 0.12 * f, hy = y - s * 1.22;
      ctx.fillStyle = B;
      ctx.beginPath(); ctx.arc(hx - s * 0.24, hy - s * 0.25, s * 0.12, 0, TAU); ctx.arc(hx + s * 0.24, hy - s * 0.25, s * 0.12, 0, TAU); ctx.fill();
      ctx.fillStyle = Wt;
      ctx.beginPath(); ctx.ellipse(hx, hy, s * 0.36, s * 0.32, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = B;
      ctx.beginPath(); ctx.ellipse(hx - s * 0.03 + s * 0.14 * f, hy - s * 0.02, s * 0.08, s * 0.11, 0.5 * f, 0, TAU); ctx.ellipse(hx - s * 0.14 * f + s * 0.02, hy - s * 0.02, s * 0.075, s * 0.1, -0.5 * f, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(hx + s * 0.04 * f, hy + s * 0.14, s * 0.06, s * 0.04, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(hx + s * 0.155 * f, hy - s * 0.04, s * 0.025, 0, TAU); ctx.arc(hx - s * 0.1 * f, hy - s * 0.04, s * 0.025, 0, TAU); ctx.fill();
      break;
    }
    case 'bigmush': {
      const h = k * (1.1 + r * 0.9), cr = k * (0.65 + r * 0.35);
      ctx.fillStyle = '#efe3cf';
      ctx.beginPath(); ctx.moveTo(x - k * 0.16, y + 1); ctx.quadraticCurveTo(x - k * 0.1, y - h * 0.6, x - k * 0.12, y - h); ctx.lineTo(x + k * 0.12, y - h); ctx.quadraticCurveTo(x + k * 0.1, y - h * 0.6, x + k * 0.16, y + 1); ctx.fill();
      const col = d.colors[Math.floor(r * 53) % d.colors.length];
      const gl = ctx.createRadialGradient(x, y - h, 0, x, y - h, cr * 2.2);
      gl.addColorStop(0, hexA(col, 0.28));
      gl.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = gl;
      ctx.fillRect(x - cr * 2.2, y - h - cr * 2.2, cr * 4.4, cr * 4.4);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(x, y - h + k * 0.05, cr, cr * 0.72, 0, Math.PI, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (const [dx, dy, rr] of [[-0.45, -0.25, 0.12], [0.1, -0.5, 0.15], [0.5, -0.2, 0.1], [-0.1, -0.15, 0.08]]) {
        ctx.beginPath(); ctx.arc(x + dx * cr, y - h + dy * cr, rr * cr, 0, TAU); ctx.fill();
      }
      break;
    }
    case 'glowmush': {
      const a = 0.55 + 0.35 * Math.sin(t * 1.8 + i * 1.3);
      const gl = ctx.createRadialGradient(x, y - k * 0.15, 0, x, y - k * 0.15, k * 0.7);
      gl.addColorStop(0, hexA(d.color, 0.45 * a));
      gl.addColorStop(1, hexA(d.color, 0));
      ctx.fillStyle = gl;
      ctx.fillRect(x - k * 0.7, y - k * 0.85, k * 1.4, k * 1.4);
      for (let q = 0; q < 3; q++) {
        const mx = x + (q - 1) * k * 0.14, mh = k * (0.12 + ((q + 1) % 3) * 0.06);
        ctx.fillStyle = '#e8f8f4';
        ctx.fillRect(mx - k * 0.015, y - mh, k * 0.03, mh);
        ctx.fillStyle = d.color;
        ctx.beginPath(); ctx.ellipse(mx, y - mh, k * 0.07, k * 0.05, 0, Math.PI, TAU); ctx.fill();
      }
      break;
    }
    case 'crater': {
      const w = k * (0.8 + r * 0.7);
      ctx.fillStyle = d.color;
      ctx.beginPath(); ctx.ellipse(x, y + k * 0.06, w, k * 0.13, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = Math.max(1, k * 0.04);
      ctx.beginPath(); ctx.ellipse(x, y + k * 0.06, w, k * 0.13, 0, 0, Math.PI); ctx.stroke();
      break;
    }
    case 'lavarock': {
      const w = k * (0.5 + r * 0.5), h = w * 0.6;
      ctx.fillStyle = d.color;
      ctx.beginPath(); ctx.moveTo(x - w / 2, y + 2); ctx.lineTo(x - w * 0.35, y - h * 0.8); ctx.lineTo(x, y - h); ctx.lineTo(x + w * 0.4, y - h * 0.6); ctx.lineTo(x + w / 2, y + 2); ctx.closePath(); ctx.fill();
      const a = 0.6 + 0.3 * Math.sin(t * 2 + i);
      ctx.strokeStyle = hexA(d.glow, a);
      ctx.lineWidth = Math.max(1, k * 0.04);
      ctx.beginPath(); ctx.moveTo(x - w * 0.2, y - h * 0.7); ctx.lineTo(x - w * 0.05, y - h * 0.35); ctx.lineTo(x + w * 0.15, y - h * 0.15); ctx.stroke();
      break;
    }
    case 'lavacrack': {
      const a = 0.45 + 0.35 * Math.sin(t * 1.6 + i * 2.3);
      ctx.strokeStyle = hexA(d.color, a);
      ctx.lineWidth = Math.max(1.4, k * 0.06);
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - k * 0.4, y + k * 0.12); ctx.lineTo(x - k * 0.1, y + k * 0.2); ctx.lineTo(x + k * 0.15, y + k * 0.14); ctx.lineTo(x + k * 0.45, y + k * 0.24); ctx.stroke();
      break;
    }
    case 'steam': {
      ctx.fillStyle = 'rgba(30,20,22,0.6)';
      ctx.beginPath(); ctx.ellipse(x, y + 1, k * 0.2, k * 0.06, 0, 0, TAU); ctx.fill();
      for (let q = 0; q < 4; q++) {
        const ph = mod(t * 0.35 + q / 4 + r, 1);
        ctx.fillStyle = `rgba(240,236,232,${0.35 * (1 - ph)})`;
        ctx.beginPath(); ctx.arc(x + Math.sin(ph * 5 + q) * k * 0.15 + ph * k * 0.3, y - ph * k * 2.2, k * (0.15 + ph * 0.45), 0, TAU); ctx.fill();
      }
      break;
    }
    case 'rover': {
      const s = k * 0.8;
      ctx.fillStyle = '#5f6470';
      for (const dx of [-0.55, 0, 0.55]) { ctx.beginPath(); ctx.arc(x + dx * s, y - s * 0.18, s * 0.2, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#d9b44a';
      ctx.fillRect(x - s * 0.7, y - s * 0.62, s * 1.4, s * 0.34);
      ctx.fillStyle = '#eef0f4';
      ctx.fillRect(x - s * 0.55, y - s * 0.78, s * 1.0, s * 0.18);
      ctx.strokeStyle = '#c9ccd4';
      ctx.lineWidth = Math.max(1, s * 0.05);
      ctx.beginPath(); ctx.moveTo(x + s * 0.4, y - s * 0.78); ctx.lineTo(x + s * 0.45, y - s * 1.25); ctx.stroke();
      ctx.fillStyle = '#eef0f4';
      const tilt = Math.sin(t * 0.7 + i) * 0.4;
      ctx.beginPath(); ctx.ellipse(x + s * 0.45, y - s * 1.3, s * 0.22, s * 0.08, tilt, 0, TAU); ctx.fill();
      break;
    }
    case 'lily': {
      ctx.fillStyle = d.color;
      ctx.beginPath(); ctx.ellipse(x, y + k * 0.03, k * 0.38, k * 0.07, 0, 0, TAU); ctx.fill();
      if (r > 0.45) {
        ctx.fillStyle = r > 0.75 ? '#ffd7e6' : '#ffffff';
        ctx.beginPath(); ctx.ellipse(x + k * 0.05, y - k * 0.05, k * 0.12, k * 0.08, 0, Math.PI, TAU); ctx.fill();
        ctx.fillStyle = '#ffd84a';
        ctx.beginPath(); ctx.arc(x + k * 0.05, y - k * 0.07, k * 0.03, 0, TAU); ctx.fill();
      }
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
    if (th.ground.water) drawWater(ctx, cam, opt.terrain, th, opt.t);
    else drawGround(ctx, cam, opt.terrain, th, opt.t);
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
      case 'firefly': p.s = 1.4 + r() * 1.4; p.vy = (r() - 0.5) * 10; p.y = H * (0.35 + r() * 0.6); break;
      case 'ember': p.s = 0.9 + r() * 1.4; p.vy = -(14 + r() * 26); if (top) p.y = H + 8; break;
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
      const drift = d.type === 'dust' ? 30 : d.type === 'snow' ? 8 : d.type === 'firefly' ? 0 : 6;
      p.x += (wind * 9 + drift + Math.sin(p.ph) * 8) * dt * p.z - dxPx * 0.4 * p.z;
      p.y += p.vy * dt * p.z + (d.type === 'leaf' || d.type === 'petal' ? Math.sin(p.ph * 1.3) * 14 * dt : d.type === 'firefly' ? Math.sin(p.ph * 0.7) * 12 * dt : 0);
      if (d.type === 'firefly' && (p.y < H * 0.3 || p.y > H)) p.vy = -p.vy;
      if (p.y > H + 12) this.spawn(p, W, H, true);
      if (p.y < -14) { if (d.type === 'ember') this.spawn(p, W, H, true); else p.y = H + 10; }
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
      } else if (d.type === 'firefly') {
        const a = Math.max(0, Math.sin(p.ph * 0.9)) ** 2;
        ctx.globalAlpha = 0.18 * a;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.s * 4 * p.z, 0, TAU); ctx.fill();
        ctx.globalAlpha = 0.9 * a;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.s * p.z, 0, TAU); ctx.fill();
      } else if (d.type === 'ember') {
        ctx.globalAlpha = 0.45 + 0.4 * Math.sin(p.ph * 3) ** 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.s * p.z, 0, TAU); ctx.fill();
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
