// Schütze „Bommel“: ein kleiner runder Kerl, der sich in jeder Landschaft passend umzieht.
// Gezeichnet in Figur-Einheiten (mal SC = Meter), y nach oben; P() spiegelt bei Blick nach links.

import { clamp, lerp, easeOut } from './util.js';
import { OUTFITS } from './outfits.js';

export const SC = 1.4; // Größe der Figur (Faktor auf Meter)
const TAU = Math.PI * 2;

// Schulter und Bogenhand in Figur-Einheiten, Winkel ang im Bogenmaß (0 = waagrecht)
const SH = [0.06, 0.96];
const ARM = 0.5;
export function launchPoint(x, y, face, ang) {
  return { x: x + face * (SH[0] + Math.cos(ang) * ARM) * SC, y: y + (SH[1] + Math.sin(ang) * ARM) * SC };
}

const SKIN = '#ffd8b6', NOSE = '#f6ad8e', CHEEK = 'rgba(255,110,110,0.42)', EYE = '#1e2330';
const BOW = '#7a4524', STRING = '#f6f1e7';

// Zeichenhelfer für eine Figur an (bx, by) mit Maßstab k und Blickrichtung face
function kit(ctx, bx, by, k, face) {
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
  const ell = (cx, cy, rx, ry, col, rot = 0, a0 = 0, a1 = TAU) => {
    const p = P(cx, cy);
    ctx.fillStyle = col;
    ctx.beginPath();
    // Halbellipsen: Winkel bei Blick nach links spiegeln
    if (face < 0 && (a0 !== 0 || a1 !== TAU)) ctx.ellipse(p[0], p[1], Math.max(0.5, rx * k), Math.max(0.5, ry * k), -rot, Math.PI - a1, Math.PI - a0);
    else ctx.ellipse(p[0], p[1], Math.max(0.5, rx * k), Math.max(0.5, ry * k), rot * face, a0, a1);
    ctx.fill();
  };
  const poly = (pts, col) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    pts.forEach((q, i) => { const p = P(q[0], q[1]); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); });
    ctx.closePath();
    ctx.fill();
  };
  // Bogenstück in Figur-Koordinaten, Winkel in Grad gegen den Uhrzeigersinn
  const arcPts = (cx, cy, r, a0, a1, n = 10) => {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const a = (lerp(a0, a1, i / n) * Math.PI) / 180;
      out.push(P(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
    }
    return out;
  };
  return { P, W, seg, dot, ell, poly, arcPts };
}

