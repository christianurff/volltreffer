// Baut aus einer Landschaftsbeschreibung (themes.js) eine konkrete 3D-Welt:
// Bergschichten, Bodenflächen, Wasser, Objekte, Wolken, Sterne, Vögel.
//
// Koordinaten: x rechts, y oben, z nach vorn (vom Schützen weg). Einheit: Meter.
// Zwei Modi:
//   mode 'target' – klassisch: Schütze bei z=0 schaut auf die Scheibe in Distanz D
//   mode 'line'   – Rechenmodus: Zahlenstrahl liegt quer (entlang x) bei z = D

import { rng, makeNoise, fbm, lerp } from './util.js';

const AZ = [-1.3, 1.3];

const W = (out, az, h, L) => {
  out.push(L * Math.sin(az), h, L * Math.cos(az));
};

function toF64(arr) {
  return Float64Array.from(arr);
}

// Basis entlang des Bogens (y=0) von a1 zurück nach a0 schließen
function closeBase(pts, a0, a1, L) {
  const steps = Math.max(8, Math.ceil((a1 - a0) / 0.04));
  for (let i = 0; i <= steps; i++) W(pts, a1 - ((a1 - a0) * i) / steps, -2, L);
}

function bandPoly(a0, a1, L, hLo, hHi) {
  const pts = [];
  const steps = Math.max(8, Math.ceil((a1 - a0) / 0.04));
  for (let i = 0; i <= steps; i++) {
    const az = a0 + ((a1 - a0) * i) / steps;
    W(pts, az, typeof hHi === 'function' ? hHi(az) : hHi, L);
  }
  for (let i = steps; i >= 0; i--) {
    const az = a0 + ((a1 - a0) * i) / steps;
    W(pts, az, typeof hLo === 'function' ? hLo(az) : hLo, L);
  }
  return pts;
}

