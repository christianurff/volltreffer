// Renderer: projiziert die 3D-Welt mit einer einfachen Lochkamera auf ein Canvas.
// Alles ist Vektorgrafik (Pfade), daher bleibt es bei jedem Zoom scharf.

import { clamp, lerp, mixc, css, mix, shade, easeInOut } from './util.js';

export const NEAR = 0.2;

export class Camera {
  constructor() {
    this.x = 0; this.y = 1.6; this.z = 0;
    this.yaw = 0; this.pitch = 0;
    this.f = 800; this.cx = 0; this.cy = 0;
    this.setup();
  }
  setup() {
    this.cY = Math.cos(this.yaw); this.sY = Math.sin(this.yaw);
    this.cP = Math.cos(this.pitch); this.sP = Math.sin(this.pitch);
  }
  copyFrom(o) {
    this.x = o.x; this.y = o.y; this.z = o.z; this.yaw = o.yaw; this.pitch = o.pitch; this.f = o.f;
  }
}

// Kamera-Raum-Koordinaten in C
export const C = new Float64Array(3);
export function toCam(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const x1 = dx * cam.cY - dz * cam.sY;
  const z1 = dx * cam.sY + dz * cam.cY;
  C[0] = x1;
  C[1] = dy * cam.cP - z1 * cam.sP;
  C[2] = dy * cam.sP + z1 * cam.cP;
}
// Projektion in S = {x, y, z, k}; k = Pixel pro Meter in dieser Tiefe
export const S = { x: 0, y: 0, z: 0, k: 0 };
export function proj(cam, x, y, z) {
  toCam(cam, x, y, z);
  if (C[2] < NEAR) return false;
  S.z = C[2];
  S.k = cam.f / C[2];
  S.x = cam.cx + C[0] * S.k;
  S.y = cam.cy - C[1] * S.k;
  return true;
}
export function dirScreen(cam, az, el, out) {
  const ce = Math.cos(el);
  const dx = ce * Math.sin(az), dy = Math.sin(el), dz = ce * Math.cos(az);
  const x1 = dx * cam.cY - dz * cam.sY;
  const z1 = dx * cam.sY + dz * cam.cY;
  const y2 = dy * cam.cP - z1 * cam.sP;
  const z2 = dy * cam.sP + z1 * cam.cP;
  if (z2 < 0.05) return false;
  out.x = cam.cx + (cam.f * x1) / z2;
  out.y = cam.cy - (cam.f * y2) / z2;
  return true;
}

export const fogT = (th, d) => 1 - Math.exp(-Math.max(0, d) / th.fog);

// ---------- Polygone mit Clipping an der Near-Ebene ----------
let bufA = new Float64Array(3 * 2048);
let bufB = new Float64Array(3 * 4096);
function ensure(n) {
  if (bufA.length < n * 3) {
    bufA = new Float64Array(n * 3 * 2);
    bufB = new Float64Array(n * 6 * 2);
  }
}
// stride 2: [x,z,...] auf y=yConst; stride 3: [x,y,z,...]
export function polyPath(ctx, cam, pts, stride, yConst = 0) {
  const n = pts.length / stride;
  ensure(n + 4);
  let m = 0;
  for (let i = 0; i < n; i++) {
    const o = i * stride;
    if (stride === 2) toCam(cam, pts[o], yConst, pts[o + 1]);
    else toCam(cam, pts[o], pts[o + 1], pts[o + 2]);
    bufA[m++] = C[0]; bufA[m++] = C[1]; bufA[m++] = C[2];
  }
  let k = 0;
  for (let i = 0; i < n; i++) {
    const j = i + 1 === n ? 0 : i + 1;
    const ax = bufA[i * 3], ay = bufA[i * 3 + 1], az = bufA[i * 3 + 2];
    const bx = bufA[j * 3], by = bufA[j * 3 + 1], bz = bufA[j * 3 + 2];
    const ain = az >= NEAR, bin = bz >= NEAR;
    if (ain) { bufB[k++] = ax; bufB[k++] = ay; bufB[k++] = az; }
    if (ain !== bin) {
      const t = (NEAR - az) / (bz - az);
      bufB[k++] = ax + (bx - ax) * t; bufB[k++] = ay + (by - ay) * t; bufB[k++] = NEAR;
    }
  }
  const outN = k / 3;
  if (outN < 3) return false;
  const f = cam.f, cx = cam.cx, cy = cam.cy;
  ctx.beginPath();
  for (let i = 0; i < outN; i++) {
    const z = bufB[i * 3 + 2];
    const sx = cx + (f * bufB[i * 3]) / z;
    const sy = cy - (f * bufB[i * 3 + 1]) / z;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  return true;
}

// Linie im 3D-Raum, an der Near-Ebene geclippt; liefert Bildschirmpunkte in L2
export const L2 = { x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0 };
export function line3(cam, ax, ay, az, bx, by, bz) {
  toCam(cam, ax, ay, az);
  let x0 = C[0], y0 = C[1], z0 = C[2];
  toCam(cam, bx, by, bz);
  let x1 = C[0], y1 = C[1], z1 = C[2];
  if (z0 < NEAR && z1 < NEAR) return false;
  if (z0 < NEAR) { const t = (NEAR - z0) / (z1 - z0); x0 += (x1 - x0) * t; y0 += (y1 - y0) * t; z0 = NEAR; }
  if (z1 < NEAR) { const t = (NEAR - z1) / (z0 - z1); x1 += (x0 - x1) * t; y1 += (y0 - y1) * t; z1 = NEAR; }
  L2.x0 = cam.cx + (cam.f * x0) / z0; L2.y0 = cam.cy - (cam.f * y0) / z0; L2.z0 = z0;
  L2.x1 = cam.cx + (cam.f * x1) / z1; L2.y1 = cam.cy - (cam.f * y1) / z1; L2.z1 = z1;
  return true;
}

const circ = (ctx, x, y, r) => { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); };

// ---------- Himmel ----------
function drawSky(ctx, W, H, cam, th, horizonY) {
  const yEnd = Math.min(H, horizonY + 2);
  if (yEnd <= 0) return;
  const top = horizonY - cam.f * Math.tan(0.75);
  const g = ctx.createLinearGradient(0, top, 0, horizonY);
  for (const [s, c] of th.sky) g.addColorStop(s, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, yEnd);
}

const P2 = { x: 0, y: 0 };
function drawStars(ctx, cam, sc, t, horizonY) {
  ctx.fillStyle = '#ffffff';
  for (const s of sc.stars) {
    if (!dirScreen(cam, s.az, s.el, P2)) continue;
    if (P2.y > horizonY - 2) continue;
    const a = 0.35 + 0.65 * s.m * (0.6 + 0.4 * Math.sin(t * (1.5 + s.m * 2) + s.ph));
    ctx.globalAlpha = a;
    const r = 0.6 + s.m * 1.3;
    ctx.fillRect(P2.x - r / 2, P2.y - r / 2, r, r);
  }
  ctx.globalAlpha = 1;
}