// pose: { x, y, face, ang, draw (0..1), walk (bool), t, vib, arrow (bool), alpha, outfit,
//         mood ('idle' | 'happy' | 'sad'), moodT (Sekunden seit dem Stimmungswechsel), hop (0..1 Sprungbogen),
//         noBow (ohne Bogen und Köcher), arms ([Hand hinten, Hand vorn] in Figur-Einheiten),
//         squat (0..1 hocken), held (Funktion: zeichnet etwas in der vorderen Hand) }
export function drawArcher(ctx, cam, pose) {
  const o = OUTFITS[pose.outfit] || OUTFITS.bommel;
  const bx = cam.sx(pose.x), by = cam.sy(pose.y);
  const k = cam.s * SC;
  const face = pose.face || 1;
  const t = pose.t || 0;
  const draw = clamp(pose.draw || 0, 0, 1);
  const walk = !!pose.walk;
  const mood = walk ? 'walk' : pose.mood || 'idle';
  const mt = pose.moodT || 0;
  const aimFace = draw > 0.15 && !walk;
  const { P, W, seg, dot, ell, poly, arcPts } = kit(ctx, bx, by, k, face);

  // Sprung bei Treffer (ganze Figur), Wippen beim Gehen (nur Oberkörper), sonst Atmen
  let lift = 0, bob = 0;
  if (mood === 'happy' && mt < 1.0) lift = Math.abs(Math.sin((mt / 0.42) * Math.PI)) * 0.3 * Math.max(0, 1 - mt / 1.05);
  if (pose.hop) lift = Math.max(lift, Math.sin(pose.hop * Math.PI) * 0.6);
  if (walk) bob = Math.abs(Math.sin(t * 9)) * 0.07;
  else bob = Math.sin(t * 2.3) * 0.01;
  const sad = mood === 'sad' ? easeOut(clamp(mt / 0.35, 0, 1)) : 0;
  const squat = clamp(pose.squat || 0, 0, 1);
  const B = bob + lift - sad * 0.03 - squat * 0.24;

  ctx.save();
  if (pose.alpha != null) ctx.globalAlpha = pose.alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Schatten (wird beim Springen kleiner)
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.ellipse(bx, by + 1, 0.36 * k * (1 - lift * 0.8), 0.055 * k * (1 - lift * 0.8), 0, 0, TAU); ctx.fill();

  // ---------- hinten: Umhang, Schal, Rucksack, Köcher ----------
  const flap = walk ? 1.7 : 1;
  if (o.cape) {
    const wv = Math.sin(t * 3 * flap) * 0.05;
    poly([[-0.12, 1.12 + B], [-0.3, 0.9 + B], [-0.46 + wv, 0.3 + B * 0.5], [-0.1, 0.36 + B], [0.0, 1.05 + B]], o.cape);
  }
  if (o.scarf) {
    const tail = [];
    for (let i = 0; i <= 5; i++) tail.push(P(-0.12 - i * 0.075, 1.05 + B - i * 0.03 + Math.sin(t * 6 * flap - i * 0.9) * 0.022 * i * flap));
    seg(tail, o.scarf[1], 0.085);
  }
  if (o.pack) {
    const a = P(-0.46, 1.16 + B), b = P(-0.14, 0.5 + B);
    ctx.fillStyle = o.pack;
    ctx.beginPath();
    const x0 = Math.min(a[0], b[0]), w0 = Math.abs(b[0] - a[0]);
    if (ctx.roundRect) ctx.roundRect(x0, a[1], w0, b[1] - a[1], 0.08 * k); else ctx.rect(x0, a[1], w0, b[1] - a[1]);
    ctx.fill();
    dot(P(-0.36, 0.98 + B), 0.035, (t % 1.6) < 0.8 ? '#5ee07a' : '#2b9a46');
  }
  if (!pose.noBow) {
    seg([P(-0.18, 0.62 + B), P(-0.31, 1.06 + B)], '#8a5530', 0.11);
    ['#ff6a3d', '#ffd23f', '#2ec4b6'].forEach((c, i) => ell(-0.3 - i * 0.03, 1.1 + i * 0.03 + B, 0.035, 0.06, c, -0.4));
  }

  // ---------- Beine ----------
  const sw = walk ? Math.sin(t * 9) * 0.13 : 0;
  const l1 = walk ? Math.max(0, Math.cos(t * 9)) * 0.07 : 0;
  const l2 = walk ? Math.max(0, -Math.cos(t * 9)) * 0.07 : 0;
  const footA = [-0.09 - sw - squat * 0.13, 0.07 + l1 + lift], footB = [0.1 + sw + squat * 0.15, 0.07 + l2 + lift];
  const leg = (hip, foot, dark) => {
    const pc = dark ? o.pantsD : o.pants;
    if (o.shorts) {
      const knee = [(hip[0] + foot[0]) / 2, (hip[1] + foot[1]) / 2 + 0.02];
      seg([P(...knee), P(...foot)], o.socks || SKIN, 0.1);
      seg([P(...hip), P(...knee)], pc, 0.14);
    } else seg([P(...hip), P(...foot)], pc, 0.12);
    const sc = dark ? shadeHex(o.shoe, -0.15) : o.shoe;
    if (o.boots) seg([P(foot[0] + 0.01, foot[1] - 0.02), P(foot[0], foot[1] + 0.15)], sc, 0.13);
    ell(foot[0] + 0.04, foot[1] - 0.02, o.boots ? 0.125 : 0.115, 0.065, sc);
  };
  leg([-0.08, 0.46 + B], footA, true);
  leg([0.09, 0.46 + B], footB, false);

  // ---------- Körper ----------
  const bc = P(0, 0.76 + B);
  const band = (y0, h, col, x0 = -0.4, x1 = 0.4) => {
    const p0 = P(x0, y0 + h + B), p1 = P(x1, y0 + B);
    ctx.fillStyle = col;
    ctx.fillRect(Math.min(p0[0], p1[0]), p0[1], Math.abs(p1[0] - p0[0]), p1[1] - p0[1]);
  };
  ctx.save();
  ctx.beginPath(); ctx.ellipse(bc[0], bc[1], 0.27 * k, 0.33 * k, 0, 0, TAU);
  ctx.fillStyle = o.top; ctx.fill();
  ctx.clip();
  if (o.stripes) for (const y of [0.6, 0.72, 0.84, 0.96, 1.08]) band(y, 0.05, o.stripes);
  else if (o.stripe) band(0.62, 0.065, o.stripe);
  if (o.reflect) { band(0.66, 0.05, o.reflect); band(0.86, 0.05, o.reflect); }
  if (o.dots) for (const [dx, dy] of [[-0.15, 0.95], [0.08, 0.88], [0.18, 1.02], [-0.05, 0.72], [0.15, 0.66], [-0.2, 0.62]]) dot(P(dx, dy + B), 0.03, o.dots);
  if (o.stars) for (const [dx, dy] of [[-0.12, 0.92], [0.12, 0.78], [0.0, 1.02], [0.18, 0.98]]) star(ctx, P(dx, dy + B), 0.035 * k, o.stars);
  band(0.0, 0.5, o.pants);
  if (o.vest) { band(0.45, 0.7, o.vest, -0.4, -0.04); band(0.45, 0.7, o.vest, 0.17, 0.4); }
  if (o.lifevest) {
    band(0.55, 0.53, o.lifevest);
    band(0.55, 0.53, shadeHex(o.lifevest, -0.12), 0.08, 0.13);
    band(0.7, 0.035, '#fff4dc');
  }
  if (o.suspenders) {
    seg([P(-0.13, 1.12 + B), P(-0.1, 0.5 + B)], o.suspenders, 0.045);
    seg([P(0.15, 1.12 + B), P(0.12, 0.5 + B)], o.suspenders, 0.045);
    seg([P(-0.11, 0.9 + B), P(0.14, 0.9 + B)], o.suspenders, 0.035);
  }
  if (o.pockets) { band(0.8, 0.1, o.topD, 0.04, 0.18); band(0.8, 0.1, o.topD, -0.2, -0.06); }
  if (o.toggles) for (const y of [0.64, 0.8, 0.96]) seg([P(0.15, y + B), P(0.24, y + B)], o.toggles, 0.03);
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  ctx.beginPath(); ctx.ellipse(bc[0] - face * 0.1 * k, bc[1], 0.2 * k, 0.33 * k, 0, 0, TAU); ctx.fill();
  ctx.restore();
  if (o.binoculars) {
    seg([P(-0.12, 1.1 + B), P(0.12, 0.88 + B), P(0.22, 1.05 + B)], '#5a4030', 0.02);
    dot(P(0.12, 0.84 + B), 0.06, '#2f3238');
    dot(P(0.2, 0.84 + B), 0.06, '#3c4047');
    dot(P(0.2, 0.84 + B), 0.025, '#8fb8d8');
  }

  // ---------- Kopf ----------
  const hx = 0.04 + sad * 0.02, hy = 1.36 + B - sad * 0.05;
  if (o.hat === 'panda') {
    ell(hx - 0.03, hy + 0.03, 0.37, 0.36, o.hatC);
    ell(hx + 0.07, hy - 0.04, 0.26, 0.24, SKIN);
  } else {
    if (o.hair) {
      ell(hx - 0.04, hy + 0.06, 0.33, 0.3, o.hair);
      if (o.hat === 'headband') for (const dx of [-0.2, -0.05, 0.1]) poly([[hx + dx - 0.08, hy + 0.27], [hx + dx - 0.02, hy + 0.42], [hx + dx + 0.06, hy + 0.27]], o.hair);
    }
    ell(hx, hy, 0.31, 0.3, SKIN);
    if (o.hair) ell(hx - 0.22, hy + 0.1, 0.085, 0.15, o.hair, 0.2);
  }
  // Hals: Schal, Halstuch oder Kragen
  if (o.scarf) {
    const s1 = P(-0.2, 1.1 + B), s2 = P(0.25, 1.0 + B);
    ctx.fillStyle = o.scarf[0];
    ctx.beginPath(); ctx.ellipse((s1[0] + s2[0]) / 2, (s1[1] + s2[1]) / 2, 0.25 * k, 0.065 * k, 0, 0, TAU); ctx.fill();
  }
  if (o.bandana) {
    poly([[-0.14, 1.1 + B], [0.26, 1.06 + B], [0.16, 0.9 + B]], o.bandana);
    dot(P(-0.16, 1.08 + B), 0.04, o.bandana);
  }
  if (o.hat === 'astro') ell(0.03, 1.07 + B, 0.27, 0.06, '#c9ced8');

  // ---------- Kopfbedeckung ----------
  drawHat(ctx, o, { P, W, seg, dot, ell, poly }, hx, hy, t, walk, mood, mt, sad, bob, face, k);

  // ---------- Gesicht ----------
  const ey = hy + 0.01;
  const eF = [hx + 0.18, ey], eB = [hx + 0.04, ey];
  const ang0 = pose.ang;
  const look = aimFace ? [Math.cos(ang0), Math.sin(ang0)] : sad ? [0.6, -0.8] : [1, 0.1];
  const blink = !aimFace && mood !== 'happy' && mood !== 'walk' && (t % 3.6) < 0.13;
  const eye = (c, open) => {
    if (open === 'closed') { seg(arcPts(c[0], c[1] + 0.02, 0.05, 200, 340, 6), EYE, 0.022); return; }
    if (open === 'happy') { seg(arcPts(c[0], c[1] - 0.025, 0.05, 20, 160, 6), EYE, 0.025); return; }
    ell(c[0], c[1], 0.062, 0.078, '#ffffff');
    dot(P(c[0] + look[0] * 0.022, c[1] + look[1] * 0.025), 0.036, EYE);
    dot(P(c[0] + look[0] * 0.022 + 0.012, c[1] + look[1] * 0.025 + 0.018), 0.012, '#ffffff');
    if (open === 'droopy') {
      ell(c[0], c[1] + 0.035, 0.07, 0.05, SKIN, 0, Math.PI, TAU);
      seg([P(c[0] - 0.06, c[1] + 0.035 + (c === eF ? 0 : 0.015)), P(c[0] + 0.06, c[1] + 0.035 + (c === eF ? 0.015 : 0))], EYE, 0.016);
    }
  };
  if (o.glasses) {
    ell(eB[0], eB[1], 0.075, 0.06, '#1e2330');
    ell(eF[0], eF[1], 0.075, 0.06, '#1e2330');
    seg([P(eB[0] + 0.06, ey + 0.01), P(eF[0] - 0.06, ey + 0.01)], '#1e2330', 0.02);
    ell(eF[0] + 0.02, eF[1] + 0.02, 0.025, 0.015, 'rgba(255,255,255,0.5)');
  } else if (mood === 'happy' || mood === 'walk') { eye(eB, 'happy'); eye(eF, 'happy'); }
  else if (aimFace) { eye(eB, 'closed'); eye(eF, 'open'); }
  else if (blink) { eye(eB, 'closed'); eye(eF, 'closed'); }
  else if (sad) { eye(eB, 'droopy'); eye(eF, 'droopy'); }
  else { eye(eB, 'open'); eye(eF, 'open'); }
  dot(P(hx + 0.29, ey - 0.07), 0.048, NOSE);
  ell(hx + 0.17, ey - 0.12, 0.05, 0.03, CHEEK);
  const mx = hx + 0.19, my = ey - 0.18;
  if (mood === 'happy' || mood === 'walk') {
    ctx.fillStyle = '#7a2a2a';
    ctx.beginPath();
    arcPts(mx, my + 0.03, 0.07, 180, 360, 12).forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath(); ctx.fill();
    ell(mx + 0.01, my - 0.02, 0.035, 0.018, '#ff8a8a');
  } else if (aimFace) {
    seg([P(mx - 0.06, my + 0.01), P(mx + 0.05, my + 0.01)], EYE, 0.018);
    ell(mx + 0.05, my - 0.02, 0.03, 0.035, '#ff7f86', 0.4);
  } else if (sad) {
    seg(arcPts(mx, my - 0.05, 0.055, 30, 150, 8), EYE, 0.02);
  } else {
    seg(arcPts(mx, my + 0.04, 0.055, 210, 330, 8), EYE, 0.02);
  }
  // Helm des Raumanzugs liegt über dem Gesicht
  if (o.hat === 'astro') {
    const c = P(hx, hy + 0.02);
    ctx.fillStyle = 'rgba(190,225,255,0.22)';
    ctx.beginPath(); ctx.arc(c[0], c[1], 0.43 * k, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#e6e9ef';
    ctx.lineWidth = W(0.05);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = W(0.035);
    seg(arcPts(hx, hy + 0.02, 0.33, 60, 125, 8), 'rgba(255,255,255,0.7)', 0.035);
    seg([P(hx - 0.05, hy + 0.45), P(hx - 0.08, hy + 0.62)], '#c9ced8', 0.025);
    dot(P(hx - 0.08, hy + 0.64), 0.035, '#ff6a3d');
  }

  // ---------- Arme ohne Bogen (Urlaub) ----------
  if (pose.noBow) {
    const sleeve = o.sleeve || o.top;
    const hand = o.mittens || SKIN;
    const [hb, hf] = pose.arms || [[-0.14, 0.62], [0.2, 0.6]];
    const arm = (s0, h) => {
      const hh = [h[0], h[1] + B];
      const m = [(s0[0] + hh[0]) / 2 - 0.05, (s0[1] + hh[1]) / 2 - 0.05];
      seg([P(...s0), P(...m), P(...hh)], sleeve, 0.09);
      dot(P(...hh), 0.055, hand);
      return P(...hh);
    };
    arm([SH[0] - 0.06, SH[1] - 0.02 + B], hb);
    const pf = arm([SH[0], SH[1] + B], hf);
    if (pose.held) pose.held(ctx, pf[0], pf[1], k, face);
    if (o.parrot) drawParrot(ctx, { P, seg, dot, ell, poly }, hx - 0.04, hy + 0.36, t, mood, mt);
    ctx.restore();
    return;
  }

  // ---------- Arme und Bogen ----------
  let ang = pose.ang;
  if (mood === 'happy') ang = lerp(ang, -0.35, easeOut(clamp(mt / 0.3, 0, 1)));
  if (sad) ang = lerp(ang, -0.8, sad);
  if (pose.hop) ang = lerp(ang, -0.2, Math.sin(pose.hop * Math.PI));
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
  const sleeve = o.sleeve || o.top, sleeveD = o.sleeveD || o.topD;
  const hand = o.mittens || SKIN;
  seg([P(...sh), P(...bh)], sleeveD, 0.095);
  const ctl = [bh[0] + dir[0] * 0.2, bh[1] + dir[1] * 0.2];
  ctx.strokeStyle = BOW;
  ctx.lineWidth = W(0.06);
  const a = P(...tipT), b = P(...ctl), c = P(...tipB);
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(b[0], b[1], c[0], c[1]); ctx.stroke();
  const n = P(...nock);
  ctx.strokeStyle = STRING;
  ctx.lineWidth = Math.max(1, 0.018 * k);
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(n[0], n[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
  const sh2 = [sh[0] - 0.06, sh[1] - 0.02];
  if (mood === 'happy' || pose.hop) {
    const wave = Math.sin(mt * 16) * 0.05;
    const hd = [-0.08 + wave, 1.62 + B];
    seg([P(...sh2), P(-0.2, 1.2 + B), P(...hd)], sleeve, 0.09);
    dot(P(...hd), 0.055, hand);
  } else {
    const elbow = [nock[0] - dir[0] * 0.1 + perp[0] * 0.12, nock[1] - dir[1] * 0.1 + perp[1] * 0.12];
    seg([P(...sh2), P(...elbow), P(...nock)], sleeve, 0.09);
    dot(P(...nock), 0.05, hand);
  }
  dot(P(...bh), 0.05, hand);
  if (pose.arrow) {
    const tipA = [nock[0] + dir[0] * 0.74, nock[1] + dir[1] * 0.74];
    seg([P(...nock), P(...tipA)], '#26222b', 0.022);
    const f1 = [nock[0] + dir[0] * 0.15, nock[1] + dir[1] * 0.15];
    const ox = perp[0] * 0.05, oy = perp[1] * 0.05;
    poly([nock, f1, [f1[0] + ox, f1[1] + oy], [nock[0] + ox * 1.6, nock[1] + oy * 1.6]], '#ff6a3d');
    seg([P(...tipA), P(tipA[0] + dir[0] * 0.07, tipA[1] + dir[1] * 0.07)], '#c9ced6', 0.035);
  }

  // Papagei sitzt obendrauf
  if (o.parrot) drawParrot(ctx, { P, seg, dot, ell, poly }, hx - 0.04, hy + 0.36 + (walk ? bob * 0.5 : 0), t, mood, mt);
  ctx.restore();
}

function drawHat(ctx, o, g, hx, hy, t, walk, mood, mt, sad, bob, face, k) {
  const { P, W, seg, dot, ell, poly } = g;
  switch (o.hat) {
    case 'bommel': {
      const hatC = P(hx, hy + 0.07);
      ctx.fillStyle = o.hatC;
      ctx.beginPath(); ctx.ellipse(hatC[0], hatC[1], 0.33 * k, 0.31 * k, 0, Math.PI, TAU); ctx.fill();
      const sway = Math.sin(t * 2.6) * 0.02 + (walk ? Math.sin(t * 9 + 1) * 0.05 : 0) + (mood === 'happy' ? Math.sin(mt * 14) * 0.05 * Math.max(0, 1 - mt) : 0);
      const tip = [hx - 0.2 + sway - sad * 0.08, hy + 0.5 - sad * 0.08 + (walk ? bob * 0.4 : 0)];
      const ta = P(hx - 0.22, hy + 0.28), tb = P(hx + 0.12, hy + 0.36), tc = P(...tip), tm = P(hx - 0.02, hy + 0.55);
      ctx.beginPath(); ctx.moveTo(ta[0], ta[1]); ctx.quadraticCurveTo(tm[0], tm[1], tc[0], tc[1]); ctx.lineTo(tb[0], tb[1]); ctx.closePath(); ctx.fill();
      for (const dx of [-0.16, -0.05, 0.06, 0.17]) seg([P(hx + dx, hy + 0.12), P(hx + dx * 0.85, hy + 0.3)], o.hatD, 0.018);
      brim(ctx, P, k, hx, hy, o.band);
      dot(tc, 0.105, o.pom);
      dot([tc[0] - face * 0.03 * k, tc[1] + 0.03 * k], 0.06, 'rgba(0,0,0,0.06)');
      break;
    }
    case 'tirol': {
      ell(hx, hy + 0.2, 0.4, 0.075, o.hatD);
      const a = P(hx - 0.24, hy + 0.2), b = P(hx - 0.19, hy + 0.5), m = P(hx - 0.02, hy + 0.42), c = P(hx + 0.15, hy + 0.49), d = P(hx + 0.22, hy + 0.2);
      ctx.fillStyle = o.hatC;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.quadraticCurveTo(m[0], m[1], c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fill();
      poly([[hx - 0.235, hy + 0.22], [hx + 0.215, hy + 0.22], [hx + 0.205, hy + 0.29], [hx - 0.225, hy + 0.29]], o.band);
      const sw = Math.sin(t * 2.2) * 0.02 + (walk ? Math.sin(t * 9) * 0.03 : 0);
      const f0 = P(hx - 0.2, hy + 0.27), f1 = P(hx - 0.44, hy + 0.48), f2 = P(hx - 0.36 + sw, hy + 0.8);
      ctx.strokeStyle = o.feather;
      ctx.lineWidth = W(0.055);
      ctx.beginPath(); ctx.moveTo(f0[0], f0[1]); ctx.quadraticCurveTo(f1[0], f1[1], f2[0], f2[1]); ctx.stroke();
      ctx.strokeStyle = '#9a9a92';
      ctx.lineWidth = W(0.015);
      ctx.stroke();
      break;
    }
    case 'flowers': {
      for (let i = 0; i < 9; i++) {
        const a = ((15 + i * 18.75) * Math.PI) / 180;
        const x = hx - 0.02 + Math.cos(a) * 0.31, y = hy + 0.04 + Math.sin(a) * 0.3;
        ell(x, y - 0.01, 0.06, 0.03, o.leaves, a + 0.6);
      }
      for (let i = 0; i < 8; i++) {
        const a = ((22 + i * 19) * Math.PI) / 180;
        const x = hx - 0.02 + Math.cos(a) * 0.31, y = hy + 0.05 + Math.sin(a) * 0.3;
        dot(P(x, y), 0.058, o.wreath[i % o.wreath.length]);
        dot(P(x, y), 0.02, '#ffcf3a');
      }
      break;
    }
    case 'panda': {
      dot(P(hx - 0.24, hy + 0.3), 0.1, o.ears);
      dot(P(hx + 0.15, hy + 0.35), 0.1, o.ears);
      dot(P(hx + 0.15, hy + 0.35), 0.045, '#4a4a52');
      break;
    }
    case 'beret': {
      ell(hx - 0.04, hy + 0.23, 0.33, 0.1, o.hatC, -0.12);
      ell(hx - 0.1, hy + 0.27, 0.22, 0.09, o.hatC, -0.12);
      dot(P(hx - 0.06, hy + 0.36), 0.03, o.hatC);
      break;
    }
    case 'wizard': {
      const sway = Math.sin(t * 1.8) * 0.04 + (walk ? Math.sin(t * 9) * 0.05 : 0) - sad * 0.1;
      const a = P(hx - 0.27, hy + 0.18), b = P(hx + 0.25, hy + 0.18), m1 = P(hx + 0.05, hy + 0.6), tip = P(hx - 0.42 + sway, hy + 1.0), m2 = P(hx - 0.3, hy + 0.55);
      ctx.fillStyle = o.hatC;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.quadraticCurveTo(m1[0], m1[1], tip[0], tip[1]); ctx.quadraticCurveTo(m2[0], m2[1], a[0], a[1]); ctx.fill();
      ell(hx - 0.01, hy + 0.18, 0.44, 0.08, o.hatD);
      star(ctx, P(hx - 0.05, hy + 0.4), 0.06 * k, o.star);
      star(ctx, P(hx - 0.22, hy + 0.62), 0.04 * k, o.star);
      dot(P(hx + 0.08, hy + 0.3), 0.025, o.star);
      dot(tip, 0.04, o.star);
      break;
    }
    case 'cowboy': {
      const a = P(hx - 0.55, hy + 0.27), m1 = P(hx, hy + 0.06), b = P(hx + 0.52, hy + 0.26), m2 = P(hx, hy + 0.19);
      ctx.fillStyle = o.hatD;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(m1[0], m1[1], b[0], b[1]); ctx.quadraticCurveTo(m2[0], m2[1], a[0], a[1]); ctx.fill();
      const c0 = P(hx - 0.25, hy + 0.16), c1 = P(hx - 0.23, hy + 0.47), cm = P(hx - 0.03, hy + 0.38), c2 = P(hx + 0.18, hy + 0.48), c3 = P(hx + 0.23, hy + 0.16);
      ctx.fillStyle = o.hatC;
      ctx.beginPath(); ctx.moveTo(c0[0], c0[1]); ctx.lineTo(c1[0], c1[1]); ctx.quadraticCurveTo(cm[0], cm[1], c2[0], c2[1]); ctx.lineTo(c3[0], c3[1]); ctx.closePath(); ctx.fill();
      poly([[hx - 0.245, hy + 0.19], [hx + 0.225, hy + 0.19], [hx + 0.22, hy + 0.25], [hx - 0.24, hy + 0.25]], o.band);
      break;
    }
    case 'safari': {
      ell(hx, hy + 0.17, 0.44, 0.075, o.hatD);
      ell(hx, hy + 0.18, 0.34, 0.33, o.hatC, 0, Math.PI, TAU);
      poly([[hx - 0.33, hy + 0.18], [hx + 0.33, hy + 0.18], [hx + 0.32, hy + 0.24], [hx - 0.32, hy + 0.24]], o.band);
      dot(P(hx, hy + 0.51), 0.035, o.hatD);
      break;
    }
    case 'headband': {
      const c = P(hx, hy);
      ctx.save();
      ctx.beginPath(); ctx.ellipse(c[0], c[1], 0.31 * k, 0.3 * k, 0, 0, TAU); ctx.clip();
      const p0 = P(hx - 0.4, hy + 0.2), p1 = P(hx + 0.4, hy + 0.11);
      ctx.fillStyle = o.band;
      ctx.fillRect(Math.min(p0[0], p1[0]), p0[1], Math.abs(p1[0] - p0[0]), p1[1] - p0[1]);
      ctx.restore();
      const wv = Math.sin(t * 6 * (walk ? 1.6 : 1)) * 0.03;
      seg([P(hx - 0.29, hy + 0.15), P(hx - 0.46, hy + 0.12 + wv), P(hx - 0.55, hy + 0.06 + wv * 1.5)], o.band, 0.05);
      seg([P(hx - 0.29, hy + 0.15), P(hx - 0.44, hy + 0.04 - wv), P(hx - 0.5, hy - 0.04 - wv)], o.band, 0.045);
      break;
    }
    case 'hardhat': {
      ell(hx, hy + 0.13, 0.34, 0.33, o.hatC, 0, Math.PI, TAU);
      ell(hx + 0.06, hy + 0.13, 0.42, 0.055, o.hatD);
      seg([P(hx - 0.02, hy + 0.15), P(hx - 0.02, hy + 0.46)], o.hatD, 0.04);
      const lp = P(hx + 0.29, hy + 0.24);
      const gl = ctx.createRadialGradient(lp[0], lp[1], 0, lp[0], lp[1], 0.4 * k);
      gl.addColorStop(0, 'rgba(255,246,190,0.55)');
      gl.addColorStop(1, 'rgba(255,246,190,0)');
      ctx.fillStyle = gl;
      ctx.fillRect(lp[0] - 0.4 * k, lp[1] - 0.4 * k, 0.8 * k, 0.8 * k);
      dot(lp, 0.06, '#5a5a5a');
      dot(lp, 0.042, '#fff6c8');
      break;
    }
    case 'ushanka': {
      ell(hx - 0.21, hy - 0.06, 0.1, 0.19, o.hatC);
      ell(hx - 0.22, hy - 0.16, 0.07, 0.07, o.fur);
      ell(hx, hy + 0.16, 0.36, 0.3, o.hatC, 0, Math.PI, TAU);
      const p0 = P(hx - 0.37, hy + 0.27), p1 = P(hx + 0.37, hy + 0.12);
      ctx.fillStyle = o.fur;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(Math.min(p0[0], p1[0]), p0[1], Math.abs(p1[0] - p0[0]), p1[1] - p0[1], 0.06 * k);
      else ctx.rect(Math.min(p0[0], p1[0]), p0[1], Math.abs(p1[0] - p0[0]), p1[1] - p0[1]);
      ctx.fill();
      for (const dx of [-0.25, -0.08, 0.1, 0.26]) dot(P(hx + dx, hy + 0.2), 0.03, 'rgba(0,0,0,0.05)');
      break;
    }
    case 'souwester': {
      poly([[hx - 0.12, hy + 0.2], [hx - 0.32, hy + 0.2], [hx - 0.54, hy - 0.05], [hx - 0.34, hy - 0.09]], o.hatD);
      ell(hx, hy + 0.16, 0.33, 0.31, o.hatC, 0, Math.PI, TAU);
      ell(hx + 0.18, hy + 0.15, 0.3, 0.05, o.hatD, 0.1);
      seg([P(hx - 0.08, hy + 0.17), P(hx + 0.12, hy - 0.26)], o.hatD, 0.02);
      break;
    }
    case 'captain': {
      poly([[hx - 0.28, hy + 0.18], [hx - 0.34, hy + 0.36], [hx + 0.3, hy + 0.41], [hx + 0.27, hy + 0.18]], o.hatC);
      poly([[hx - 0.28, hy + 0.18], [hx + 0.27, hy + 0.18], [hx + 0.275, hy + 0.25], [hx - 0.29, hy + 0.25]], o.visor);
      ell(hx + 0.3, hy + 0.18, 0.17, 0.045, o.visor, -0.1);
      dot(P(hx + 0.1, hy + 0.31), 0.045, o.badge);
      break;
    }
    case 'sunhat': {
      ell(hx, hy + 0.17, 0.56, 0.085, o.hatD);
      ell(hx, hy + 0.18, 0.29, 0.24, o.hatC, 0, Math.PI, TAU);
      poly([[hx - 0.29, hy + 0.18], [hx + 0.29, hy + 0.18], [hx + 0.285, hy + 0.24], [hx - 0.285, hy + 0.24]], o.band);
      break;
    }
  }
}

function brim(ctx, P, k, hx, hy, col) {
  const k0 = P(hx - 0.33, hy + 0.13), k1 = P(hx + 0.33, hy + 0.04);
  ctx.fillStyle = col;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(Math.min(k0[0], k1[0]), k0[1] - 0.02 * k, Math.abs(k1[0] - k0[0]), 0.11 * k, 0.05 * k);
  else ctx.rect(Math.min(k0[0], k1[0]), k0[1] - 0.02 * k, Math.abs(k1[0] - k0[0]), 0.11 * k);
  ctx.fill();
}

function drawParrot(ctx, g, x, y, t, mood, mt) {
  const { P, seg, dot, ell, poly } = g;
  const b = Math.sin(t * 2.4) * 0.015;
  const flapA = mood === 'happy' && mt < 1.2 ? Math.sin(mt * 22) * 0.5 : 0;
  seg([P(x - 0.06, y + 0.08 + b), P(x - 0.3, y - 0.05), P(x - 0.42, y - 0.2)], '#2f8fe0', 0.05);
  seg([P(x - 0.06, y + 0.06 + b), P(x - 0.28, y - 0.1), P(x - 0.36, y - 0.26)], '#e8443a', 0.04);
  ell(x, y + 0.13 + b, 0.11, 0.15, '#e8443a', -0.35);
  ell(x - 0.03, y + 0.12 + b, 0.075, 0.12, '#2f8fe0', -0.5 - flapA);
  ell(x - 0.04, y + 0.06 + b, 0.05, 0.06, '#f2c230', -0.5 - flapA);
  dot(P(x + 0.07, y + 0.27 + b), 0.08, '#e8443a');
  poly([[x + 0.13, y + 0.3 + b], [x + 0.21, y + 0.25 + b], [x + 0.13, y + 0.21 + b]], '#f4ead8');
  dot(P(x + 0.09, y + 0.29 + b), 0.025, '#ffffff');
  dot(P(x + 0.095, y + 0.29 + b), 0.013, '#1e2330');
  seg([P(x - 0.02, y + 0.0), P(x - 0.02, y - 0.03)], '#7a6a5a', 0.02);
  seg([P(x + 0.03, y + 0.0), P(x + 0.03, y - 0.03)], '#7a6a5a', 0.02);
}

function star(ctx, p, r, col) {
  ctx.fillStyle = col;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    const x = p[0] + Math.cos(a) * rr, y = p[1] + Math.sin(a) * rr;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

// Umziehen: eine kleine weiße Wolke mit Glitzer
export function drawPuff(ctx, cam, x, y, age) {
  const d = 0.9;
  if (age < 0 || age > d) return;
  const u = age / d;
  const k = cam.s * SC;
  const cx = cam.sx(x), cy = cam.sy(y + 0.85 * SC);
  ctx.save();
  ctx.globalAlpha = Math.min(1, (1 - u) * 1.6);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.3;
    const rr = (0.25 + u * 0.55) * k;
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.9, (0.36 - u * 0.15) * k, 0, TAU); ctx.fill();
  }
  ctx.beginPath(); ctx.arc(cx, cy, (0.5 - u * 0.3) * k, 0, TAU); ctx.fill();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const rr = (0.6 + u * 0.9) * k;
    star(ctx, [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr], 0.09 * k * (1 - u * 0.5), i % 2 ? '#ffd84a' : '#ff9ebb');
  }
  ctx.restore();
}

// Badeurlaub: der Schütze im Liegestuhl, mit Sonnenbrille und Kokosnuss
// opt: { drink: { col, level } statt Kokosnuss, sip (0..1 Schluck), sleep (Mund offen, Arm ruht) }
export function drawLounger(ctx, cam, x, y, t, face = 1, opt = {}) {
  const o = OUTFITS.beach;
  const k = cam.s * SC;
  const bx = cam.sx(x), by = cam.sy(y);
  const { P, seg, dot, ell, poly, arcPts } = kit(ctx, bx, by, k, face);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.beginPath(); ctx.ellipse(bx + 0.1 * k * face, by + 1, 0.95 * k, 0.07 * k, 0, 0, TAU); ctx.fill();
  // Gestell
  const wood = '#9a6a3e';
  seg([P(-0.75, 0), P(-0.45, 1.05)], wood, 0.06);
  seg([P(-0.1, 0), P(-0.3, 0.42)], wood, 0.06);
  seg([P(0.6, 0), P(0.75, 0.38)], wood, 0.06);
  seg([P(-0.5, 0.42), P(0.75, 0.42)], wood, 0.05);
  // Stoff mit Streifen
  const cloth = [[-0.52, 1.1], [-0.12, 0.36], [0.8, 0.46]];
  for (let i = 0; i < 2; i++) {
    const [a, b] = [cloth[i], cloth[i + 1]];
    for (let s = 0; s < 4; s++) {
      const u0 = s / 4, u1 = (s + 1) / 4;
      const q0 = [lerp(a[0], b[0], u0), lerp(a[1], b[1], u0)], q1 = [lerp(a[0], b[0], u1), lerp(a[1], b[1], u1)];
      seg([P(...q0), P(...q1)], s % 2 ? '#ffffff' : '#ff6a5a', 0.14);
    }
  }
  const br = Math.sin(t * 1.6) * 0.012;
  // Beine
  seg([P(0.0, 0.5), P(0.42, 0.62)], o.pants, 0.15);
  seg([P(0.42, 0.62), P(0.86, 0.58)], SKIN, 0.1);
  seg([P(-0.02, 0.48), P(0.4, 0.55)], o.pantsD, 0.14);
  seg([P(0.4, 0.55), P(0.84, 0.5)], SKIN, 0.1);
  const wig = Math.sin(t * 3) * 0.03;
  ell(0.9, 0.6 + wig, 0.07, 0.1, SKIN, 0.3);
  ell(0.88, 0.52 - wig, 0.07, 0.1, SKIN, 0.3);
  // Körper zurückgelehnt
  ctx.save();
  const bc = P(-0.2, 0.68 + br);
  ctx.translate(bc[0], bc[1]);
  ctx.rotate(0.95 * face);
  ctx.beginPath(); ctx.ellipse(0, 0, 0.27 * k, 0.33 * k, 0, 0, TAU);
  ctx.fillStyle = o.top; ctx.fill();
  ctx.clip();
  ctx.fillStyle = o.dots;
  for (const [dx, dy] of [[-0.1, -0.15], [0.12, -0.05], [-0.05, 0.12], [0.15, 0.18], [-0.18, 0.05]]) { ctx.beginPath(); ctx.arc(dx * k, dy * k, 0.035 * k, 0, TAU); ctx.fill(); }
  ctx.fillStyle = o.pants;
  ctx.fillRect(-0.4 * k, 0.2 * k, 0.8 * k, 0.3 * k);
  ctx.restore();
  // Arm hinter dem Kopf
  seg([P(-0.38, 0.88 + br), P(-0.7, 1.08 + br), P(-0.5, 1.25 + br)], o.topD, 0.09);
  // Kopf
  const hx = -0.5, hy = 1.12 + br;
  ell(hx, hy, 0.3, 0.29, SKIN);
  ell(hx + 0.08, hy + 0.13, 0.62, 0.09, o.hatD, -0.35);
  ell(hx - 0.02, hy + 0.2, 0.27, 0.21, o.hatC, -0.35, Math.PI, TAU);
  ell(hx + 0.1, hy + 0.02, 0.075, 0.06, '#1e2330', -0.2);
  ell(hx + 0.25, hy - 0.02, 0.075, 0.06, '#1e2330', -0.2);
  seg([P(hx + 0.16, hy + 0.0), P(hx + 0.19, hy - 0.01)], '#1e2330', 0.02);
  dot(P(hx + 0.32, hy - 0.1), 0.045, NOSE);
  ell(hx + 0.18, hy - 0.12, 0.05, 0.03, CHEEK);
  if (opt.sleep) {
    // schnarcht mit offenem Mund
    const o2 = 0.6 + 0.4 * Math.sin(t * 2.2);
    ell(hx + 0.18, hy - 0.16, 0.04, 0.035 * o2 + 0.01, '#7a2a2a');
  } else {
    ctx.fillStyle = '#7a2a2a';
    ctx.beginPath();
    arcPts(hx + 0.18, hy - 0.15, 0.07, 190, 350, 10).forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath(); ctx.fill();
  }
  // Arm mit Kokosnuss oder Cocktail, alle paar Sekunden ein Schluck
  const sip = opt.sleep ? 0 : opt.sip != null ? opt.sip : Math.max(0, Math.sin(t * 0.9) - 0.8) * 5;
  const hand = opt.sleep ? [0.2, 0.62 + br] : [lerp(0.15, -0.12, sip), lerp(0.92, 1.0, sip) + br];
  seg([P(-0.25, 0.8 + br), P(0.05, 0.72 + br), P(...hand)], o.top, 0.09);
  if (opt.sleep) {
    // nichts in der Hand
  } else if (opt.drink) {
    const p = P(hand[0] + 0.05, hand[1] + 0.02);
    drawGlass(ctx, p[0], p[1], k / SC, opt.drink.col, opt.drink.level, face, -sip * 0.5);
  } else {
    dot(P(hand[0] + 0.04, hand[1] + 0.06), 0.11, '#7a4e2c');
    dot(P(hand[0] + 0.02, hand[1] + 0.12), 0.06, '#f6f0e0');
    seg([P(hand[0] + 0.04, hand[1] + 0.1), P(hand[0] - 0.08, hand[1] + 0.32)], '#ff6a9a', 0.022);
    poly([[hand[0] + 0.1, hand[1] + 0.3], [hand[0] + 0.3, hand[1] + 0.28], [hand[0] + 0.2, hand[1] + 0.4]], '#ffd23f');
    seg([P(hand[0] + 0.2, hand[1] + 0.28), P(hand[0] + 0.14, hand[1] + 0.14)], '#9a6a3e', 0.015);
  }
  dot(P(...hand), 0.05, SKIN);
  ctx.restore();
}

// Cocktailglas: (x, y) = Griff unten am Glas in Pixeln, m = Pixel pro Meter, level 0..1, tilt in rad
export function drawGlass(ctx, x, y, m, col, level = 1, face = 1, tilt = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt * face);
  ctx.scale(face, 1);
  const w = 0.13 * m, h = 0.3 * m;
  // Strohhalm und Schirmchen hinter dem Glas
  ctx.strokeStyle = '#ff6a9a';
  ctx.lineWidth = Math.max(1, 0.025 * m);
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-w * 0.2, -h * 0.5); ctx.lineTo(-w * 0.75, -h * 1.25); ctx.lineTo(-w * 1.1, -h * 1.3); ctx.stroke();
  ctx.strokeStyle = '#9a6a3e';
  ctx.lineWidth = Math.max(1, 0.015 * m);
  ctx.beginPath(); ctx.moveTo(w * 0.3, -h * 0.7); ctx.lineTo(w * 0.7, -h * 1.25); ctx.stroke();
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.moveTo(w * 0.15, -h * 1.15); ctx.quadraticCurveTo(w * 0.75, -h * 1.6, w * 1.35, -h * 1.2); ctx.closePath(); ctx.fill();
  // Glas (leicht konisch) mit Füllung
  const top = -h, bot = 0;
  const glass = () => { ctx.beginPath(); ctx.moveTo(-w, top); ctx.lineTo(w, top); ctx.lineTo(w * 0.7, bot); ctx.lineTo(-w * 0.7, bot); ctx.closePath(); };
  glass();
  ctx.fillStyle = 'rgba(235,248,255,0.55)';
  ctx.fill();
  ctx.save();
  glass();
  ctx.clip();
  const lv = clamp(level, 0, 1);
  if (lv > 0.01) {
    const g = ctx.createLinearGradient(0, top, 0, bot);
    g.addColorStop(0, col[0]);
    g.addColorStop(1, col[1]);
    ctx.fillStyle = g;
    ctx.fillRect(-w * 1.2, bot - (bot - top) * 0.92 * lv, w * 2.4, (bot - top) * lv + 2);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(-w * 0.75, top + h * 0.12, w * 0.18, h * 0.7);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(1, 0.018 * m);
  glass();
  ctx.stroke();
  // Orangenscheibe am Rand
  ctx.fillStyle = '#ff9a2a';
  ctx.beginPath(); ctx.arc(w * 0.95, top + h * 0.05, w * 0.42, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
  ctx.restore();
}

function shadeHex(h, amt) {
  const s = h.replace('#', '');
  const n = parseInt(s.length === 3 ? s.split('').map((x) => x + x).join('') : s, 16);
  const f = (v) => Math.round(clamp(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt, 0, 255));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