function buildLayer(def, theme, R, noise) {
  const [a0, a1] = def.range || AZ;
  const L = def.L;
  const layer = { L, polys: [], maxH: 0, mist: def.mist || 0, color: def.color };
  const sil = [];
  const details = [];
  let prof = null;
  let maxH = 0;

  if (def.style === 'peaks') {
    const peaks = [];
    const n = def.n;
    const span = a1 - a0;
    for (let i = 0; i < n; i++) {
      const az = a0 + (span * (i + 0.5)) / n + (R() - 0.5) * (span / n) * 0.7;
      const h = lerp(def.h[0], def.h[1], R());
      const wide = def.wide || 1;
      peaks.push({ az, h, wl: (0.13 + R() * 0.17) * wide, wr: (0.13 + R() * 0.17) * wide });
    }
    prof = (az) => {
      let h = def.h[0] * 0.28;
      for (const p of peaks) {
        const d = az - p.az;
        const w = d < 0 ? p.wl : p.wr;
        const v = p.h * (1 - Math.abs(d) / w);
        if (v > h) h = v;
      }
      h += (noise(az * 55) - 0.5) * def.h[1] * 0.035 + (noise(az * 14 + 3) - 0.5) * def.h[1] * 0.06;
      return Math.max(0, h);
    };
    const N = 280;
    for (let i = 0; i <= N; i++) {
      const az = a0 + ((a1 - a0) * i) / N;
      const h = prof(az);
      maxH = Math.max(maxH, h);
      W(sil, az, h, L);
    }
    // Schnee
    if (def.snow) {
      for (const p of peaks) {
        if (p.h <= def.snowLine) continue;
        const sl = def.snowLine + (R() - 0.5) * 60;
        const dl = p.wl * (1 - sl / p.h);
        const dr = p.wr * (1 - sl / p.h);
        const pts = [];
        W(pts, p.az, p.h + 80, L);
        W(pts, p.az - dl * 1.25, sl + 20, L);
        const K = 9;
        for (let k = 0; k <= K; k++) {
          const az = p.az - dl * 1.15 + ((dl + dr) * 1.15 * k) / K;
          const drip = k % 2 ? -(p.h - sl) * (0.15 + R() * 0.35) : (R() - 0.3) * (p.h - sl) * 0.2;
          W(pts, az, sl + drip, L);
        }
        W(pts, p.az + dr * 1.25, sl + 20, L);
        details.push({ pts: toF64(pts), color: def.snow });
      }
    }
    // Schattenseiten (flache Illustrations-Optik)
    const dirS = -(theme.sunSide || -1);
    for (const p of peaks) {
      const sw = dirS > 0 ? p.wr : p.wl;
      const pts = [];
      W(pts, p.az, p.h + 60, L);
      const steps = 6;
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        const az = p.az + dirS * (sw * 0.2 * t + (R() - 0.5) * sw * 0.12 * t);
        W(pts, az, p.h * (1 - t), L);
      }
      W(pts, p.az + dirS * sw * 1.1, -5, L);
      W(pts, p.az + dirS * sw * 0.02, p.h + 60, L);
      details.push({ pts: toF64(pts), color: 'shadow' });
    }
  } else if (def.style === 'cone') {
    const c = def.az, w = def.w, H = def.H;
    prof = (az) => {
      const d = Math.abs(az - c);
      let h = def.H * 0.06 + (noise(az * 9) - 0.5) * H * 0.04;
      if (d < w) {
        const v = H * Math.pow(1 - d / w, 1.45);
        h = Math.max(h, Math.min(v, H * 0.95));
      }
      return Math.max(0, h + (noise(az * 70) - 0.5) * H * 0.006);
    };
    const N = 320;
    for (let i = 0; i <= N; i++) {
      const az = a0 + ((a1 - a0) * i) / N;
      const h = prof(az);
      maxH = Math.max(maxH, h);
      W(sil, az, h, L);
    }
    // Schneekappe mit Rinnen
    const sl = def.snowLine;
    const ds = w * (1 - Math.pow(sl / H, 1 / 1.45));
    const pts = [];
    W(pts, c, H + 60, L);
    W(pts, c - ds * 1.2, sl, L);
    const K = 18;
    for (let k = 0; k <= K; k++) {
      const az = c - ds * 1.1 + (2.2 * ds * k) / K;
      const drip = k % 2 ? -(H - sl) * (0.15 + R() * 0.45) : (R() - 0.2) * (H - sl) * 0.15;
      W(pts, az, sl + drip, L);
    }
    W(pts, c + ds * 1.2, sl, L);
    details.push({ pts: toF64(pts), color: def.snow });
    const dirS = -(theme.sunSide || -1);
    const sh = [];
    W(sh, c, H + 60, L);
    for (let k = 1; k <= 8; k++) {
      const t = k / 8;
      W(sh, c + dirS * (w * 0.12 * t + (R() - 0.5) * w * 0.05), H * (1 - t), L);
    }
    W(sh, c + dirS * w * 1.2, -5, L);
    W(sh, c + dirS * w * 0.02, H + 60, L);
    details.push({ pts: toF64(sh), color: 'shadow' });
  } else if (def.style === 'mesa') {
    const pts = [];
    let az = a0;
    W(pts, a0, 0, L);
    const blocks = [];
    while (az < a1) {
      const gap = 0.02 + R() * 0.1;
      const hl = def.h[0] * (0.15 + R() * 0.3);
      W(pts, az + gap * 0.5, hl * (0.8 + R() * 0.4), L);
      az += gap;
      const w = 0.06 + R() * 0.24;
      const h = lerp(def.h[0], def.h[1], R());
      const e = 0.01 + R() * 0.012;
      W(pts, az, hl, L);
      W(pts, az + e * 0.45, h * 0.55, L);
      W(pts, az + e * 0.8, h * 0.93, L);
      W(pts, az + e, h, L);
      const flatN = Math.max(2, Math.floor((w - 2 * e) / 0.02));
      for (let k = 1; k < flatN; k++) W(pts, az + e + ((w - 2 * e) * k) / flatN, h * (1 + (R() - 0.5) * 0.02), L);
      W(pts, az + w - e, h, L);
      W(pts, az + w - e * 0.8, h * 0.93, L);
      W(pts, az + w - e * 0.45, h * 0.55, L);
      W(pts, az + w, hl, L);
      blocks.push({ az, w, h, e });
      maxH = Math.max(maxH, h);
      az += w;
    }
    for (let i = 0; i < pts.length; i++) sil.push(pts[i]);
    prof = null;
    const strata = def.strata || def.color;
    for (const f of [[0.22, 0.27], [0.45, 0.49], [0.66, 0.7]]) {
      details.push({ pts: toF64(bandPoly(a0, a1, L, maxH * f[0], maxH * f[1])), color: strata, alpha: 0.55 });
    }
    // helle Deckschicht und Schattenkante je Block
    const dirS = -(theme.sunSide || -1);
    for (const b of blocks) {
      details.push({ pts: toF64(bandPoly(b.az, b.az + b.w, L, b.h * 0.9, b.h + 15)), color: 'light', alpha: 0.18 });
      const sx0 = dirS > 0 ? b.az + b.w - b.e * 1.6 : b.az - 0.002;
      const sx1 = dirS > 0 ? b.az + b.w + 0.002 : b.az + b.e * 1.6;
      details.push({ pts: toF64(bandPoly(sx0, sx1, L, -5, b.h + 15)), color: 'shadow' });
    }
  } else if (def.style === 'cliffs') {
    const H0 = def.h[0], H1 = def.h[1];
    prof = (az) => {
      if (az < a0 + 0.035) return Math.max(0, ((az - a0) / 0.035) * (H0 + (H1 - H0) * 0.5));
      return lerp(H0, H1, fbm(noise, az * 4 + 11));
    };
    const N = 200;
    W(sil, a0, 0, L);
    for (let i = 0; i <= N; i++) {
      const az = a0 + ((a1 - a0) * i) / N;
      const h = prof(az);
      maxH = Math.max(maxH, h);
      W(sil, az, h, L);
    }
    // Grasnarbe oben
    details.push({ pts: toF64(bandPoly(a0 + 0.03, a1, L, (az) => prof(az) - 7, (az) => prof(az) + 6)), color: def.top });
    // Erosionsrinnen
    for (let i = 0; i < 26; i++) {
      const az = a0 + 0.04 + R() * (a1 - a0 - 0.04);
      const w = 0.004 + R() * 0.012;
      details.push({ pts: toF64(bandPoly(az, az + w, L, -5, (x) => prof(x) - 7)), color: def.shade, alpha: 0.6 });
    }
  } else {
    // hills
    const freq = def.freq || 3;
    const off = R() * 50;
    prof = (az) => lerp(def.h[0], def.h[1], fbm(noise, az * freq * 1.6 + off));
    const N = 220;
    for (let i = 0; i <= N; i++) {
      const az = a0 + ((a1 - a0) * i) / N;
      const h = prof(az);
      maxH = Math.max(maxH, h);
      W(sil, az, h, L);
    }
    // Baumkronen-Saum über der Hügelkante
    const t = def.trees || def.round || def.cypress;
    if (t) {
      const pts = [];
      W(pts, a0, 0, L);
      let az = a0;
      while (az < a1) {
        const hb = prof(az);
        if (def.round) {
          const w = lerp(t.w[0], t.w[1], R());
          const hw = w / 2 / L;
          for (let k = 0; k <= 6; k++) {
            const a = Math.PI * (1 - k / 6);
            W(pts, az + Math.cos(a) * hw, hb - 3 + Math.sin(a) * w * 0.55, L);
          }
          az += (w * (0.55 + R() * 0.3)) / L;
        } else {
          const th = lerp(t.h[0], t.h[1], R());
          const tw = (th * (def.cypress ? 0.13 : 0.4)) / L;
          W(pts, az - tw, hb - 2, L);
          if (def.cypress) {
            W(pts, az - tw * 0.8, hb + th * 0.6, L);
            W(pts, az, hb + th, L);
            W(pts, az + tw * 0.8, hb + th * 0.6, L);
          } else W(pts, az, hb + th, L);
          W(pts, az + tw, hb - 2, L);
          az += (t.spacing * (0.6 + R() * 0.8)) / L;
        }
        maxH = Math.max(maxH, hb + (t.h ? t.h[1] : t.w[1] * 0.55));
      }
      W(pts, a1, 0, L);
      closeBase(pts, a0, a1, L);
      layer.polys.push({ pts: toF64(pts), color: t.color, flat: true });
    }
  }

  closeBase(sil, a0, a1, L);
  layer.polys.push({ pts: toF64(sil), color: def.color, details: details.length ? details : null });
  layer.maxH = maxH;
  return layer;
}