function drawAurora(ctx, cam, th, t) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const cols = th.aurora.colors;
  for (let r = 0; r < 3; r++) {
    const N = 56;
    const bot = [], top = [];
    let ok = true;
    let yMin = 1e9, yMax = -1e9;
    for (let i = 0; i <= N; i++) {
      const az = -1.25 + (2.5 * i) / N;
      const el = 0.12 + r * 0.045 + 0.035 * Math.sin(az * 2.6 + t * 0.22 + r * 2.1) + 0.012 * Math.sin(az * 9 - t * 0.5 + r);
      const hgt = 0.05 + 0.06 * (0.5 + 0.5 * Math.sin(az * 4.3 + t * 0.3 + r * 1.7));
      if (!dirScreen(cam, az, el, P2)) { ok = false; break; }
      bot.push(P2.x, P2.y);
      yMax = Math.max(yMax, P2.y);
      dirScreen(cam, az, el + hgt, P2);
      top.push(P2.x, P2.y);
      yMin = Math.min(yMin, P2.y);
    }
    if (!ok) continue;
    const g = ctx.createLinearGradient(0, yMin, 0, yMax);
    const col = cols[r % cols.length];
    const pulse = 0.75 + 0.25 * Math.sin(t * 0.6 + r * 2);
    g.addColorStop(0, css(col, 0));
    g.addColorStop(0.6, css(col, 0.18 * pulse));
    g.addColorStop(1, css(col, 0.5 * pulse));
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let i = 0; i < bot.length; i += 2) (i ? ctx.lineTo(bot[i], bot[i + 1]) : ctx.moveTo(bot[i], bot[i + 1]));
    for (let i = top.length - 2; i >= 0; i -= 2) ctx.lineTo(top[i], top[i + 1]);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawSun(ctx, W, H, cam, th) {
  const s = th.sun;
  if (!dirScreen(cam, s.az, s.el, P2)) return;
  const gr = Math.min(cam.f * s.glowR, Math.max(W, H) * 1.6);
  const g = ctx.createRadialGradient(P2.x, P2.y, 0, P2.x, P2.y, gr);
  g.addColorStop(0, css(s.glow, s.glowA));
  g.addColorStop(0.3, css(s.glow, s.glowA * 0.35));
  g.addColorStop(1, css(s.glow, 0));
  ctx.fillStyle = g;
  ctx.fillRect(P2.x - gr, P2.y - gr, gr * 2, gr * 2);
  const r = cam.f * s.r;
  if (P2.x + r < 0 || P2.x - r > W || P2.y + r < 0 || P2.y - r > H) return;
  ctx.fillStyle = s.color;
  ctx.beginPath(); circ(ctx, P2.x, P2.y, r); ctx.fill();
  if (s.type === 'moon') {
    ctx.fillStyle = 'rgba(150,165,200,0.35)';
    ctx.beginPath();
    circ(ctx, P2.x - r * 0.3, P2.y - r * 0.2, r * 0.22);
    circ(ctx, P2.x + r * 0.25, P2.y + r * 0.3, r * 0.16);
    circ(ctx, P2.x + r * 0.1, P2.y - r * 0.4, r * 0.1);
    ctx.fill();
  }
}

function drawClouds(ctx, W, cam, sc, th, t, wind) {
  const cl = th.clouds;
  if (!cl.n) return;
  for (const c of sc.clouds) {
    let az = c.az + t * 0.0025 * c.sp * (wind >= 0 ? 1 : -1) * (0.4 + Math.min(1, Math.abs(wind) / 4));
    az = ((az + 1.5) % 3 + 3) % 3 - 1.5;
    if (!dirScreen(cam, az, c.el, P2)) continue;
    const sz = cam.f * c.w * 0.5;
    if (P2.x + sz * 2 < 0 || P2.x - sz * 2 > W) continue;
    const base = P2.y + sz * 0.12;
    for (let pass = 0; pass < 2; pass++) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(P2.x - sz * 3, P2.y - sz * 3, sz * 6, sz * 3 + (base - P2.y) + (pass === 0 ? sz * 0.07 : 0));
      ctx.clip();
      ctx.fillStyle = css(pass === 0 ? cl.shade : cl.color, cl.alpha);
      ctx.beginPath();
      const lift = pass === 0 ? 0 : -sz * 0.05;
      for (const p of c.puffs) {
        const x = P2.x + p.dx * sz, y = P2.y + p.dy * sz + lift + sz * 0.1;
        if (cl.flat) { ctx.moveTo(x + p.r * sz * 1.9, y); ctx.ellipse(x, y, p.r * sz * 1.9, p.r * sz * 0.65, 0, 0, Math.PI * 2); }
        else circ(ctx, x, y, p.r * sz);
      }
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawBirds(ctx, cam, sc, th, t) {
  if (!th.birds || !sc.birds.length) return;
  ctx.strokeStyle = th.birds;
  ctx.lineCap = 'round';
  for (const b of sc.birds) {
    let x = b.x + b.vx * t;
    x = ((x + 400) % 800 + 800) % 800 - 400;
    if (!proj(cam, x, b.y, b.z)) continue;
    const s = Math.max(2.5, S.k * 0.7);
    const fl = Math.sin(t * 9 + b.ph) * 0.6;
    ctx.lineWidth = Math.max(1, s * 0.18);
    ctx.beginPath();
    ctx.moveTo(S.x - s, S.y - s * fl * 0.6);
    ctx.quadraticCurveTo(S.x - s * 0.4, S.y - s * 0.35, S.x, S.y);
    ctx.quadraticCurveTo(S.x + s * 0.4, S.y - s * 0.35, S.x + s, S.y - s * fl * 0.6);
    ctx.stroke();
  }
}

// ---------- Boden ----------
function groundArr(th, d) {
  const base = mixc(th.ground.near, th.ground.far, clamp(d / 260, 0, 1));
  return mixc(base, th.haze, fogT(th, d));
}
function drawGroundFill(ctx, W, H, cam, th, horizonY) {
  if (horizonY >= H) return;
  const y0 = Math.max(horizonY, 0);
  const span = H - horizonY;
  const h = Math.max(0.3, cam.y);
  const g = ctx.createLinearGradient(0, horizonY, 0, H);
  g.addColorStop(0, css(groundArr(th, 4000)));
  for (const d of [1500, 700, 350, 180, 90, 45, 22, 11, 5]) {
    const t = (cam.f * h) / d / span;
    if (t > 0.002 && t < 0.998) g.addColorStop(t, css(groundArr(th, d)));
  }
  g.addColorStop(1, css(groundArr(th, (cam.f * h) / span)));
  ctx.fillStyle = g;
  ctx.fillRect(0, y0, W, H - y0);
}

const RANK = { stripe: 0, row: 1, sand: 2, water: 3, sea: 3, path: 4, line: 5 };
function drawGroundPolys(ctx, W, H, cam, sc, th, horizonY) {
  if (!sc._sorted) {
    sc.ground.sort((a, b) => (RANK[a.kind] - RANK[b.kind]) || (b.z0 - a.z0));
    sc._sorted = true;
  }
  for (const gp of sc.ground) {
    if (gp.z1 < cam.z - 5) continue;
    if (!polyPath(ctx, cam, gp.pts, 2, 0)) continue;
    const dMid = Math.max(1, (Math.max(gp.z0, cam.z) + Math.min(gp.z1, cam.z + 300)) / 2 - cam.z);
    if (gp.kind === 'sea' || gp.kind === 'water') {
      const zn = Math.max(gp.z0, cam.z + 1);
      const zf = gp.kind === 'sea' ? 5000 : gp.z1;
      const yn = proj(cam, gp.cx || 0, 0, zn) ? S.y : H;
      const yf = proj(cam, gp.cx || 0, 0, zf) ? S.y : horizonY;
      const g = ctx.createLinearGradient(0, yf, 0, Math.max(yn, yf + 1));
      g.addColorStop(0, css(mixc(gp.far, th.haze, gp.kind === 'sea' ? 0.25 : fogT(th, zf - cam.z) * 0.6)));
      g.addColorStop(1, css(mixc(gp.color, th.haze, fogT(th, zn - cam.z) * 0.5)));
      ctx.fillStyle = g;
    } else if (gp.kind === 'stripe') {
      ctx.fillStyle = css(gp.color, 0.55 * (1 - fogT(th, dMid)));
    } else if (gp.kind === 'row') {
      const base = mixc(gp.color, gp.far, clamp(dMid / 160, 0, 1));
      ctx.fillStyle = css(mixc(base, th.haze, fogT(th, dMid)));
    } else {
      ctx.fillStyle = css(mixc(gp.color, th.haze, fogT(th, dMid)));
    }
    ctx.fill();
  }
}

function drawShimmer(ctx, cam, sc, th, t) {
  if (!sc.shimmer.length) return;
  ctx.lineCap = 'round';
  for (const s of sc.shimmer) {
    if (!proj(cam, s.x, 0.02, s.z)) continue;
    const len = s.len * S.k;
    if (len < 0.8) continue;
    const fog = fogT(th, S.z);
    const a = (s.foam ? 0.75 : 0.25 + 0.45 * Math.max(0, Math.sin(t * 1.7 + s.ph))) * (1 - fog * 0.6);
    if (a < 0.03) continue;
    ctx.strokeStyle = `rgba(255,255,255,${a.toFixed(3)})`;
    ctx.lineWidth = Math.max(0.8, S.k * (s.foam ? 0.18 : 0.06));
    const dx = s.foam ? Math.sin(t * 0.8 + s.ph) * S.k * 0.4 : 0;
    ctx.beginPath();
    ctx.moveTo(S.x - len / 2 + dx, S.y);
    ctx.lineTo(S.x + len / 2 + dx, S.y);
    ctx.stroke();
  }
}

// ---------- Berge und Hügel ----------
function drawLayers(ctx, cam, sc, th) {
  for (const layer of sc.layers) {
    for (const poly of layer.polys) {
      if (!polyPath(ctx, cam, poly.pts, 3)) continue;
      if (poly.flat) {
        ctx.fillStyle = mix(poly.color, th.haze, layer.mist * 0.35);
      } else {
        const ax = Math.sin(cam.yaw) * layer.L, az = Math.cos(cam.yaw) * layer.L;
        toCam(cam, ax, layer.maxH, az);
        const yTop = cam.cy - (cam.f * C[1]) / Math.max(1, C[2]);
        toCam(cam, ax, 0, az);
        const yBase = cam.cy - (cam.f * C[1]) / Math.max(1, C[2]);
        const g = ctx.createLinearGradient(0, yTop, 0, Math.max(yBase, yTop + 1));
        g.addColorStop(0, poly.color);
        g.addColorStop(1, mix(poly.color, th.haze, layer.mist));
        ctx.fillStyle = g;
      }
      ctx.fill();
      if (poly.details) {
        ctx.save();
        ctx.clip();
        for (const d of poly.details) {
          if (!polyPath(ctx, cam, d.pts, 3)) continue;
          if (d.color === 'shadow') ctx.fillStyle = th.night ? 'rgba(5,10,30,0.3)' : 'rgba(30,35,80,0.2)';
          else if (d.color === 'light') ctx.fillStyle = `rgba(255,240,220,${d.alpha || 0.2})`;
          else ctx.fillStyle = d.alpha ? css(mixc(d.color, th.haze, layer.mist * 0.4), d.alpha) : mix(d.color, th.haze, layer.mist * 0.3);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }
}

// ---------- Objekte ----------
function tri(ctx, a, b, c, d, e, f) { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.lineTo(e, f); ctx.closePath(); }

function drawPine(ctx, sx, sy, k, o, th, fog, snowy) {
  const pal = th.pal.pine;
  const H = o.s * k;
  if (H < 1) return;
  const Wd = H * 0.42;
  const dark = mix(pal.dark, th.haze, fog), light = mix(pal.light, th.haze, fog);
  const sd = th.sunSide < 0 ? -1 : 1;
  if (H < 8) {
    ctx.fillStyle = dark;
    tri(ctx, sx - Wd * 0.5, sy, sx + Wd * 0.5, sy, sx, sy - H);
    ctx.fill();
    if (snowy) { ctx.fillStyle = mix(pal.snow, th.haze, fog); tri(ctx, sx - Wd * 0.18, sy - H * 0.62, sx + Wd * 0.18, sy - H * 0.62, sx, sy - H); ctx.fill(); }
    return;
  }
  ctx.fillStyle = mix(pal.trunk, th.haze, fog);
  ctx.fillRect(sx - H * 0.025, sy - H * 0.16, H * 0.05, H * 0.16);
  const snowC = snowy ? mix(pal.snow || '#ffffff', th.haze, fog * 0.7) : null;
  for (let i = 0; i < 3; i++) {
    const yb = sy - H * (0.1 + 0.24 * i);
    const yt = sy - H * (0.5 + 0.25 * i);
    const w = Wd * (0.5 - 0.11 * i) * (0.92 + o.r * 0.16);
    ctx.fillStyle = dark;
    tri(ctx, sx - w, yb, sx + w, yb, sx, yt);
    ctx.fill();
    ctx.fillStyle = light;
    tri(ctx, sx, yt, sx + sd * w, yb, sx, yb);
    ctx.fill();
    if (snowy) {
      const hh = yb - yt;
      const cy = yt + hh * 0.42;
      const cw = w * 0.42;
      ctx.fillStyle = snowC;
      ctx.beginPath();
      ctx.moveTo(sx, yt);
      ctx.lineTo(sx + cw, cy);
      ctx.lineTo(sx + cw * 0.45, cy - hh * 0.07);
      ctx.lineTo(sx + cw * 0.05, cy + hh * 0.06);
      ctx.lineTo(sx - cw * 0.5, cy - hh * 0.08);
      ctx.lineTo(sx - cw, cy);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(sx - w * 1.02, yb - hh * 0.06, w * 2.04, hh * 0.06);
    }
  }
}

function drawRound(ctx, sx, sy, k, o, th, fog, colors, trunkHex, blossom) {
  const H = o.s * k;
  if (H < 1) return;
  const base = colors[o.c % colors.length];
  const sd = th.sunSide < 0 ? -1 : 1;
  if (H < 7) {
    ctx.fillStyle = mix(base, th.haze, fog);
    ctx.beginPath(); circ(ctx, sx, sy - H * 0.6, H * 0.38); ctx.fill();
    return;
  }
  ctx.fillStyle = mix(trunkHex, th.haze, fog);
  ctx.beginPath();
  ctx.moveTo(sx - H * 0.04, sy);
  ctx.lineTo(sx + H * 0.04, sy);
  ctx.lineTo(sx + H * 0.025, sy - H * 0.55);
  ctx.lineTo(sx - H * 0.025, sy - H * 0.55);
  ctx.closePath();
  ctx.fill();
  const dark = css(mixc(shade(base, -0.3), th.haze, fog));
  const lit = mix(base, th.haze, fog);
  const flip = o.r < 0.5 ? 1 : -1;
  const blobs = [[0, -0.66, 0.3], [-0.2 * flip, -0.5, 0.21], [0.21 * flip, -0.53, 0.2], [0.06 * flip, -0.86, 0.18]];
  ctx.fillStyle = dark;
  ctx.beginPath();
  for (const b of blobs) circ(ctx, sx + b[0] * H, sy + b[1] * H, b[2] * H);
  ctx.fill();
  ctx.fillStyle = lit;
  ctx.beginPath();
  for (const b of blobs) circ(ctx, sx + (b[0] + sd * 0.05) * H, sy + (b[1] - 0.045) * H, b[2] * H * 0.8);
  ctx.fill();
  if (blossom && H > 26) {
    ctx.fillStyle = mix('#ffffff', th.haze, fog);
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + o.r * 6, rr = 0.25 * ((i * 37) % 10) / 10;
      circ(ctx, sx + Math.cos(a) * rr * H, sy - H * 0.65 + Math.sin(a) * rr * H * 0.8, H * 0.018);
    }
    ctx.fill();
  }
}

function drawCypress(ctx, sx, sy, k, o, th, fog) {
  const H = o.s * k;
  if (H < 1) return;
  const pal = th.pal.cypress;
  const w = H * 0.12;
  ctx.fillStyle = mix(pal.dark, th.haze, fog);
  ctx.beginPath();
  ctx.moveTo(sx, sy - H);
  ctx.bezierCurveTo(sx + w * 1.15, sy - H * 0.72, sx + w, sy - H * 0.12, sx, sy - H * 0.02);
  ctx.bezierCurveTo(sx - w, sy - H * 0.12, sx - w * 1.15, sy - H * 0.72, sx, sy - H);
  ctx.fill();
  if (H > 6) {
    ctx.fillStyle = mix(pal.light, th.haze, fog);
    ctx.beginPath();
    ctx.moveTo(sx, sy - H);
    ctx.bezierCurveTo(sx - w * 1.15, sy - H * 0.72, sx - w, sy - H * 0.12, sx, sy - H * 0.02);
    ctx.lineTo(sx - w * 0.1, sy - H * 0.5);
    ctx.closePath();
    ctx.fill();
  }
}

function drawBush(ctx, sx, sy, k, o, th, fog, col) {
  const r = o.s * k * 0.5;
  if (r < 0.6) return;
  const c = col || th.pal.bush || '#4a8a3a';
  ctx.fillStyle = css(mixc(shade(c, -0.25), th.haze, fog));
  ctx.beginPath();
  circ(ctx, sx - r * 0.6, sy - r * 0.55, r * 0.6);
  circ(ctx, sx + r * 0.55, sy - r * 0.5, r * 0.55);
  circ(ctx, sx, sy - r * 0.85, r * 0.7);
  ctx.fill();
  if (r > 3) {
    ctx.fillStyle = mix(c, th.haze, fog);
    ctx.beginPath();
    const sd = th.sunSide < 0 ? -1 : 1;
    circ(ctx, sx + sd * r * 0.15, sy - r * 0.95, r * 0.5);
    circ(ctx, sx + sd * r * 0.55, sy - r * 0.6, r * 0.35);
    ctx.fill();
  }
}

function drawRock(ctx, sx, sy, k, o, th, fog) {
  const s = o.s * k;
  if (s < 0.8) return;
  const pal = th.pal.rock;
  const sh = o.shape;
  ctx.fillStyle = mix(pal.base, th.haze, fog);
  ctx.beginPath();
  ctx.moveTo(sx + sh[0] * s, sy);
  for (let i = 0; i < sh.length; i += 2) ctx.lineTo(sx + sh[i] * s, sy + sh[i + 1] * s);
  ctx.closePath();
  ctx.fill();
  if (s > 3) {
    const sd = th.sunSide < 0 ? -1 : 1;
    ctx.fillStyle = mix(o.snowy ? pal.light : pal.light, th.haze, fog);
    ctx.beginPath();
    const n = sh.length / 2;
    const mid = Math.floor(n / 2);
    ctx.moveTo(sx, sy - s * 0.1);
    for (let i = sd < 0 ? 0 : mid; i <= (sd < 0 ? mid : n - 1); i++) ctx.lineTo(sx + sh[i * 2] * s * 0.98, sy + sh[i * 2 + 1] * s * 0.98);
    ctx.closePath();
    ctx.globalAlpha = o.snowy ? 0.95 : 0.55;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawGrass(ctx, sx, sy, k, o, th, fog, t, wind, col, blades = 3) {
  const h = o.s * k;
  if (h < 2.5) return;
  ctx.strokeStyle = mix(col, th.haze, fog);
  ctx.lineWidth = Math.max(0.8, k * 0.02);
  ctx.lineCap = 'round';
  const sway = (Math.sin(t * 2 + o.r * 9) * 0.15 + wind * 0.04) * h;
  ctx.beginPath();
  for (let i = 0; i < blades; i++) {
    const off = (i - (blades - 1) / 2) * k * 0.035;
    const lean = off * 1.6 + sway * (0.6 + 0.2 * i);
    ctx.moveTo(sx + off, sy);
    ctx.quadraticCurveTo(sx + off + lean * 0.3, sy - h * 0.6, sx + off + lean, sy - h * (0.8 + 0.2 * ((i + o.c) % 3) / 2));
  }
  ctx.stroke();
}

function drawFlower(ctx, sx, sy, k, o, th, fog, t, wind) {
  const h = o.s * k;
  if (h < 2.5) return;
  const col = th.pal.flowers[o.c % th.pal.flowers.length];
  const sway = (Math.sin(t * 2 + o.r * 9) * 0.1 + wind * 0.03) * h;
  ctx.strokeStyle = mix(th.pal.grass || '#4f8a3a', th.haze, fog);
  ctx.lineWidth = Math.max(0.7, k * 0.012);
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(sx, sy - h * 0.5, sx + sway, sy - h);
  ctx.stroke();
  ctx.fillStyle = mix(col, th.haze, fog);
  ctx.beginPath();
  circ(ctx, sx + sway, sy - h, Math.max(1, k * 0.045));
  ctx.fill();
}

function drawLeaves(ctx, sx, sy, k, o, th, fog) {
  const r = o.s * k;
  if (r < 2) return;
  const cols = th.pal.leaves;
  ctx.fillStyle = mix(cols[o.c % cols.length], th.haze, fog);
  ctx.beginPath();
  ctx.ellipse(sx, sy, r, r * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  if (r > 6) {
    ctx.fillStyle = mix(cols[(o.c + 1) % cols.length], th.haze, fog);
    ctx.beginPath();
    ctx.ellipse(sx + r * 0.3, sy - r * 0.02, r * 0.45, r * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHay(ctx, sx, sy, k, o, th, fog) {
  const r = o.s * k;
  if (r < 1) return;
  const c = th.pal.hay;
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.beginPath(); ctx.ellipse(sx + r * 0.3, sy, r * 1.3, r * 0.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = css(mixc(shade(c, -0.2), th.haze, fog));
  ctx.beginPath(); circ(ctx, sx, sy - r, r); ctx.fill();
  ctx.fillStyle = mix(c, th.haze, fog);
  ctx.beginPath(); circ(ctx, sx - r * 0.06, sy - r * 1.04, r * 0.9); ctx.fill();
  if (r > 5) {
    ctx.strokeStyle = css(mixc(shade(c, -0.3), th.haze, fog));
    ctx.lineWidth = Math.max(0.8, r * 0.05);
    ctx.beginPath();
    for (let i = 1; i <= 3; i++) { ctx.moveTo(sx - r * 0.06 + r * 0.25 * i, sy - r * 1.04); ctx.arc(sx - r * 0.06, sy - r * 1.04, r * 0.25 * i, 0, Math.PI * 1.6); }
    ctx.stroke();
  }
}

function drawCactus(ctx, sx, sy, k, o, th, fog) {
  const H = o.s * k;
  if (H < 1.5) return;
  const pal = th.pal.cactus;
  const w = Math.max(1, H * 0.15);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx, sy - H);
    if (H > 6) {
      const a = o.r < 0.5 ? 1 : -1;
      ctx.moveTo(sx, sy - H * 0.45);
      ctx.lineTo(sx - a * H * 0.28, sy - H * 0.45);
      ctx.lineTo(sx - a * H * 0.28, sy - H * 0.75);
      if (o.c % 2) {
        ctx.moveTo(sx, sy - H * 0.6);
        ctx.lineTo(sx + a * H * 0.24, sy - H * 0.6);
        ctx.lineTo(sx + a * H * 0.24, sy - H * 0.85);
      }
    }
  };
  ctx.strokeStyle = mix(pal.dark, th.haze, fog);
  ctx.lineWidth = w;
  path();
  ctx.stroke();
  if (H > 10) {
    ctx.strokeStyle = mix(pal.light, th.haze, fog);
    ctx.lineWidth = w * 0.4;
    ctx.save();
    ctx.translate((th.sunSide < 0 ? -1 : 1) * w * 0.22, 0);
    path();
    ctx.stroke();
    ctx.restore();
  }
}

function drawHoodoo(ctx, sx, sy, k, o, th, fog) {
  const H = o.s * k;
  if (H < 2) return;
  const pal = th.pal.hoodoo;
  const w = H * (0.16 + o.r * 0.08);
  ctx.fillStyle = mix(pal.base, th.haze, fog);
  ctx.beginPath();
  ctx.moveTo(sx - w * 1.2, sy);
  ctx.lineTo(sx - w * 0.75, sy - H * 0.35);
  ctx.lineTo(sx - w * 0.5, sy - H * 0.72);
  ctx.lineTo(sx - w * 0.85, sy - H * 0.8);
  ctx.lineTo(sx - w * 0.7, sy - H);
  ctx.lineTo(sx + w * 0.75, sy - H);
  ctx.lineTo(sx + w * 0.9, sy - H * 0.82);
  ctx.lineTo(sx + w * 0.55, sy - H * 0.72);
  ctx.lineTo(sx + w * 0.8, sy - H * 0.35);
  ctx.lineTo(sx + w * 1.25, sy);
  ctx.closePath();
  ctx.fill();
  if (H > 12) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = mix(pal.band, th.haze, fog);
    for (const f of [0.2, 0.46, 0.62]) ctx.fillRect(sx - w * 2, sy - H * f, w * 4, H * 0.05);
    ctx.fillStyle = 'rgba(40,20,30,0.18)';
    const sd = th.sunSide < 0 ? 1 : -1;
    ctx.fillRect(sd > 0 ? sx + w * 0.2 : sx - w * 2, sy - H * 1.1, w * 1.8, H * 1.2);
    ctx.restore();
  }
}

function drawHouse(ctx, sx, sy, k, o, th, fog) {
  const s = k;
  const w = 9 * s, h = 4.5 * s, rh = 3.2 * s, d = 5 * s;
  if (w < 2) return;
  const pal = th.pal.house;
  const sd = th.sunSide < 0 ? 1 : -1;
  // Seitenwand
  ctx.fillStyle = mix(pal.shade, th.haze, fog);
  ctx.fillRect(sd > 0 ? sx + w / 2 : sx - w / 2 - d * 0.5, sy - h, d * 0.5, h);
  ctx.fillStyle = mix(pal.wall, th.haze, fog);
  ctx.fillRect(sx - w / 2, sy - h, w, h);
  ctx.fillStyle = mix(pal.roof, th.haze, fog);
  ctx.beginPath();
  ctx.moveTo(sx - w / 2 - s * 0.4, sy - h);
  ctx.lineTo(sx + w / 2 + s * 0.4 + (sd > 0 ? d * 0.5 : 0), sy - h);
  ctx.lineTo(sx + w / 2 - w * 0.15 + (sd > 0 ? d * 0.5 : 0), sy - h - rh);
  ctx.lineTo(sx - w / 2 + w * 0.15 - (sd < 0 ? d * 0.5 : 0), sy - h - rh);
  ctx.closePath();
  ctx.fill();
  if (w > 14) {
    ctx.fillStyle = mix('#5b4a42', th.haze, fog);
    for (const fx of [-0.3, 0.05, 0.3]) ctx.fillRect(sx + fx * w - s * 0.5, sy - h * 0.7, s, s * 1.1);
  }
}

function drawCabin(ctx, sx, sy, k, o, th, fog, t) {
  const s = k;
  const w = 6 * s, h = 3.2 * s, rh = 2.4 * s;
  if (w < 2) return;
  const pal = th.pal.cabin;
  ctx.fillStyle = mix(pal.wall, th.haze, fog);
  ctx.fillRect(sx - w / 2, sy - h, w, h);
  ctx.fillStyle = mix(pal.roof, th.haze, fog * 0.5);
  ctx.beginPath();
  ctx.moveTo(sx - w / 2 - s * 0.6, sy - h + s * 0.2);
  ctx.lineTo(sx, sy - h - rh);
  ctx.lineTo(sx + w / 2 + s * 0.6, sy - h + s * 0.2);
  ctx.closePath();
  ctx.fill();
  const wx = sx - w * 0.22, wy = sy - h * 0.65;
  const flick = 0.85 + 0.15 * Math.sin(t * 7) * Math.sin(t * 3.3);
  const g = ctx.createRadialGradient(wx, wy, 0, wx, wy, s * 5);
  g.addColorStop(0, css(pal.window, 0.45 * flick));
  g.addColorStop(1, css(pal.window, 0));
  ctx.fillStyle = g;
  ctx.fillRect(wx - s * 5, wy - s * 5, s * 10, s * 10);
  ctx.fillStyle = pal.window;
  ctx.fillRect(wx - s * 0.6, wy - s * 0.5, s * 1.2, s);
}

function drawLantern(ctx, sx, sy, k, o, th, fog, t) {
  const h = 2.2 * k;
  if (h < 2) return;
  ctx.strokeStyle = mix('#2b2a30', th.haze, fog);
  ctx.lineWidth = Math.max(1, k * 0.07);
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - h); ctx.stroke();
  const flick = 0.85 + 0.15 * Math.sin(t * 9 + o.r * 5) * Math.sin(t * 4.1);
  const ly = sy - h - k * 0.18;
  const g = ctx.createRadialGradient(sx, ly, 0, sx, ly, k * 4);
  g.addColorStop(0, css(th.pal.lantern, 0.55 * flick));
  g.addColorStop(1, css(th.pal.lantern, 0));
  ctx.fillStyle = g;
  ctx.fillRect(sx - k * 4, ly - k * 4, k * 8, k * 8);
  ctx.fillStyle = '#fff3cf';
  ctx.fillRect(sx - k * 0.12, ly - k * 0.18, k * 0.24, k * 0.36);
}

function drawLighthouse(ctx, sx, sy, k, o, th, fog, t) {
  const s = k;
  if (s < 0.05) return;
  const pal = th.pal.lighthouse;
  // Felsinsel
  ctx.fillStyle = mix('#7d858c', th.haze, fog);
  ctx.beginPath();
  ctx.ellipse(sx, sy, 22 * s, 6 * s, 0, Math.PI, 0);
  ctx.fill();
  const by = sy - 4 * s;
  const H = 28 * s;
  ctx.fillStyle = mix(pal.wall, th.haze, fog);
  ctx.beginPath();
  ctx.moveTo(sx - 3.2 * s, by);
  ctx.lineTo(sx + 3.2 * s, by);
  ctx.lineTo(sx + 2.1 * s, by - H);
  ctx.lineTo(sx - 2.1 * s, by - H);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = mix(pal.band, th.haze, fog);
  ctx.fillRect(sx - 4 * s, by - H * 0.35, 8 * s, H * 0.14);
  ctx.fillRect(sx - 4 * s, by - H * 0.72, 8 * s, H * 0.14);
  ctx.restore();
  ctx.fillStyle = mix('#2c3640', th.haze, fog);
  ctx.fillRect(sx - 2.8 * s, by - H - 0.8 * s, 5.6 * s, 0.8 * s);
  ctx.fillStyle = mix('#fff6c8', th.haze, fog * 0.5);
  ctx.fillRect(sx - 1.6 * s, by - H - 3.6 * s, 3.2 * s, 2.8 * s);
  ctx.fillStyle = mix(pal.band, th.haze, fog);
  tri(ctx, sx - 2.2 * s, by - H - 3.6 * s, sx + 2.2 * s, by - H - 3.6 * s, sx, by - H - 5.6 * s);
  ctx.fill();
}

function drawBoat(ctx, sx, sy, k, o, th, fog, t) {
  const s = k;
  if (s < 0.08) return;
  const bob = Math.sin(t * 1.3 + o.r * 6) * s * 0.15;
  const y = sy + bob;
  ctx.fillStyle = mix('#2f3e4e', th.haze, fog);
  ctx.beginPath();
  ctx.moveTo(sx - 3.2 * s, y - 1 * s);
  ctx.lineTo(sx + 3.4 * s, y - 1 * s);
  ctx.lineTo(sx + 2.4 * s, y);
  ctx.lineTo(sx - 2.4 * s, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = mix('#ffffff', th.haze, fog);
  tri(ctx, sx - 0.2 * s, y - 1.2 * s, sx - 0.2 * s, y - 8 * s, sx + 3 * s, y - 1.4 * s);
  ctx.fill();
  ctx.fillStyle = mix('#ffe2c4', th.haze, fog);
  tri(ctx, sx - 0.5 * s, y - 1.3 * s, sx - 0.5 * s, y - 6.8 * s, sx - 2.6 * s, y - 1.5 * s);
  ctx.fill();
}

function drawUmbrella(ctx, sx, sy, k, o, th, fog) {
  const s = k;
  if (s < 1) return;
  const cols = th.pal.umbrella;
  ctx.strokeStyle = mix('#ffffff', th.haze, fog);
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + s * 0.15, sy - s * 2.3); ctx.stroke();
  const cx = sx + s * 0.15, cy = sy - s * 2.2;
  ctx.fillStyle = mix(cols[o.c % cols.length], th.haze, fog);
  ctx.beginPath();
  ctx.ellipse(cx, cy, s * 1.2, s * 0.55, -0.12, Math.PI, 0);
  ctx.fill();
  if (s > 6) {
    ctx.fillStyle = mix('#ffffff', th.haze, fog);
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * 0.55);
    ctx.lineTo(cx - s * 0.45, cy);
    ctx.lineTo(cx - s * 0.12, cy);
    ctx.closePath();
    ctx.moveTo(cx, cy - s * 0.55);
    ctx.lineTo(cx + s * 0.55, cy - s * 0.1);
    ctx.lineTo(cx + s * 0.85, cy - s * 0.15);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  ctx.beginPath(); ctx.ellipse(sx + s * 0.4, sy, s * 1.1, s * 0.18, 0, 0, Math.PI * 2); ctx.fill();
}

function drawLavBush(ctx, sx, sy, k, o, th, fog) {
  const r = o.s * k;
  if (r < 1) return;
  const c = th.pal.lav;
  ctx.fillStyle = css(mixc(shade(c, -0.2), th.haze, fog));
  ctx.beginPath(); ctx.ellipse(sx, sy - r * 0.35, r * 0.95, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
  if (r > 4) {
    ctx.fillStyle = mix('#a989e0', th.haze, fog);
    ctx.beginPath();
    for (let i = 0; i < 5; i++) circ(ctx, sx + (i - 2) * r * 0.32, sy - r * (0.62 + 0.08 * ((i + o.c) % 2)), r * 0.16);
    ctx.fill();
  }
}

function drawFlag(ctx, cam, o, sx, sy, k, th, fog, t, wind) {
  if (!proj(cam, o.x, 4.2, o.z)) return;
  const tx = S.x, ty = S.y;
  ctx.strokeStyle = mix('#eeeeee', th.haze, fog);
  ctx.lineWidth = Math.max(1, k * 0.06);
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke();
  const str = clamp(Math.abs(wind) / 5, 0, 1);
  const dir = wind >= 0 ? 1 : -1;
  const len = (0.55 + 0.95 * str) * k;
  const fh = 0.7 * k;
  const droop = (1 - str) * 0.9 * k;
  const N = 7;
  const top = [], bot = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const wave = Math.sin(t * (5 + 6 * str) - u * 5 + o.r * 6) * k * 0.09 * u * (0.4 + str);
    const x = tx + dir * len * u * (1 - (1 - str) * 0.5 * u);
    const y = ty + droop * u * u + wave;
    top.push(x, y);
    bot.push(x, y + fh * (1 - 0.2 * u) + droop * u * 0.3);
  }
  ctx.fillStyle = mix('#ff5a36', th.haze, fog);
  ctx.beginPath();
  ctx.moveTo(top[0], top[1]);
  for (let i = 2; i < top.length; i += 2) ctx.lineTo(top[i], top[i + 1]);
  for (let i = bot.length - 2; i >= 0; i -= 2) ctx.lineTo(bot[i], bot[i + 1]);
  ctx.closePath();
  ctx.fill();
}

function drawObject(ctx, cam, o, th, t, world, W, H) {
  if (!proj(cam, o.x, 0, o.z)) return;
  const sx = S.x, sy = S.y, k = S.k;
  const big = o.type === 'house' || o.type === 'cabin' || o.type === 'lighthouse' || o.type === 'boat' ? 12 : o.type === 'flag' ? 4 : o.s;
  const ext = big * k * 1.4 + 4;
  if (sx + ext < 0 || sx - ext > W || sy - ext * 2.6 > H || sy + ext < 0) return;
  const fog = fogT(th, S.z);
  const wind = world.wind || 0;
  switch (o.type) {
    case 'pine': return drawPine(ctx, sx, sy, k, o, th, fog, false);
    case 'snowpine': return drawPine(ctx, sx, sy, k, o, th, fog, true);
    case 'tree': return drawRound(ctx, sx, sy, k, o, th, fog, th.pal.tree, th.pal.trunk || '#5b3b28', false);
    case 'blossom': return drawRound(ctx, sx, sy, k, o, th, fog, th.pal.blossom, th.pal.trunk, true);
    case 'cypress': return drawCypress(ctx, sx, sy, k, o, th, fog);
    case 'bush': return drawBush(ctx, sx, sy, k, o, th, fog);
    case 'rock': return drawRock(ctx, sx, sy, k, o, th, fog);
    case 'grass': return drawGrass(ctx, sx, sy, k, o, th, fog, t, wind, th.pal.grass, 3);
    case 'dunegrass': return drawGrass(ctx, sx, sy, k, o, th, fog, t, wind, th.pal.grass, 5);
    case 'flower': return drawFlower(ctx, sx, sy, k, o, th, fog, t, wind);
    case 'leaves': return drawLeaves(ctx, sx, sy, k, o, th, fog);
    case 'haybale': return drawHay(ctx, sx, sy, k, o, th, fog);
    case 'cactus': return drawCactus(ctx, sx, sy, k, o, th, fog);
    case 'hoodoo': return drawHoodoo(ctx, sx, sy, k, o, th, fog);
    case 'house': return drawHouse(ctx, sx, sy, k, o, th, fog);
    case 'cabin': return drawCabin(ctx, sx, sy, k, o, th, fog, t);
    case 'lantern': return drawLantern(ctx, sx, sy, k, o, th, fog, t);
    case 'lighthouse': return drawLighthouse(ctx, sx, sy, k, o, th, fog, t);
    case 'boat': return drawBoat(ctx, sx, sy, k, o, th, fog, t);
    case 'umbrella': return drawUmbrella(ctx, sx, sy, k, o, th, fog);
    case 'lavbush': return drawLavBush(ctx, sx, sy, k, o, th, fog);
    case 'flag': return drawFlag(ctx, cam, o, sx, sy, k, th, fog, t, wind);
  }
}

// ---------- Pfeil ----------
export function drawArrow3D(ctx, cam, hx, hy, hz, dx, dy, dz, th, opt = {}) {
  const len = 0.74;
  const tx = hx - dx * len, ty = hy - dy * len, tz = hz - dz * len;
  if (!line3(cam, tx, ty, tz, hx, hy, hz)) return;
  const fog = th ? fogT(th, (L2.z0 + L2.z1) / 2) * 0.8 : 0;
  const zm = (L2.z0 + L2.z1) / 2;
  const w = Math.max(1.1, (cam.f * 0.008) / zm);
  ctx.lineCap = 'round';
  ctx.strokeStyle = th ? mix('#2a2530', th.haze, fog) : '#2a2530';
  ctx.lineWidth = w;
  ctx.beginPath(); ctx.moveTo(L2.x0, L2.y0); ctx.lineTo(L2.x1, L2.y1); ctx.stroke();
  if (w > 2.2) {
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = w * 0.3;
    ctx.beginPath(); ctx.moveTo(L2.x0, L2.y0 - w * 0.2); ctx.lineTo(L2.x1, L2.y1 - w * 0.2); ctx.stroke();
  }
  // Federn
  const f0x = tx + dx * 0.02, f0y = ty + dy * 0.02, f0z = tz + dz * 0.02;
  const f1x = tx + dx * 0.17, f1y = ty + dy * 0.17, f1z = tz + dz * 0.17;
  if (line3(cam, f0x, f0y, f0z, f1x, f1y, f1z)) {
    const ax = L2.x0, ay = L2.y0, bx = L2.x1, by = L2.y1;
    let vx = bx - ax, vy = by - ay;
    const vl = Math.hypot(vx, vy) || 1;
    vx /= vl; vy /= vl;
    const vw = Math.max(1.6, (cam.f * 0.02) / L2.z0);
    const px = -vy * vw, py = vx * vw;
    const c1 = opt.vane || '#ff6a3d', c2 = opt.vane2 || '#ffd23f';
    ctx.fillStyle = th ? mix(c1, th.haze, fog) : c1;
    ctx.beginPath();
    ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(bx + px * 0.35, by + py * 0.35); ctx.lineTo(ax + px, ay + py);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = th ? mix(c2, th.haze, fog) : c2;
    ctx.beginPath();
    ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(bx - px * 0.35, by - py * 0.35); ctx.lineTo(ax - px, ay - py);
    ctx.closePath(); ctx.fill();
  }
  if (opt.tip && line3(cam, hx - dx * 0.05, hy - dy * 0.05, hz - dz * 0.05, hx, hy, hz)) {
    ctx.strokeStyle = '#c9ced6';
    ctx.lineWidth = w * 1.5;
    ctx.beginPath(); ctx.moveTo(L2.x0, L2.y0); ctx.lineTo(L2.x1, L2.y1); ctx.stroke();
  }
}

// ---------- Zielscheibe ----------
const RING = ['#f4f1e8', '#f4f1e8', '#1f1f22', '#1f1f22', '#2f9fe0', '#2f9fe0', '#e5383b', '#e5383b', '#f7cf3a', '#f7cf3a'];
export function drawTarget(ctx, cam, tg, th, t) {
  const fog = proj(cam, tg.x, 1.3, tg.z) ? fogT(th, S.z) * 0.85 : 0;
  const wood = mix('#6b4a33', th.haze, fog);
  const legW = (z) => Math.max(1, (cam.f * 0.07) / z);
  // hinteres Bein
  if (line3(cam, tg.x, 1.9, tg.z + 0.2, tg.x, 0, tg.z + 1.1)) {
    ctx.strokeStyle = css(mixc(shade('#6b4a33', -0.3), th.haze, fog));
    ctx.lineWidth = legW(L2.z0);
    ctx.beginPath(); ctx.moveTo(L2.x0, L2.y0); ctx.lineTo(L2.x1, L2.y1); ctx.stroke();
  }
  // Strohballen (Seitenfläche + Front)
  const bw = 0.72, yb = 0.58, yt = 2.0, dep = 0.35;
  const side = cam.x > tg.x ? 1 : -1;
  const sidePts = Float64Array.from([tg.x + side * bw, yb, tg.z, tg.x + side * bw, yb, tg.z + dep, tg.x + side * bw, yt, tg.z + dep, tg.x + side * bw, yt, tg.z]);
  if (polyPath(ctx, cam, sidePts, 3)) { ctx.fillStyle = mix('#b8914a', th.haze, fog); ctx.fill(); }
  const topPts = Float64Array.from([tg.x - bw, yt, tg.z, tg.x + bw, yt, tg.z, tg.x + bw, yt, tg.z + dep, tg.x - bw, yt, tg.z + dep]);
  if (cam.y > yt && polyPath(ctx, cam, topPts, 3)) { ctx.fillStyle = mix('#e7c77e', th.haze, fog); ctx.fill(); }
  const front = Float64Array.from([tg.x - bw, yb, tg.z, tg.x + bw, yb, tg.z, tg.x + bw, yt, tg.z, tg.x - bw, yt, tg.z]);
  if (polyPath(ctx, cam, front, 3)) {
    ctx.fillStyle = mix('#d8b263', th.haze, fog);
    ctx.fill();
    if (proj(cam, tg.x, 1.3, tg.z) && S.k > 30) {
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(120,85,30,0.35)';
      ctx.lineWidth = Math.max(1, S.k * 0.012);
      ctx.beginPath();
      for (let i = 0; i < 14; i++) {
        const y = yb + ((yt - yb) * (i + 0.5)) / 14;
        if (line3(cam, tg.x - bw, y, tg.z - 0.001, tg.x + bw, y + 0.02 * Math.sin(i * 3), tg.z - 0.001)) {
          ctx.moveTo(L2.x0, L2.y0); ctx.lineTo(L2.x1, L2.y1);
        }
      }
      ctx.stroke();
      ctx.restore();
    }
  }
  // vordere Beine
  ctx.strokeStyle = wood;
  for (const sx of [-1, 1]) {
    if (line3(cam, tg.x + sx * 0.5, 0.7, tg.z - 0.02, tg.x + sx * 0.78, 0, tg.z - 0.3)) {
      ctx.lineWidth = legW(L2.z0);
      ctx.beginPath(); ctx.moveTo(L2.x0, L2.y0); ctx.lineTo(L2.x1, L2.y1); ctx.stroke();
    }
  }
  // Auflage
  if (!proj(cam, tg.x, 1.3, tg.z - 0.02)) return;
  const cx = S.x, cy = S.y, k = S.k;
  const R = tg.R * k;
  if (R < 0.8) return;
  for (let i = 0; i < 10; i++) {
    const r = (R * (10 - i)) / 10;
    ctx.fillStyle = fog > 0.02 ? mix(RING[i], th.haze, fog) : RING[i];
    ctx.beginPath(); circ(ctx, cx, cy, r); ctx.fill();
  }
  if (R > 14) {
    ctx.lineWidth = Math.max(0.6, R * 0.006);
    for (let i = 0; i < 10; i++) {
      const r = (R * (10 - i)) / 10;
      ctx.strokeStyle = i === 2 || i === 3 ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.35)';
      ctx.beginPath(); circ(ctx, cx, cy, r); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); circ(ctx, cx, cy, R * 0.05); ctx.stroke();
    if (R > 60) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.font = `600 ${Math.round(R * 0.045)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const labels = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
      for (let i = 0; i < 10; i++) {
        const r = (R * (10 - i - 0.5)) / 10;
        ctx.fillStyle = i === 2 || i === 3 ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.45)';
        if (i < 9) ctx.fillText(labels[i], cx + r, cy);
      }
    }
  }
  // Pfeile in der Scheibe
  for (const a of tg.arrows) {
    drawArrow3D(ctx, cam, tg.x + a.lx, 1.3 + a.ly, tg.z - 0.02 + 0.06, a.dx, a.dy, a.dz, th, a.style || {});
  }
}

// ---------- Partikel ----------
export function drawParticles(ctx, cam, parts, th) {
  if (!parts || !parts.length) return;
  for (const p of parts) {
    if (!proj(cam, p.x, p.y, p.z)) continue;
    const s = p.s * S.k;
    if (s < 0.35) continue;
    const fog = fogT(th, S.z) * 0.6;
    switch (p.type) {
      case 'snow':
        ctx.fillStyle = `rgba(255,255,255,${(0.85 * (1 - fog)).toFixed(3)})`;
        ctx.beginPath(); circ(ctx, S.x, S.y, Math.max(0.7, s)); ctx.fill();
        break;
      case 'pollen': {
        const a = 0.35 + 0.35 * Math.sin(p.ph);
        ctx.fillStyle = css(p.c || '#fff6c4', a * (1 - fog));
        ctx.beginPath(); circ(ctx, S.x, S.y, Math.max(0.7, s)); ctx.fill();
        break;
      }
      case 'dust':
        ctx.fillStyle = css(p.c || '#f3d2a5', 0.25 * (1 - fog));
        ctx.beginPath(); circ(ctx, S.x, S.y, Math.max(0.7, s * 2)); ctx.fill();
        break;
      default: {
        // Blatt / Blütenblatt
        ctx.fillStyle = mix(p.c, th.haze, fog);
        ctx.save();
        ctx.translate(S.x, S.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, Math.max(0.8, s), Math.max(0.5, s * (0.35 + 0.3 * Math.abs(Math.sin(p.rot * 2)))), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }
}

// ---------- Gesamte Welt ----------
// world = { scene, time, wind, dyn: [{z, draw(ctx, cam)}] (absteigend nach z), particles, flying }
export function renderWorld(ctx, W, H, cam, world) {
  cam.setup();
  const sc = world.scene;
  const th = sc.theme;
  const t = world.time;
  const horizonY = cam.cy + cam.f * Math.tan(cam.pitch);

  drawSky(ctx, W, H, cam, th, horizonY);
  if (th.stars) drawStars(ctx, cam, sc, t, horizonY);
  if (th.aurora) drawAurora(ctx, cam, th, t);
  drawSun(ctx, W, H, cam, th);
  drawClouds(ctx, W, cam, sc, th, t, world.wind || 0);
  drawGroundFill(ctx, W, H, cam, th, horizonY);
  drawGroundPolys(ctx, W, H, cam, sc, th, horizonY);
  drawShimmer(ctx, cam, sc, th, t);
  drawLayers(ctx, cam, sc, th);
  drawBirds(ctx, cam, sc, th, t);

  const dyn = world.dyn || [];
  let di = 0;
  for (const o of sc.objects) {
    while (di < dyn.length && dyn[di].z >= o.z) { dyn[di].draw(ctx, cam); di++; }
    drawObject(ctx, cam, o, th, t, world, W, H);
  }
  while (di < dyn.length) { dyn[di].draw(ctx, cam); di++; }
  drawParticles(ctx, cam, world.particles, th);
}

// ---------- Bogen in der Ich-Perspektive ----------
function limbPoly(ctx, pts, w0, w1, S) {
  // pts: [x,y,...] in Pixeln; Breite von w0 (Griff) zu w1 (Spitze)
  const n = pts.length / 2;
  const left = [], right = [];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    let tx = pts[b * 2] - pts[a * 2], ty = pts[b * 2 + 1] - pts[a * 2 + 1];
    const l = Math.hypot(tx, ty) || 1;
    tx /= l; ty /= l;
    const w = lerp(w0, w1, i / (n - 1)) / 2;
    left.push(pts[i * 2] - ty * w, pts[i * 2 + 1] + tx * w);
    right.push(pts[i * 2] + ty * w, pts[i * 2 + 1] - tx * w);
  }
  ctx.beginPath();
  ctx.moveTo(left[0], left[1]);
  for (let i = 2; i < left.length; i += 2) ctx.lineTo(left[i], left[i + 1]);
  for (let i = right.length - 2; i >= 0; i -= 2) ctx.lineTo(right[i], right[i + 1]);
  ctx.closePath();
}

function bez(p0, p1, p2, p3, n) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push(
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]
    );
  }
  return out;
}

// pose: { raise 0..1, draw 0..1, vib, kick, arrow(bool), t }
export function drawBow(ctx, W, H, pose) {
  const Sz = Math.min(W * 1.1, H);
  const cx = W / 2, cy = H / 2;
  const e = easeInOut(clamp(pose.raise, 0, 1));
  const ox = lerp(cx - 0.34 * Sz, cx - 0.19 * Sz, e);
  const oy = lerp(cy + 0.62 * Sz, cy + 0.12 * Sz, e) + pose.kick * 0.05 * Sz;
  const rot = lerp(-0.6, -0.07, e);
  const cr = Math.cos(rot), sr = Math.sin(rot);
  const T = (lx, ly) => [ox + (lx * cr - ly * sr) * Sz, oy + (lx * sr + ly * cr) * Sz];

  // Wurfarme (Recurve)
  const flex = pose.draw * 0.03;
  const up = bez(T(0, -0.17), T(-0.1 - flex, -0.42), T(-0.03 - flex, -0.7), T(0.055, -0.8), 18);
  const lo = bez(T(0, 0.17), T(-0.1 - flex, 0.42), T(-0.03 - flex, 0.7), T(0.055, 0.8), 18);
  const wood = ctx.createLinearGradient(ox - 0.1 * Sz, 0, ox + 0.05 * Sz, 0);
  wood.addColorStop(0, '#2c1d16');
  wood.addColorStop(0.5, '#5a3a26');
  wood.addColorStop(1, '#3a261b');
  for (const limb of [up, lo]) {
    ctx.fillStyle = wood;
    limbPoly(ctx, limb, 0.036 * Sz, 0.012 * Sz);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,170,0.35)';
    ctx.lineWidth = Math.max(1, 0.004 * Sz);
    ctx.beginPath();
    for (let i = 0; i < limb.length; i += 2) (i ? ctx.lineTo(limb[i] - 0.006 * Sz, limb[i + 1]) : ctx.moveTo(limb[i] - 0.006 * Sz, limb[i + 1]));
    ctx.stroke();
  }
  // Mittelstück mit Griff
  const r0 = T(-0.03, -0.22), r1 = T(0.026, -0.22), r2 = T(0.03, 0.22), r3 = T(-0.026, 0.22);
  ctx.fillStyle = '#1f2328';
  ctx.beginPath();
  ctx.moveTo(r0[0], r0[1]); ctx.lineTo(r1[0], r1[1]); ctx.lineTo(r2[0], r2[1]); ctx.lineTo(r3[0], r3[1]);
  ctx.closePath(); ctx.fill();
  const g0 = T(-0.034, -0.03), g1 = T(0.03, -0.03), g2 = T(0.034, 0.1), g3 = T(-0.03, 0.1);
  ctx.fillStyle = '#8a4a2b';
  ctx.beginPath();
  ctx.moveTo(g0[0], g0[1]); ctx.lineTo(g1[0], g1[1]); ctx.lineTo(g2[0], g2[1]); ctx.lineTo(g3[0], g3[1]);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,180,0.35)';
  ctx.lineWidth = Math.max(1, 0.003 * Sz);
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = T(-0.032, -0.02 + i * 0.022), b = T(0.032, -0.012 + i * 0.022);
    ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
  }
  ctx.stroke();

  // Sehne
  const tipU = [up[up.length - 2], up[up.length - 1]];
  const tipL = [lo[lo.length - 2], lo[lo.length - 1]];
  const rest = T(0.02, -0.035);
  const idleN = [(tipU[0] + tipL[0]) / 2 + 0.01 * Sz, (tipU[1] + tipL[1]) / 2];
  const fullN = [cx + 0.2 * Sz, H + 0.1 * Sz];
  const dd = easeInOut(clamp(pose.draw, 0, 1));
  let nx = lerp(idleN[0], fullN[0], dd), ny = lerp(idleN[1], fullN[1], dd);
  if (pose.vib > 0.001) {
    const v = Math.sin(pose.t * 70) * pose.vib * 0.03 * Sz;
    nx += v; ny += v * 0.2;
  }
  ctx.strokeStyle = '#f3efe6';
  ctx.lineWidth = Math.max(1.2, 0.0045 * Sz);
  ctx.beginPath();
  ctx.moveTo(tipU[0], tipU[1]);
  ctx.lineTo(nx, ny);
  ctx.lineTo(tipL[0], tipL[1]);
  ctx.stroke();

  // eingelegter Pfeil
  if (pose.arrow) {
    let ax = rest[0] - nx, ay = rest[1] - ny;
    const al = Math.hypot(ax, ay) || 1;
    ax /= al; ay /= al;
    const ext = lerp(0.1, 0.035, dd) * Sz;
    const tip = [rest[0] + ax * ext, rest[1] + ay * ext];
    const w = 0.012 * Sz;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#26222b';
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(tip[0], tip[1]); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = w * 0.3;
    ctx.beginPath(); ctx.moveTo(nx - w * 0.2, ny - w * 0.25); ctx.lineTo(tip[0] - w * 0.2, tip[1] - w * 0.25); ctx.stroke();
    // Spitze
    ctx.fillStyle = '#c9ced6';
    ctx.beginPath();
    ctx.moveTo(tip[0] + ax * w * 2.2, tip[1] + ay * w * 2.2);
    ctx.lineTo(tip[0] - ay * w * 0.8, tip[1] + ax * w * 0.8);
    ctx.lineTo(tip[0] + ay * w * 0.8, tip[1] - ax * w * 0.8);
    ctx.closePath(); ctx.fill();
    // Federn
    const fl = 0.16 * Sz;
    const f0 = [nx + ax * w * 1.2, ny + ay * w * 1.2];
    const f1 = [f0[0] + ax * fl, f0[1] + ay * fl];
    const px = -ay, py = ax;
    ctx.fillStyle = '#ff6a3d';
    ctx.beginPath();
    ctx.moveTo(f0[0], f0[1]); ctx.lineTo(f1[0], f1[1]);
    ctx.lineTo(f1[0] + px * w * 0.8, f1[1] + py * w * 0.8);
    ctx.lineTo(f0[0] + px * w * 2.4, f0[1] + py * w * 2.4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(f0[0], f0[1]); ctx.lineTo(f1[0], f1[1]);
    ctx.lineTo(f1[0] - px * w * 0.8, f1[1] - py * w * 0.8);
    ctx.lineTo(f0[0] - px * w * 2.4, f0[1] - py * w * 2.4);
    ctx.closePath(); ctx.fill();
  }
}

export function drawReticle(ctx, x, y, Sz, draw, full, alpha = 1) {
  const r = Math.max(16, 0.04 * Sz);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  const shapes = () => {
    ctx.beginPath();
    circ(ctx, x, y, r);
    ctx.moveTo(x - r * 1.55, y); ctx.lineTo(x - r * 0.45, y);
    ctx.moveTo(x + r * 0.45, y); ctx.lineTo(x + r * 1.55, y);
    ctx.moveTo(x, y - r * 1.55); ctx.lineTo(x, y - r * 0.45);
    ctx.moveTo(x, y + r * 0.45); ctx.lineTo(x, y + r * 1.55);
  };
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 4;
  shapes(); ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  shapes(); ctx.stroke();
  ctx.fillStyle = full ? '#7dffb3' : '#ffffff';
  ctx.beginPath(); circ(ctx, x, y, 2.5); ctx.fill();
  if (draw > 0.01) {
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(x, y, r * 1.22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * draw); ctx.stroke();
    ctx.strokeStyle = full ? '#7dffb3' : '#ffd23f';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(x, y, r * 1.22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * draw); ctx.stroke();
  }
  ctx.restore();
}

let vigCache = null;
export function drawVignette(ctx, W, H, strength) {
  if (strength <= 0.01) return;
  if (!vigCache || vigCache.w !== W || vigCache.h !== H) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(W / 2));
    c.height = Math.max(1, Math.round(H / 2));
    const x = c.getContext('2d');
    const g = x.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.35, c.width / 2, c.height / 2, Math.hypot(c.width, c.height) * 0.55);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.55)');
    x.fillStyle = g;
    x.fillRect(0, 0, c.width, c.height);
    vigCache = { w: W, h: H, c };
  }
  ctx.globalAlpha = strength;
  ctx.drawImage(vigCache.c, 0, 0, W, H);
  ctx.globalAlpha = 1;
}