// ---------- Boden ----------
function rectXZ(x0, x1, z0, z1) {
  return Float64Array.from([x0, z0, x1, z0, x1, z1, x0, z1]);
}

function ellipsePoly(cx, cz, rx, rz, R, n = 30) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 0.85 + R() * 0.25;
    pts.push(cx + Math.cos(a) * rx * k, cz + Math.sin(a) * rz * k);
  }
  return Float64Array.from(pts);
}

export function buildScene(theme, opt) {
  const R = rng(opt.seed || 7);
  const noise = makeNoise(R);
  const lineMode = opt.mode === 'line';
  const D = lineMode ? opt.lineZ : opt.D;
  const sc = {
    theme,
    mode: opt.mode,
    D,
    layers: [],
    ground: [],
    shimmer: [],
    objects: [],
    clouds: [],
    stars: [],
    birds: [],
  };

  // Berge und Hügel
  const defs = [...theme.layers].sort((a, b) => b.L - a.L);
  for (const def of defs) sc.layers.push(buildLayer(def, theme, R, noise));

  // Wasser
  let inWater = () => false;
  if (theme.lake) {
    const lk = theme.lake;
    const cx = lineMode ? lk.x * 0.6 : lk.x;
    const cz = lineMode ? D + 70 + lk.rz : lk.z;
    const poly = ellipsePoly(cx, cz, lk.rx, lk.rz, R, 32);
    sc.ground.push({ pts: poly, color: lk.color, far: lk.far, kind: 'water', z0: cz - lk.rz, z1: cz + lk.rz, cx });
    inWater = (x, z) => ((x - cx) / (lk.rx * 1.15)) ** 2 + ((z - cz) / (lk.rz * 1.15)) ** 2 < 1;
    for (let i = 0; i < 50; i++) {
      const a = R() * Math.PI * 2, r = Math.sqrt(R()) * 0.85;
      sc.shimmer.push({ x: cx + Math.cos(a) * lk.rx * r, z: cz + Math.sin(a) * lk.rz * r, len: 1.5 + R() * 5, ph: R() * 6 });
    }
  }
  if (theme.sea) {
    const s = theme.sea;
    if (!lineMode) {
      const shore = (z) => s.shore + Math.sin(z * 0.045) * 1.4 + (noise(z * 0.02) - 0.5) * 3;
      const zs = [];
      for (let z = -30; z < 400; z += 8) zs.push(z);
      for (let z = 400; z <= 4000; z += 120) zs.push(z);
      const sea = [];
      for (const z of zs) sea.push(shore(z), z);
      sea.push(s.shore, 60000, -60000, 60000, -60000, -30);
      const wet = [];
      for (const z of zs.filter((z) => z < 400)) wet.push(shore(z) + 2.8, z);
      for (const z of zs.filter((z) => z < 400).reverse()) wet.push(shore(z) - 0.2, z);
      sc.ground.push({ pts: Float64Array.from(wet), color: s.wet, kind: 'sand', z0: -30, z1: 400 });
      sc.ground.push({ pts: Float64Array.from(sea), color: s.color, far: s.far, kind: 'sea', z0: -30, z1: 60000 });
      inWater = (x, z) => x < shore(z) + 1;
      for (let i = 0; i < 70; i++) {
        const z = 4 + R() * 380;
        sc.shimmer.push({ x: shore(z) + 0.4, z, len: 1 + R() * 3, ph: R() * 6, foam: true });
      }
      const az = theme.sun.az;
      for (let i = 0; i < 200; i++) {
        const z = 20 + Math.pow(R(), 1.6) * 2500;
        const x = Math.min(shore(z) - 2, z * Math.tan(az) + (R() - 0.5) * z * 0.12);
        sc.shimmer.push({ x, z, len: 0.8 + z * 0.012 * R(), ph: R() * 6 });
      }
    } else {
      const zShore = D + 45;
      const shore = (x) => zShore + Math.sin(x * 0.05) * 2 + (noise(x * 0.03 + 9) - 0.5) * 4;
      const sea = [-60000, zShore];
      for (let x = -1500; x <= 1500; x += 15) sea.push(x, shore(x));
      sea.push(60000, zShore, 60000, 60000, -60000, 60000);
      const wet = [];
      for (let x = -1500; x <= 1500; x += 15) wet.push(x, shore(x) - 3.5);
      for (let x = 1500; x >= -1500; x -= 15) wet.push(x, shore(x) + 0.3);
      sc.ground.push({ pts: Float64Array.from(wet), color: s.wet, kind: 'sand', z0: zShore - 4, z1: zShore + 2 });
      sc.ground.push({ pts: Float64Array.from(sea), color: s.color, far: s.far, kind: 'sea', z0: zShore, z1: 60000 });
      inWater = (x, z) => z > shore(x) - 4;
      for (let i = 0; i < 80; i++) {
        const x = (R() - 0.5) * 160;
        sc.shimmer.push({ x, z: shore(x) + 0.5, len: 1 + R() * 3, ph: R() * 6, foam: true });
      }
      for (let i = 0; i < 220; i++) {
        const z = zShore + 10 + Math.pow(R(), 1.5) * 2500;
        const x = z * Math.tan(theme.sun.az) + (R() - 0.5) * z * 0.15;
        sc.shimmer.push({ x, z, len: 0.8 + z * 0.012 * R(), ph: R() * 6 });
      }
    }
  }
  sc.inWater = inWater;

  // Mähstreifen
  const g = theme.ground;
  if (g.stripe) {
    const z0 = lineMode ? D - 30 : 4;
    const zMax = lineMode ? D + 160 : Math.max(160, D + 80);
    for (let z = z0; z < zMax; z += g.stripeW * 2) {
      sc.ground.push({ pts: rectXZ(-500, 500, z, z + g.stripeW), color: g.stripe, kind: 'stripe', z0: z, z1: z + g.stripeW });
    }
  }

  // Lavendelreihen
  if (theme.rows) {
    const rw = theme.rows;
    const segs = [3, 8, 15, 30, 60, 120, 240, 480];
    const zOff = lineMode ? D + 3 : 0;
    for (let k = -40; k <= 40; k++) {
      const x = k * rw.spacing;
      if (!lineMode && Math.abs(x) < 1.6) continue;
      for (let i = 0; i < segs.length - 1; i++) {
        const za = zOff + segs[i], zb = zOff + segs[i + 1];
        sc.ground.push({ pts: rectXZ(x - rw.width / 2, x + rw.width / 2, za, zb), color: rw.color, far: rw.far, kind: 'row', z0: za, z1: zb });
      }
    }
    // Buschreihen in der Nähe für Struktur
    const zA = lineMode ? D + 3 : 2.5;
    const zB = lineMode ? D + 22 : 34;
    for (let k = -9; k <= 9; k++) {
      const x = k * rw.spacing;
      if (!lineMode && Math.abs(x) < 1.6) continue;
      for (let z = zA + R() * 0.8; z < zB; z += 1.0 + R() * 0.2) {
        sc.objects.push({ type: 'lavbush', x: x + (R() - 0.5) * 0.15, z, s: 0.5 + R() * 0.15, r: R() });
      }
    }
  }

  // Weg zum Ziel und Schusslinie (nur klassischer Modus)
  if (!lineMode) {
    for (let z = 0.5; z < D - 0.8; z += 6) {
      const z1 = Math.min(D - 0.8, z + 6);
      sc.ground.push({ pts: rectXZ(-0.8, 0.8, z, z1), color: theme.path, kind: 'path', z0: z, z1 });
    }
    sc.ground.push({ pts: rectXZ(-1.6, 1.6, 1.25, 1.36), color: '#ffffff', kind: 'line', z0: 1.25, z1: 1.36 });
  }

  // Objekte
  const SMALL = new Set(['flower', 'grass', 'leaves', 'dunegrass', 'lavbush']);
  for (const spec of theme.objects) {
    if (spec.at) {
      let [x, z] = spec.at;
      if (lineMode) {
        if (spec.type === 'lighthouse') { x = -320; z = D + 900; }
        else { x = x * 2; z = D + z; }
      }
      sc.objects.push({ type: spec.type, x, z, s: 1, r: R() });
      continue;
    }
    if (spec.atTarget) {
      if (!lineMode) {
        sc.objects.push({ type: spec.type, x: -2.6, z: D + 0.4, s: 1, r: R() });
        sc.objects.push({ type: spec.type, x: 2.6, z: D + 0.4, s: 1, r: R() });
      }
      continue;
    }
    const small = SMALL.has(spec.type) || spec.small;
    for (let i = 0; i < spec.n; i++) {
      for (let tries = 0; tries < 8; tries++) {
        let x, z;
        if (lineMode) {
          if (small) {
            const front = R() < 0.6;
            z = front ? D - 1.8 - Math.pow(R(), 0.7) * 16 : D + 1.8 + R() * 14;
          } else if (spec.behind) {
            z = D + 10 + R() * 60;
          } else {
            z = D + 6 + (lerp(spec.z[0], spec.z[1], R()) - spec.z[0]) * 0.95;
          }
          const spread = z * 0.75 + 12;
          x = (R() - 0.5) * 2 * spread;
          if (spec.side && !small && spec.type !== 'boat') x = spec.side * Math.abs(x);
          if (spec.type === 'boat') { z = D + 120 + R() * 1200; x = (R() - 0.5) * z * 1.2; }
        } else if (spec.behind) {
          z = D + 8 + R() * 60;
          x = (R() - 0.5) * 70;
        } else {
          z = lerp(spec.z[0], spec.z[1], R());
          const side = spec.side || (R() < 0.5 ? -1 : 1);
          x = side * lerp(spec.x[0], spec.x[1], R());
          const lane = small ? 0.9 + z * 0.01 : 2.4 + z * 0.05 + spec.s[1] * 0.25;
          if (z < D + 6 && Math.abs(x) < lane) continue;
        }
        const water = inWater(x, z);
        if (spec.onWater ? !water : water) continue;
        const o = { type: spec.type, x, z, s: lerp(spec.s[0], spec.s[1], R()), r: R(), c: Math.floor(R() * 8), snowy: spec.snowy };
        if (spec.type === 'rock') {
          o.shape = [];
          const n = 7;
          for (let k = 0; k < n; k++) {
            const a = Math.PI + (k / (n - 1)) * Math.PI;
            const rr = 0.7 + R() * 0.45;
            o.shape.push(Math.cos(a) * rr * 0.9, Math.sin(a) * rr * 0.75);
          }
        }
        sc.objects.push(o);
        break;
      }
    }
  }
  // Windfahnen (klassischer Modus)
  if (!lineMode) {
    sc.objects.push({ type: 'flag', x: -3.4, z: D - 1.2, s: 1, r: 0.3 });
    if (D > 30) sc.objects.push({ type: 'flag', x: 3.3, z: D * 0.45, s: 1, r: 0.7 });
  }
  sc.objects.sort((a, b) => b.z - a.z);

  // Wolken
  const cl = theme.clouds;
  for (let i = 0; i < (cl.n || 0); i++) {
    const puffs = [];
    const np = cl.flat ? 4 : 5 + Math.floor(R() * 3);
    for (let k = 0; k < np; k++) {
      puffs.push({ dx: (k / (np - 1) - 0.5) * 1.6 + (R() - 0.5) * 0.2, dy: -R() * (cl.flat ? 0.12 : 0.35), r: (cl.flat ? 0.22 : 0.28) + R() * 0.22 });
    }
    sc.clouds.push({ az: lerp(-1.4, 1.4, R()), el: lerp(cl.el[0], cl.el[1], R()), w: lerp(cl.size[0], cl.size[1], R()), puffs, sp: 0.6 + R() * 0.8 });
  }

  // Sterne
  for (let i = 0; i < (theme.stars || 0); i++) {
    sc.stars.push({ az: lerp(-1.5, 1.5, R()), el: 0.02 + Math.pow(R(), 0.8) * 0.9, m: R(), ph: R() * 6 });
  }

  // Vögel
  if (theme.birds) {
    const flocks = 2;
    for (let f = 0; f < flocks; f++) {
      const bx = (R() - 0.5) * 300, bz = (lineMode ? D : 0) + 140 + R() * 160, by = 30 + R() * 40;
      const vx = (R() < 0.5 ? -1 : 1) * (5 + R() * 4);
      const n = 3 + Math.floor(R() * 4);
      for (let i = 0; i < n; i++) {
        sc.birds.push({ x: bx + (R() - 0.5) * 18, y: by + (R() - 0.5) * 8, z: bz + (R() - 0.5) * 20, vx, ph: R() * 6 });
      }
    }
  }
  return sc;
}
