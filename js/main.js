// Volltreffer – Hauptprogramm: Menüs, Wanderung (2D), Zahlenstrahl, Zielscheibe 3D, Spielschleife, Eingabe.

import { THEMES, STAGES, ARROWS_PER_STAGE, STAR_LIMITS } from './themes.js';
import { buildScene } from './scene.js';
import { Camera, renderWorld, drawBow, drawReticle, drawVignette, drawTarget, drawArrow3D } from './render.js';
import { Sound } from './audio.js';
import { clamp, lerp, easeInOut, easeOut } from './util.js';
import { MathMode, TRIP_CAPS, tripRoute, fmtNum } from './mathmode.js';
import { Journey } from './journey.js';
import { FLAT_THEMES, PLAIN_THEME, ROUTE, OLD_ORDER, LAND_ORDER, FINALE_THEME } from './flatthemes.js';
import { Cam2D, Terrain, WaterTerrain, drawWorld, drawArcher, Particles, vignette } from './flat.js';
import { drawBoat, drawWaterFront } from './boats.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#game');
const ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1, F0 = 800;

// ---------- Speicher ----------
const KEY = 'volltreffer.v1';
function defaults() {
  return {
    best: {},
    mathBest: {},
    settings: { sound: true, ambient: true, arrowCam: true, sens: 1, aimHelp: 'auto', lives: 'auto', ghost: 'auto' },
    math: { range: 100, dir: 'fwd', flow: 'aim', help: 'count', theme: 0, labels: 'half', target: 'estimate', goal: 8 },
    journey: { best: 0, reached: 0, far: 0, done: 0 },
    mathTrip: { reached: 0, cap: 1000, fin: {}, done: {}, best: 0 },
    v: 2,
  };
}
function load() {
  const d = defaults();
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s) {
      const r = { ...d, ...s, settings: { ...d.settings, ...s.settings }, math: { ...d.math, ...s.math }, journey: { ...d.journey, ...s.journey }, mathTrip: { ...d.mathTrip, ...s.mathTrip } };
      // ältere Speicherstände: Zielhilfe war ein Ein/Aus-Schalter
      if (typeof r.settings.aimHelp !== 'string') r.settings.aimHelp = r.settings.aimHelp ? 'on' : 'auto';
      // erste Fassung hatte 7 Landschaften in anderer Reihenfolge: auf die neue Route umrechnen
      if (!s.v) {
        const map = (i) => LAND_ORDER.indexOf(OLD_ORDER[i]);
        let reached = 0;
        for (let i = 0; i <= Math.min(r.journey.reached || 0, OLD_ORDER.length - 1); i++) reached = Math.max(reached, map(i));
        r.journey.reached = reached;
        if (r.math.theme >= 0 && OLD_ORDER[r.math.theme]) r.math.theme = map(r.math.theme);
        r.v = 2;
      }
      return r;
    }
  } catch (e) { /* privat/gesperrt */ }
  return d;
}
const store = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* ignorieren */ }
}

const sound = new Sound();
sound.on = store.settings.sound;
sound.ambOn = store.settings.ambient;

// ---------- UI-Helfer ----------
const screens = ['menu', 'journeys', 'levels', 'settings', 'mathtrip', 'mathsetup', 'pause', 'result'];
function showScreen(id) {
  for (const s of screens) $('#' + s).hidden = s !== id;
}
let popupTimer = 0;
function popup(main, sub = '', cls = '') {
  const el = $('#popup');
  el.className = 'popup ' + cls;
  el.innerHTML = `<div class="p-main">${main}</div>${sub ? `<div class="p-sub">${sub}</div>` : ''}`;
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(popupTimer);
  popupTimer = setTimeout(() => el.classList.remove('show'), 1500);
}
let bannerTimer = 0;
function banner(title, sub, ms = 2600) {
  const el = $('#banner');
  el.innerHTML = `<div class="b-title">${title}</div><div class="b-sub">${sub}</div>`;
  el.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.remove('show'), ms);
}
function hint(text) {
  const el = $('#hint');
  if (el.textContent !== text) el.textContent = text;
  el.classList.toggle('show', !!text);
}
const isTouch = matchMedia('(pointer: coarse)').matches;

// ---------- Größe ----------
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  if (W * H * DPR * DPR > 4.2e6) DPR = Math.sqrt(4.2e6 / (W * H));
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  F0 = Math.min(W * 0.9, H * 1.2);
}
window.addEventListener('resize', resize);
resize();
const Smin = () => Math.min(W, H);

// ---------- Partikel ----------
function makeParticles(theme, box) {
  const p = theme.particles;
  const arr = [];
  if (!p || p.type === 'none') return arr;
  for (let i = 0; i < p.n; i++) arr.push(spawnParticle(p, box, true));
  return arr;
}
function spawnParticle(p, box, init) {
  const r = Math.random;
  const o = {
    type: p.type,
    x: box.x + (r() - 0.5) * box.w,
    y: r() * box.h,
    z: box.z0 + r() * (box.z1 - box.z0),
    ph: r() * 6,
    rot: r() * 6,
    vr: (r() - 0.5) * 6,
    vx: (r() - 0.5) * 0.3,
    vy: 0,
    s: 0.03,
    c: p.colors ? p.colors[Math.floor(r() * p.colors.length)] : p.color,
  };
  const sc0 = box.scale || 1;
  switch (p.type) {
    case 'snow': o.s = 0.02 + r() * 0.02; o.vy = -0.7 - r() * 0.7; break;
    case 'leaf': o.s = 0.05 + r() * 0.03; o.vy = -0.5 - r() * 0.5; break;
    case 'petal': o.s = 0.03 + r() * 0.02; o.vy = -0.25 - r() * 0.35; break;
    case 'pollen': o.s = 0.012 + r() * 0.015; o.vy = (r() - 0.5) * 0.15; break;
    case 'dust': o.s = 0.02 + r() * 0.03; o.vy = (r() - 0.5) * 0.1; o.vx = 0.5; break;
  }
  o.s *= sc0;
  return o;
}
function updateParticles(parts, cam, wind, dt, box) {
  for (const p of parts) {
    p.ph += dt * 2;
    p.rot += p.vr * dt;
    p.x += (wind * 0.7 + p.vx) * dt;
    p.y += p.vy * dt + (p.type === 'leaf' || p.type === 'petal' ? Math.sin(p.ph * 1.3) * 0.35 * dt : 0);
    const rx = p.x - cam.x;
    if (rx < -box.w / 2) p.x += box.w;
    else if (rx > box.w / 2) p.x -= box.w;
    const rz = p.z - cam.z;
    const dz = box.z1 - box.z0;
    if (rz < box.z0) p.z += dz;
    else if (rz > box.z1) p.z -= dz;
    if (p.y < 0) p.y += box.h;
    else if (p.y > box.h) p.y -= box.h;
  }
}

// ---------- Klassischer Modus ----------
const KW = 0.55, V0 = 88, GRAV = 9.81;
const app = { mode: 'menu', paused: false };
const G = {
  state: 'idle',
  stageIdx: 0,
  stage: null,
  theme: null,
  scene: null,
  time: 0,
  stateT: 0,
  scores: [],
  total: 0,
  xCount: 0,
  aimYaw: 0,
  aimPitch: 0,
  zoom: 1,
  raise: 0,
  drawing: false,
  draw: 0,
  hold: 0,
  kick: 0,
  vib: 0,
  windBase: 0,
  wind: 0,
  arrow: null,
  target: null,
  groundArrows: [],
  cam: new Camera(),
  camA: new Camera(),
  camB: new Camera(),
  timeScale: 1,
  particles: [],
  keys: {},
  impact: null,
  pointerId: null,
  lastX: 0,
  lastY: 0,
};
const PBOX = { x: 0, w: 30, h: 8, z0: 0.6, z1: 30 };

function targetX(t) {
  const m = G.stage && G.stage.move;
  return m ? m.amp * Math.sin(t * m.spd) : 0;
}
function zoomAim() {
  if (!G.stage) return 2;
  const px = (F0 * 2 * G.target.R) / G.stage.d;
  return clamp((0.2 * Smin()) / px, 1.4, 7);
}
function sway(t) {
  const amp = G.drawing ? 0.0007 + 0.0026 * clamp((G.hold - 2.5) / 5, 0, 1) : 0.0013;
  return [
    amp * (Math.sin(t * 1.13) * 0.6 + Math.sin(t * 2.37 + 1.3) * 0.3 + Math.sin(t * 4.1 + 0.2) * 0.1),
    amp * (Math.sin(t * 0.91 + 0.5) * 0.55 + Math.sin(t * 1.77) * 0.3 + Math.sin(t * 3.3 + 2) * 0.15),
  ];
}
function setState(s) {
  G.state = s;
  G.stateT = 0;
}
function aimCam(cam) {
  const [sx, sy] = sway(G.time);
  cam.x = 0; cam.y = 1.6; cam.z = 0;
  cam.yaw = G.aimYaw + sx;
  cam.pitch = G.aimPitch + sy;
  cam.f = F0 * G.zoom;
}
function lerpCam(out, a, b, t) {
  out.x = lerp(a.x, b.x, t); out.y = lerp(a.y, b.y, t); out.z = lerp(a.z, b.z, t);
  out.yaw = lerp(a.yaw, b.yaw, t); out.pitch = lerp(a.pitch, b.pitch, t); out.f = lerp(a.f, b.f, t);
}
function lookAt(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  cam.yaw = Math.atan2(dx, dz);
  cam.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}

function startStage(i) {
  const st = STAGES[i];
  G.stageIdx = i;
  G.stage = st;
  G.theme = THEMES[st.t];
  G.scene = buildScene(G.theme, { mode: 'target', D: st.d, seed: 1000 + i * 7919 });
  G.target = { x: 0, z: st.d, R: st.r || 0.61, arrows: [] };
  G.groundArrows = [];
  G.scores = [];
  G.total = 0;
  G.xCount = 0;
  G.windBase = lerp(st.w[0], st.w[1], Math.random()) * (Math.random() < 0.5 ? -1 : 1);
  G.time = 0;
  G.timeScale = 1;
  G.arrow = null;
  G.particles = makeParticles(G.theme, PBOX);
  app.mode = 'classic';
  app.paused = false;
  showScreen(null);
  $('#jhud').hidden = true;
  $('#hud').hidden = false;
  $('#mhud').hidden = true;
  $('#mpanel').hidden = true;
  sound.ambient(G.theme.ambient);
  newArrow();
  G.zoom = 1;
  setState('intro');
  const stufe = (i % 3) + 1;
  banner(G.theme.name, `Stufe ${stufe} von 3 · ${st.d} m${st.move ? ' · bewegliche Scheibe' : ''}`);
  updateHud(true);
}

function newArrow() {
  const tx = targetX(G.time);
  const R = G.target.R;
  const a = Math.random() * Math.PI * 2, r = R * (0.9 + Math.random() * 0.9);
  const D = G.stage.d;
  G.aimYaw = Math.atan2(tx + Math.cos(a) * r, D);
  G.aimPitch = Math.atan2(1.3 + Math.sin(a) * r - 1.6, D);
  G.draw = 0;
  G.drawing = false;
  G.hold = 0;
  G.vib = 0;
  G.kick = 0;
  G.raise = 0;
  G.arrow = null;
}

function startDraw() {
  if (app.mode !== 'classic' || G.state !== 'aim' || G.drawing || app.paused) return;
  G.drawing = true;
  G.hold = 0;
  sound.drawStart();
}
function releaseDraw() {
  if (!G.drawing) return;
  G.drawing = false;
  if (G.draw < 0.18) {
    sound.drawStop();
    G.draw = 0;
    return;
  }
  shoot();
}

function shoot() {
  const [sx, sy] = sway(G.time);
  const yaw = G.aimYaw + sx, pitch = G.aimPitch + sy;
  const rx = Math.sin(yaw) * Math.cos(pitch), ry = Math.sin(pitch), rz = Math.cos(yaw) * Math.cos(pitch);
  const D = G.stage.d;
  const t = rz > 0.05 ? D / rz : 400;
  const Px = rx * t, Py = 1.6 + ry * t;
  const dH = Math.hypot(Px, D), h = Py - 1.6;
  const disc = V0 ** 4 - GRAV * (GRAV * dH * dH + 2 * h * V0 * V0);
  const th = disc >= 0 ? Math.atan((V0 * V0 - Math.sqrt(disc)) / (GRAV * dH)) : Math.PI / 4;
  const az = Math.atan2(Px, D);
  const p = clamp(G.draw, 0, 1);
  const speed = V0 * (0.4 + 0.6 * easeOut(p));
  G.arrow = {
    x: 0, y: 1.58, z: 0.3,
    vx: speed * Math.cos(th) * Math.sin(az),
    vy: speed * Math.sin(th),
    vz: speed * Math.cos(th) * Math.cos(az),
    t: 0,
  };
  G.draw = 0;
  G.vib = 1;
  G.kick = 1;
  G.timeScale = 1;
  sound.release();
  setTimeout(() => sound.whoosh(0.5), 60);
  G.camA.copyFrom(G.cam);
  setState('flight');
}

function stepArrow(a, h) {
  a.vx += KW * (G.wind - a.vx) * h;
  a.vy -= GRAV * h;
  const nx = a.x + a.vx * h, ny = a.y + a.vy * h, nz = a.z + a.vz * h;
  a.t += h;
  const D = G.stage.d;
  const tz = D - 0.02;
  const sp = Math.hypot(a.vx, a.vy, a.vz);
  const dir = [a.vx / sp, a.vy / sp, a.vz / sp];
  if (a.z < tz && nz >= tz) {
    const u = (tz - a.z) / (nz - a.z);
    const hx = a.x + (nx - a.x) * u, hy = a.y + (ny - a.y) * u;
    const tx = targetX(G.time);
    const lx = hx - tx, ly = hy - 1.3;
    const r = Math.hypot(lx, ly);
    const R = G.target.R;
    if (r <= R) {
      const score = clamp(10 - Math.floor(r / (R / 10)), 1, 10);
      G.target.arrows.push({ lx, ly, dx: dir[0], dy: dir[1], dz: dir[2] });
      return impact({ kind: 'target', score, X: r <= R * 0.05, x: hx, y: hy, z: tz, lx, ly });
    }
    if (Math.abs(lx) <= 0.72 && hy >= 0.58 && hy <= 2.0) {
      G.target.arrows.push({ lx, ly, dx: dir[0], dy: dir[1], dz: dir[2] });
      return impact({ kind: 'boss', score: 0, x: hx, y: hy, z: tz, lx, ly });
    }
  }
  if (ny <= 0) {
    const u = a.y / (a.y - ny);
    const gx = a.x + (nx - a.x) * u, gz = a.z + (nz - a.z) * u;
    G.groundArrows.push({ x: gx, y: 0.05, z: gz, dx: dir[0], dy: dir[1], dz: dir[2] });
    return impact({ kind: 'ground', score: 0, x: gx, y: 0, z: gz });
  }
  a.x = nx; a.y = ny; a.z = nz;
  if (a.z > D + 160 || a.t > 8 || Math.abs(a.x) > 200) return impact({ kind: 'lost', score: 0, x: a.x, y: a.y, z: a.z });
  return false;
}

function impact(info) {
  G.impact = info;
  G.arrow = null;
  G.scores.push(info.score);
  G.total += info.score;
  if (info.X) G.xCount++;
  G.camA.copyFrom(G.cam);
  // Ziel-Kamera für die Nahaufnahme
  const c = G.camB;
  if (info.kind === 'target' || info.kind === 'boss') {
    const tx = targetX(G.time);
    c.x = tx + info.lx * 0.5 + 0.5; c.y = 1.3 + info.ly * 0.4 + 0.2; c.z = G.stage.d - 2.4;
    lookAt(c, tx + info.lx * 0.7, 1.3 + info.ly * 0.7, G.stage.d);
    c.f = F0 * 1.05;
  } else if (info.kind === 'ground') {
    c.copyFrom(G.cam);
    const dz = info.z - c.z;
    if (dz > 4) { c.z = info.z - 4; c.x = lerp(c.x, info.x, 0.5); c.y = 1.4; }
    lookAt(c, info.x, 0.3, info.z);
  } else {
    c.copyFrom(G.cam);
  }
  if (!store.settings.arrowCam) {
    aimCam(G.camB);
    G.camA.copyFrom(G.camB);
  }
  setState('impact');
  G.timeScale = 1;
  const s = info.score;
  if (info.kind === 'target') {
    sound.hit(s);
    if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(s >= 9 ? 40 : 20);
    if (s === 10) popup(info.X ? 'X' : '10', 'Volltreffer!', 'gold');
    else if (s === 9) popup('9', 'Stark!', 'gold');
    else if (s >= 7) popup(String(s), 'Gut getroffen', 'red');
    else if (s >= 5) popup(String(s), '', 'blue');
    else popup(String(s), '', 'plain');
  } else if (info.kind === 'boss') {
    sound.hit(0);
    popup('0', 'Nur Stroh getroffen', 'plain');
  } else if (info.kind === 'ground') {
    sound.ground();
    popup('Daneben', 'Der Pfeil steckt im Boden', 'plain');
  } else {
    sound.miss();
    popup('Vorbei', 'Der Pfeil ist weggeflogen', 'plain');
  }
  updateHud(true);
}

function finishStage() {
  const i = G.stageIdx;
  const prev = store.best[i] || 0;
  if (G.total > prev) store.best[i] = G.total;
  save();
  const stars = STAR_LIMITS.filter((l) => G.total >= l).length;
  showResultClassic(stars, G.total > prev && prev > 0);
  setState('result');
  G.zoom = 1;
}

function classicUpdate(dt) {
  const ts = G.timeScale;
  G.time += dt * ts;
  G.stateT += dt;
  G.wind = G.windBase * (1 + 0.15 * Math.sin(G.time * 0.7) + 0.08 * Math.sin(G.time * 1.9 + 1));
  G.target.x = targetX(G.time);
  G.vib = Math.max(0, G.vib - dt * 3);
  G.kick = Math.max(0, G.kick - dt * 2.5);
  const cam = G.cam;

  switch (G.state) {
    case 'intro': {
      const t = easeInOut(clamp(G.stateT / 2.6, 0, 1));
      const a = G.camA;
      a.x = 0; a.y = 9; a.z = -22; a.f = F0;
      lookAt(a, 0, 1.3, G.stage.d);
      G.zoom = 1;
      aimCam(G.camB);
      lerpCam(cam, a, G.camB, t);
      if (G.stateT >= 2.6) setState('aim');
      break;
    }
    case 'aim': {
      if (G.drawing) {
        G.draw = Math.min(1, G.draw + dt / 0.55);
        G.hold += dt;
      } else {
        G.draw = Math.max(0, G.draw - dt * 3);
      }
      G.raise = clamp(G.raise + (G.drawing ? dt * 4 : -dt * 2.5), 0, 1);
      const zt = G.drawing ? zoomAim() : 1;
      G.zoom = lerp(G.zoom, zt, 1 - Math.exp(-dt * 6));
      const k = G.keys;
      const kx = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0);
      const ky = (k.ArrowUp || k.KeyW ? 1 : 0) - (k.ArrowDown || k.KeyS ? 1 : 0);
      if (kx || ky) {
        const sp = ((k.ShiftLeft || k.ShiftRight ? 0.05 : 0.17) / G.zoom) * store.settings.sens;
        G.aimYaw += kx * sp * dt;
        G.aimPitch += ky * sp * dt;
      }
      G.aimYaw = clamp(G.aimYaw, -0.6, 0.6);
      G.aimPitch = clamp(G.aimPitch, -0.35, 0.5);
      aimCam(cam);
      break;
    }
    case 'flight': {
      const a = G.arrow;
      const D = G.stage.d;
      if (a && a.z > D - 10 && a.z < D + 2 && store.settings.arrowCam) G.timeScale = lerp(G.timeScale, 0.22, 1 - Math.exp(-dt * 10));
      let left = dt * G.timeScale;
      const h = 1 / 480;
      while (left > 0 && G.state === 'flight') {
        const s = Math.min(h, left);
        if (stepArrow(G.arrow, s)) break;
        left -= s;
      }
      if (G.state !== 'flight') break;
      if (store.settings.arrowCam) {
        const sp = Math.hypot(a.vx, a.vy, a.vz);
        const dx = a.vx / sp, dy = a.vy / sp, dz = a.vz / sp;
        const b = G.camB;
        b.x = a.x - dx * 1.3 + 0.1;
        b.y = a.y - dy * 1.3 + 0.26;
        b.z = Math.min(a.z - dz * 1.3, D - 3.4);
        const near = b.z >= D - 3.41;
        const la = near ? 1 : 5;
        lookAt(b, a.x + dx * la, a.y + dy * la, a.z + dz * la);
        b.f = F0 * 1.08;
        const bl = easeInOut(clamp(a.t / 0.2, 0, 1));
        lerpCam(cam, G.camA, b, bl);
      } else {
        aimCam(cam);
        G.raise = Math.max(0, G.raise - dt * 1.5);
      }
      break;
    }
    case 'impact': {
      const dur = store.settings.arrowCam ? 1.7 : 1.1;
      const t = easeOut(clamp(G.stateT / 0.9, 0, 1));
      lerpCam(cam, G.camA, G.camB, t);
      G.timeScale = lerp(G.timeScale, 1, 1 - Math.exp(-dt * 4));
      if (G.stateT >= dur) {
        G.camA.copyFrom(cam);
        if (G.scores.length < ARROWS_PER_STAGE) newArrow();
        G.zoom = 1;
        setState('return');
      }
      break;
    }
    case 'return': {
      const dur = store.settings.arrowCam ? 0.8 : 0.35;
      const done = G.scores.length >= ARROWS_PER_STAGE;
      G.zoom = 1;
      aimCam(G.camB);
      lerpCam(cam, G.camA, G.camB, easeInOut(clamp(G.stateT / dur, 0, 1)));
      if (G.stateT >= dur) {
        if (done) finishStage();
        else setState('aim');
      }
      break;
    }
    case 'result': {
      G.raise = Math.max(0, G.raise - dt * 2);
      G.zoom = 1;
      aimCam(G.camB);
      G.camB.yaw += Math.sin(G.time * 0.1) * 0.05;
      lerpCam(cam, cam, G.camB, 1 - Math.exp(-dt * 2));
      break;
    }
  }
  updateParticles(G.particles, cam, G.wind, dt * G.timeScale, PBOX);
  updateHud(false);
}

function renderClassic() {
  const cam = G.cam;
  cam.cx = W / 2;
  cam.cy = H / 2;
  const dyn = [];
  const tg = G.target;
  const th = G.theme;
  dyn.push({ z: tg.z, draw: (c, cm) => drawTarget(c, cm, tg, th, G.time) });
  for (const ga of G.groundArrows) {
    dyn.push({ z: ga.z, draw: (c, cm) => drawArrow3D(c, cm, ga.x, ga.y, ga.z, ga.dx, ga.dy, ga.dz, th) });
  }
  const a = G.arrow;
  if (a) {
    const sp = Math.hypot(a.vx, a.vy, a.vz);
    dyn.push({ z: a.z, draw: (c, cm) => drawArrow3D(c, cm, a.x, a.y, a.z, a.vx / sp, a.vy / sp, a.vz / sp, th, { tip: true }) });
  }
  dyn.sort((p, q) => q.z - p.z);
  renderWorld(ctx, W, H, cam, { scene: G.scene, time: G.time, wind: G.wind, dyn, particles: G.particles });

  const atArcher = G.state === 'aim' || (G.state === 'flight' && !store.settings.arrowCam) || (G.state === 'impact' && !store.settings.arrowCam);
  const vig = G.state === 'aim' ? clamp((G.zoom - 1) / 2, 0, 1) * 0.9 : 0.25;
  drawVignette(ctx, W, H, vig);
  if (atArcher || (G.state === 'return' && G.stateT > 0.5)) {
    const fade = G.state === 'return' ? clamp((G.stateT - 0.5) / 0.3, 0, 1) : 1;
    ctx.globalAlpha = fade;
    drawBow(ctx, W, H, { raise: G.raise, draw: G.draw, vib: G.vib, kick: G.kick, arrow: G.state === 'aim', t: G.time });
    ctx.globalAlpha = 1;
  }
  if (G.state === 'aim') {
    drawReticle(ctx, W / 2, H / 2, Smin(), G.draw, G.draw >= 1, G.drawing ? 1 : 0.7);
    if (!G.drawing && G.scores.length === 0 && G.stateT > 0.6) {
      hint(isTouch ? 'Halten zum Spannen · Ziehen zum Zielen · Loslassen zum Schießen' : 'Maus oder Leertaste halten · Ziehen oder Pfeiltasten zum Zielen · Loslassen');
    } else hint('');
  } else hint('');
}

// ---------- HUD ----------
let hudCache = {};
function updateHud(force) {
  if (app.mode !== 'classic') return;
  const st = G.stage;
  const stageTxt = `${G.theme.name} · ${(G.stageIdx % 3) + 1}/3`;
  if (force || hudCache.stage !== stageTxt) { $('#hud-stage').textContent = stageTxt; hudCache.stage = stageTxt; }
  const distTxt = `${st.d} m${st.move ? ' · ↔' : ''}`;
  if (force || hudCache.dist !== distTxt) { $('#hud-dist').textContent = distTxt; hudCache.dist = distTxt; }
  if (force || hudCache.total !== G.total) { $('#hud-score').textContent = G.total; hudCache.total = G.total; }
  const arrowsKey = G.scores.join(',');
  if (force || hudCache.arrows !== arrowsKey) {
    let html = '';
    for (let i = 0; i < ARROWS_PER_STAGE; i++) {
      const s = G.scores[i];
      html += s === undefined ? `<span class="slot ${i === G.scores.length ? 'next' : ''}"></span>` : `<span class="slot done ${s >= 9 ? 'gold' : s >= 7 ? 'red' : s >= 5 ? 'blue' : s > 0 ? 'dark' : 'miss'}">${s}</span>`;
    }
    $('#hud-arrows').innerHTML = html;
    hudCache.arrows = arrowsKey;
  }
  const w = Math.round(G.wind * 10) / 10;
  const windTxt = `${Math.abs(w).toFixed(1).replace('.', ',')} m/s`;
  if (force || hudCache.wind !== windTxt) {
    $('#wind-val').textContent = windTxt;
    const arrow = $('#wind-arrow');
    arrow.style.transform = `scaleX(${w < 0 ? -1 : 1})`;
    arrow.style.opacity = Math.abs(w) < 0.05 ? 0.25 : 1;
    $('#hud-wind').style.setProperty('--wind', clamp(Math.abs(w) / 6, 0, 1));
    hudCache.wind = windTxt;
  }
}

// ---------- Ergebnis ----------
function drawFaceSummary(cv, hits, R) {
  const c = cv.getContext('2d');
  const s = cv.width;
  c.clearRect(0, 0, s, s);
  const cx = s / 2, cy = s / 2, rr = s * 0.46;
  const RING = ['#f4f1e8', '#f4f1e8', '#1f1f22', '#1f1f22', '#2f9fe0', '#2f9fe0', '#e5383b', '#e5383b', '#f7cf3a', '#f7cf3a'];
  for (let i = 0; i < 10; i++) {
    c.fillStyle = RING[i];
    c.beginPath(); c.arc(cx, cy, (rr * (10 - i)) / 10, 0, Math.PI * 2); c.fill();
    c.strokeStyle = i === 2 || i === 3 ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.3)';
    c.lineWidth = 1;
    c.stroke();
  }
  hits.forEach((h, i) => {
    const x = cx + (h.lx / R) * rr, y = cy - (h.ly / R) * rr;
    c.fillStyle = '#ffffff';
    c.strokeStyle = '#1b1b1f';
    c.lineWidth = 2;
    c.beginPath(); c.arc(x, y, s * 0.028, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#1b1b1f';
    c.font = `700 ${Math.round(s * 0.032)}px system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(i + 1), x, y + 0.5);
  });
}

function showResultClassic(stars, record) {
  const i = G.stageIdx;
  $('#r-title').textContent = `${G.theme.name} · Stufe ${(i % 3) + 1}`;
  $('#r-score').textContent = G.total;
  $('#r-max').textContent = `von ${ARROWS_PER_STAGE * 10}`;
  $('#r-detail').textContent = `${G.xCount ? `${G.xCount}× X · ` : ''}Bestwert ${store.best[i] || 0}${record ? ' · neuer Rekord!' : ''}`;
  const face = $('#r-face');
  face.hidden = false;
  drawFaceSummary(face, G.target.arrows, G.target.R);
  const starEls = $('#r-stars').children;
  for (let k = 0; k < 3; k++) {
    starEls[k].classList.remove('on');
    if (k < stars) setTimeout(() => { starEls[k].classList.add('on'); sound.star(k); }, 400 + k * 350);
  }
  $('#r-stars').hidden = false;
  const msg = stars === 0 ? `Für die nächste Stufe brauchst du ${STAR_LIMITS[0]} Punkte.` : i + 1 < STAGES.length ? 'Die nächste Stufe ist frei.' : 'Du hast die ganze Reise geschafft!';
  $('#r-msg').textContent = msg;
  const next = $('#r-next');
  next.hidden = !(stars > 0 && i + 1 < STAGES.length);
  next.textContent = 'Weiter';
  next.onclick = () => { sound.click(); startStage(i + 1); };
  $('#r-again').textContent = 'Nochmal';
  $('#r-again').onclick = () => { sound.click(); startStage(i); };
  $('#r-menu').onclick = () => { sound.click(); toMenu(); };
  showScreen('result');
}

// ---------- Menü ----------
// Hintergrund des Menüs: eine 2D-Landschaft, die langsam vorbeizieht
const menuView = { time: 0, cam: new Cam2D(), terrain: new Terrain(77, { ampFn: () => 2.2 }), theme: null, particles: new Particles(FLAT_THEMES[0]) };
function unlockedUpTo() {
  let u = 0;
  for (let i = 0; i < STAGES.length; i++) {
    if (i === 0 || (store.best[i - 1] || 0) >= STAR_LIMITS[0]) u = i;
    else break;
  }
  return u;
}
function setMenuScene(themeIdx) {
  const th = FLAT_THEMES[clamp(themeIdx, 0, FLAT_THEMES.length - 1)];
  if (menuView.theme === th) { sound.ambient(th.ambient); return; }
  menuView.theme = th;
  menuView.particles.set(th);
  sound.ambient(th.ambient);
}
function toMenu() {
  app.mode = 'menu';
  app.paused = false;
  $('#hud').hidden = true;
  $('#jhud').hidden = true;
  $('#mhud').hidden = true;
  $('#mpanel').hidden = true;
  journey.vac.hide();
  hint('');
  setMenuScene(store.journey.reached || 0);
  showScreen('menu');
}
function menuUpdate(dt) {
  menuView.time += dt;
  const c = menuView.cam;
  c.W = W;
  c.H = H;
  c.gy = 0.76;
  c.s = clamp(W / 40, 14, H / 11);
  const ox = c.x * c.s;
  c.x = 8 + menuView.time * 1.4;
  c.y = 0;
  menuView.particles.update(dt, W, H, 0.5, c.x * c.s - ox);
}
function renderMenu() {
  drawWorld(ctx, menuView.cam, { theme: menuView.theme, t: menuView.time, terrain: menuView.terrain, wind: 0.5 });
  menuView.particles.draw(ctx);
  vignette(ctx, W, H, 0.42);
}

// Landschaften der Wanderung
let jThumbs = false;
function buildJourneys() {
  const grid = $('#journey-grid');
  const reached = store.journey.reached || 0;
  if (!jThumbs) {
    grid.innerHTML = '';
    ROUTE.forEach((th, i) => {
      const card = document.createElement('div');
      card.className = 'lcard jcard' + (th.water ? ' water' : '');
      const go = th.water ? 'Ablegen' : 'Losgehen';
      card.innerHTML = `<canvas class="thumb" width="360" height="190"></canvas><div class="lc-body"><div class="lc-name">${i + 1}. ${th.name}</div><div class="lc-mood">${th.mood}</div><button class="btn small primary j-go" data-land="${i}">${go}</button><div class="j-lock">Erreichst du auf der Wanderung</div></div>`;
      grid.appendChild(card);
      const cv = card.querySelector('canvas');
      const tctx = cv.getContext('2d');
      const cam = new Cam2D();
      cam.W = 360; cam.H = 190; cam.s = 9; cam.gy = 0.74; cam.x = 22; cam.y = 0;
      let tr;
      if (th.water) {
        tr = new WaterTerrain();
        tr.beachX = 36;
      } else tr = new Terrain(1234 + i * 77, { ampFn: () => 2.2 });
      drawWorld(tctx, cam, { theme: th, t: 4, terrain: tr, wind: 0 });
      // Schütze im Outfit der Landschaft, etwas größer als im Spiel
      const fc = new Cam2D();
      fc.W = 360; fc.H = 190; fc.s = 30; fc.gy = 0.74; fc.x = 2.2; fc.y = th.water ? 0 : tr.h(15);
      if (th.water) {
        const raft = { x: 0, w: 1.4, deck: 0.3, type: 'floss' };
        drawBoat(tctx, fc, raft, 0);
        drawWaterFront(tctx, fc, [raft], th, 0);
      }
      drawArcher(tctx, fc, { x: 0, y: th.water ? 0.3 : tr.h(15), face: 1, ang: 0.45, draw: 0.5, t: 3, arrow: true, mood: 'idle', outfit: th.outfit });
    });
    jThumbs = true;
  }
  grid.querySelectorAll('.jcard').forEach((card, i) => {
    const locked = i > reached;
    card.classList.toggle('locked', locked);
    const b = card.querySelector('.j-go');
    b.hidden = locked;
    card.querySelector('.j-lock').hidden = !locked;
    b.onclick = () => { sound.unlock(); sound.click(); journey.start(i); };
  });
  const best = store.journey.best || 0;
  const done = store.journey.done || 0;
  $('#j-best').textContent = (best ? `Bestwert ${best}` : 'Noch kein Bestwert') + (done ? ` · ${done}× Badeurlaub` : '');
}

// Landschaften-Auswahl
let thumbsDone = false;
function buildLevels() {
  const grid = $('#level-grid');
  const u = unlockedUpTo();
  let totalStars = 0;
  if (!thumbsDone) {
    grid.innerHTML = '';
    THEMES.forEach((th, ti) => {
      const card = document.createElement('div');
      card.className = 'lcard';
      card.innerHTML = `<canvas class="thumb" width="360" height="190"></canvas><div class="lc-body"><div class="lc-name">${th.name}</div><div class="lc-mood">${th.mood}</div><div class="lc-stages"></div></div>`;
      grid.appendChild(card);
      const cv = card.querySelector('canvas');
      const tctx = cv.getContext('2d');
      const sc = buildScene(th, { mode: 'target', D: 40, seed: 42 + ti * 31 });
      const cam = new Camera();
      cam.x = 0; cam.y = 1.7; cam.z = 0; cam.yaw = 0; cam.pitch = 0.07; cam.f = 360 * 0.85; cam.cx = 180; cam.cy = 95;
      const tg = { x: 0, z: 40, R: 0.61, arrows: [] };
      renderWorld(tctx, 360, 190, cam, { scene: sc, time: 3, wind: 1, dyn: [{ z: 40, draw: (c2, cm) => drawTarget(c2, cm, tg, th, 0) }], particles: [] });
    });
    thumbsDone = true;
  }
  const cards = grid.querySelectorAll('.lcard');
  THEMES.forEach((th, ti) => {
    const box = cards[ti].querySelector('.lc-stages');
    let html = '';
    STAGES.forEach((st, si) => {
      if (st.t !== ti) return;
      const best = store.best[si] || 0;
      const stars = STAR_LIMITS.filter((l) => best >= l).length;
      totalStars += stars;
      const locked = si > u;
      html += `<button class="stage-btn ${locked ? 'locked' : ''}" data-stage="${si}" ${locked ? 'disabled' : ''}>
        <span class="sb-n">${(si % 3) + 1}</span>
        <span class="sb-d">${st.d} m${st.move ? ' ↔' : ''}</span>
        <span class="sb-s">${locked ? '<svg class="lock" viewBox="0 0 16 16" aria-label="gesperrt"><path d="M5 7.5V5.2a3 3 0 0 1 6 0v2.3" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/><rect x="3" y="7" width="10" height="8" rx="2.2" fill="currentColor"/></svg>' : '★'.repeat(stars) + '☆'.repeat(3 - stars)}</span>
      </button>`;
    });
    box.innerHTML = html;
    cards[ti].classList.toggle('locked', STAGES.findIndex((s) => s.t === ti) > u);
  });
  $('#total-stars').textContent = `★ ${totalStars} / ${STAGES.length * 3}`;
  grid.querySelectorAll('.stage-btn').forEach((b) => {
    b.onclick = () => { sound.click(); startStage(+b.dataset.stage); };
  });
}

// ---------- Einstellungen ----------
function bindToggle(id, key, fn) {
  const el = $(id);
  el.checked = !!store.settings[key];
  el.onchange = () => {
    store.settings[key] = el.checked;
    save();
    if (fn) fn(el.checked);
  };
}
bindToggle('#set-sound', 'sound', (v) => { sound.unlock(); sound.setOn(v); });
bindToggle('#set-ambient', 'ambient', (v) => sound.setAmbientOn(v));
bindToggle('#set-cam', 'arrowCam');
function bindSegs(id, key, opts, parse = (v) => v) {
  const box = $(id);
  box.innerHTML = opts.map(([v, l]) => `<button class="seg ${String(store.settings[key]) === String(v) ? 'on' : ''}" data-v="${v}">${l}</button>`).join('');
  box.querySelectorAll('.seg').forEach((b) => {
    b.onclick = (e) => {
      e.preventDefault();
      sound.click();
      store.settings[key] = parse(b.dataset.v);
      save();
      box.querySelectorAll('.seg').forEach((x) => x.classList.toggle('on', x === b));
    };
  });
}
const AUTO_ON_OFF = [['auto', 'Automatisch'], ['on', 'Immer'], ['off', 'Aus']];
bindSegs('#set-help', 'aimHelp', AUTO_ON_OFF);
bindSegs('#set-ghost', 'ghost', AUTO_ON_OFF);
bindSegs('#set-lives', 'lives', [['auto', 'Automatisch'], [0, 'Unbegrenzt'], [5, '5'], [3, '3']], (v) => (v === 'auto' ? 'auto' : +v));
const sens = $('#set-sens');
sens.value = store.settings.sens;
sens.oninput = () => { store.settings.sens = +sens.value; save(); };
// Zurücksetzen mit zweitem Tipp als Bestätigung (Bestätigungsfenster sind nicht überall erlaubt)
let resetArmed = null;
$('#set-reset').onclick = () => {
  const b = $('#set-reset');
  sound.click();
  if (!resetArmed) {
    b.textContent = 'Wirklich löschen?';
    b.classList.add('danger');
    resetArmed = setTimeout(() => { resetArmed = null; b.textContent = 'Zurücksetzen'; b.classList.remove('danger'); }, 3500);
    return;
  }
  clearTimeout(resetArmed);
  resetArmed = null;
  store.best = {};
  store.mathBest = {};
  store.journey = { best: 0, reached: 0, far: 0, done: 0 };
  store.mathTrip = { ...defaults().mathTrip, cap: store.mathTrip.cap };
  save();
  thumbsDone = false;
  b.textContent = 'Gelöscht';
  b.classList.remove('danger');
  setTimeout(() => { b.textContent = 'Zurücksetzen'; }, 1500);
};

// ---------- Rechenmodus ----------
const math = new MathMode({
  ctx, sound, store, save, popup, banner, hint,
  size: () => ({ W, H, F0 }),
  makeParticles, updateParticles,
  showScreen,
  toMenu,
  openTrip: () => openTrip(),
  openFree: () => { toMenu(); buildMathSetup(); showScreen('mathsetup'); },
  setMode: (m) => { app.mode = m; app.paused = false; },
});

// ---------- Wanderung ----------
const journey = new Journey({
  ctx, sound, store, save, popup, banner, hint,
  size: () => ({ W, H }),
  showScreen,
  toMenu,
  openJourneys: () => { toMenu(); buildJourneys(); showScreen('journeys'); },
  setMode: (m) => { app.mode = m; app.paused = false; },
});
// Nur zum Testen: ?debug in der Adresse macht die Spielobjekte in der Konsole erreichbar
if (location.search.includes('debug')) window.__vt = { journey, math, store };

// ---------- Zahlenstrahl-Reise ----------
function openTrip() { toMenu(); buildTrip(); showScreen('mathtrip'); }

// Vorschaubild einer Station: Landschaft, Schütze und ein kleiner Zahlenstrahl 0 … bis
function drawTripThumb(cv, st) {
  const tctx = cv.getContext('2d');
  const th = st.finale ? FINALE_THEME : FLAT_THEMES[st.land];
  const tr = new Terrain(1234 + (st.finale ? 13 : st.land) * 77, { ampFn: () => 1.2 });
  const cam = new Cam2D();
  cam.W = 360; cam.H = 190; cam.s = 14; cam.gy = 0.72; cam.x = 12.8; cam.y = tr.h(12.8);
  tctx.clearRect(0, 0, 360, 190);
  drawWorld(tctx, cam, { theme: th, t: 4, terrain: tr, wind: 0 });
  const xa = 1.6, xb = 23.8, R = st.range;
  const P = (x) => [cam.sx(x), cam.sy(tr.h(x) + 0.06)];
  // Linie
  tctx.lineCap = 'round';
  tctx.lineJoin = 'round';
  for (const [col, w] of [['rgba(255,255,255,0.8)', 5], ['#2b2f3a', 2.4]]) {
    tctx.strokeStyle = col;
    tctx.lineWidth = w;
    tctx.beginPath();
    for (let i = 0; i <= 40; i++) { const p = P(lerp(xa, xb, i / 40)); i ? tctx.lineTo(p[0], p[1]) : tctx.moveTo(p[0], p[1]); }
    tctx.stroke();
  }
  // Punkte und drei Zahlen
  for (let k = 0; k <= 10; k++) {
    const p = P(lerp(xa, xb, k / 10));
    tctx.fillStyle = '#ffffff';
    tctx.strokeStyle = '#2b2f3a';
    tctx.lineWidth = 1.4;
    tctx.beginPath(); tctx.arc(p[0], p[1], k % 5 ? 2.4 : 3.6, 0, Math.PI * 2); tctx.fill(); tctx.stroke();
  }
  tctx.font = '800 12px ui-rounded, system-ui, sans-serif';
  tctx.textAlign = 'center';
  tctx.textBaseline = 'middle';
  for (const k of [0, 5, 10]) {
    const p = P(lerp(xa, xb, k / 10));
    const txt = fmtNum((R * k) / 10);
    const w = tctx.measureText(txt).width + 10;
    tctx.fillStyle = 'rgba(255,252,244,0.95)';
    tctx.beginPath();
    if (tctx.roundRect) tctx.roundRect(p[0] - w / 2, p[1] + 9, w, 17, 8.5); else tctx.rect(p[0] - w / 2, p[1] + 9, w, 17);
    tctx.fill();
    tctx.fillStyle = '#2b2f3a';
    tctx.fillText(txt, p[0], p[1] + 18);
  }
  // Feuerwerk über dem Finale
  if (st.finale) {
    [[90, 40, '#ffd23f'], [190, 28, '#5ad1ff'], [285, 46, '#ff8ad8']].forEach(([x, y, c]) => {
      tctx.fillStyle = c;
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        tctx.globalAlpha = 0.9;
        tctx.beginPath(); tctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 20, 2, 0, Math.PI * 2); tctx.fill();
      }
      tctx.globalAlpha = 1;
    });
  }
  drawArcher(tctx, cam, { x: xa + 0.2, y: tr.h(xa + 0.2), face: 1, ang: 0.6, draw: 0.5, t: 3, arrow: true, mood: 'idle', outfit: th.outfit });
}

function buildTrip() {
  const t = store.mathTrip;
  if (!TRIP_CAPS.includes(t.cap)) t.cap = 1000;
  const capBox = $('#mt-cap');
  capBox.innerHTML = TRIP_CAPS.map((c) => `<button class="seg ${t.cap === c ? 'on' : ''}" data-v="${c}">bis ${c >= 1000000 ? '1 Million' : fmtNum(c)}</button>`).join('');
  capBox.querySelectorAll('.seg').forEach((b) => {
    b.onclick = () => { sound.click(); t.cap = +b.dataset.v; save(); buildTrip(); };
  });
  const route = tripRoute(t.cap);
  // offen: schon erreicht oder Einstieg in einen Zahlenraum; das Finale erst am Ende der Reise
  const open = (st) => (st.finale ? !!t.fin[t.cap] : st.idx <= (t.reached || 0) || st.entry);
  // weiter dort, wo man zuletzt war (die am weitesten erreichte Station)
  let cur = 0;
  route.forEach((st, pos) => { if (st.finale ? t.fin[t.cap] : st.idx <= (t.reached || 0)) cur = pos; });
  const grid = $('#mt-grid');
  grid.innerHTML = '';
  route.forEach((st, pos) => {
    const th = st.finale ? FINALE_THEME : FLAT_THEMES[st.land];
    const ok = open(st);
    const card = document.createElement('div');
    card.className = `lcard jcard mtcard${st.finale ? ' finale' : ''}${ok ? '' : ' locked'}${pos === cur && pos > 0 ? ' current' : ''}`;
    const name = st.finale ? 'Großes Finale' : `${pos + 1}. ${th.name}`;
    card.innerHTML = `<canvas class="thumb" width="360" height="190"></canvas><div class="lc-body"><div class="lc-name">${name}</div><span class="mt-range">bis ${st.range >= 1000000 ? '1 Million' : fmtNum(st.range)}</span><div class="lc-mood">${st.what}</div>${ok ? '<button class="btn small primary j-go">Los</button>' : `<div class="j-lock">${st.finale ? 'Am Ende der Reise' : 'Erreichst du auf der Reise'}</div>`}</div>`;
    grid.appendChild(card);
    drawTripThumb(card.querySelector('canvas'), st);
    const b = card.querySelector('.j-go');
    if (b) b.onclick = () => { sound.unlock(); sound.click(); math.startTrip(t.cap, pos); };
  });
  const go = $('#mt-go');
  go.textContent = cur > 0 ? `Weiter: ${route[cur].finale ? 'Großes Finale' : FLAT_THEMES[route[cur].land].name}` : 'Reise starten';
  go.onclick = () => { sound.unlock(); sound.click(); math.startTrip(t.cap, cur); };
  const done = t.done[t.cap] || 0;
  $('#mt-best').textContent = (t.best ? `Bestwert ${t.best}` : 'Noch kein Bestwert') + (done ? ` · ${done}× geschafft` : '');
}

function buildMathSetup() {
  const m = store.math;
  const groups = {
    range: [[10, 'bis 10'], [20, 'bis 20'], [100, 'bis 100'], [1000, 'bis 1000']],
    dir: [['fwd', 'Vorwärts (+)'], ['back', 'Rückwärts (−)'], ['mix', 'Gemischt']],
    labels: [['full', 'Voll beschriftet'], ['half', 'Halbleer'], ['empty', 'Leer']],
    target: [['estimate', 'Erst schätzen'], ['show', 'Ziel zeigen'], ['hidden', 'Nur die Zahl']],
    flow: [['aim', 'Nur zielen'], ['shoot', 'Treffen, dann Bogen nennen'], ['calc', 'Erst rechnen, dann schießen']],
    help: [['count', 'Weite zählt mit'], ['full', 'Ganze Flugbahn'], ['part', 'Anfang der Flugbahn'], ['off', 'Ohne Hilfe']],
    goal: [[5, '5 Ziele'], [8, '8 Ziele'], [12, '12 Ziele']],
    theme: [[-1, PLAIN_THEME.name], ...FLAT_THEMES.map((t, i) => [i, t.name])],
  };
  for (const [key, opts] of Object.entries(groups)) {
    const box = $(`#ms-${key}`);
    box.innerHTML = opts.map(([v, l]) => `<button class="seg ${String(m[key]) === String(v) ? 'on' : ''}" data-v="${v}">${l}</button>`).join('');
    box.querySelectorAll('.seg').forEach((b) => {
      b.onclick = () => {
        sound.click();
        const v = b.dataset.v;
        m[key] = key === 'range' || key === 'theme' || key === 'goal' ? +v : v;
        save();
        box.querySelectorAll('.seg').forEach((x) => x.classList.toggle('on', x === b));
        updateMathBest();
      };
    });
  }
  updateMathBest();
}
function updateMathBest() {
  const m = store.math;
  const key = `${m.range}-${m.dir}-${m.flow}-${m.labels}-${m.target}`;
  const b = store.mathBest[key];
  $('#ms-best').textContent = b ? `Bestwert mit diesen Einstellungen: ${b} Punkte` : '';
}

// ---------- Buttons ----------
$('#btn-play').onclick = () => { sound.unlock(); sound.click(); journey.start(0); };
$('#btn-lands').onclick = () => { sound.unlock(); sound.click(); buildJourneys(); showScreen('journeys'); };
$('#btn-levels').onclick = () => { sound.unlock(); sound.click(); buildLevels(); showScreen('levels'); };
$('#btn-settings').onclick = () => { sound.unlock(); sound.click(); showScreen('settings'); };
$('#btn-math').onclick = () => { sound.unlock(); sound.click(); buildTrip(); showScreen('mathtrip'); };
$('#ms-start').onclick = () => { sound.unlock(); sound.click(); math.start({ ...store.math }); };
document.querySelectorAll('.btn-back').forEach((b) => (b.onclick = () => { sound.click(); showScreen('menu'); }));
// Freies Üben gehört zur Reise: zurück dorthin
$('#mathsetup .btn-back').onclick = () => { sound.click(); buildTrip(); showScreen('mathtrip'); };
$('#mt-free').onclick = () => { sound.click(); buildMathSetup(); showScreen('mathsetup'); };

function pause() {
  if (app.mode === 'menu' || app.paused) return;
  if (app.mode === 'classic' && G.state === 'result') return;
  if (app.mode === 'math' && math.isOver()) return;
  if (app.mode === 'journey' && journey.isOver()) return;
  app.paused = true;
  G.drawing = false;
  math.cancelDraw();
  journey.cancelDraw();
  sound.drawStop();
  showScreen('pause');
}
function resume() {
  app.paused = false;
  showScreen(null);
}
$('#btn-pause').onclick = () => { sound.click(); pause(); };
$('#m-pause').onclick = () => { sound.click(); pause(); };
$('#j-pause').onclick = () => { sound.click(); pause(); };
$('#p-resume').onclick = () => { sound.click(); resume(); };
$('#p-restart').onclick = () => {
  sound.click();
  if (app.mode === 'classic') startStage(G.stageIdx);
  else if (app.mode === 'journey') journey.start(journey.startLand);
  else math.restart();
};
$('#p-menu').onclick = () => { sound.click(); toMenu(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// ---------- Eingabe ----------
function capture(e) {
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetische Ereignisse */ }
}
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  sound.unlock();
  if (app.paused) return;
  if (app.mode === 'journey') { journey.pointerDown(e); if (journey.wantsCapture()) capture(e); return; }
  if (app.mode === 'math') { math.pointerDown(e); if (math.wantsCapture()) capture(e); return; }
  if (app.mode !== 'classic') return;
  if (G.state === 'intro') { G.stateT = Math.max(G.stateT, 2.55); return; }
  if (G.state === 'impact') { G.stateT = Math.max(G.stateT, 5); return; }
  if (G.state === 'aim' && !G.drawing) {
    G.pointerId = e.pointerId;
    G.lastX = e.clientX;
    G.lastY = e.clientY;
    capture(e);
    startDraw();
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (app.mode === 'math') return math.pointerMove(e);
  if (app.mode !== 'classic' || !G.drawing || e.pointerId !== G.pointerId) return;
  const dx = e.clientX - G.lastX, dy = e.clientY - G.lastY;
  G.lastX = e.clientX;
  G.lastY = e.clientY;
  const k = (0.55 * store.settings.sens) / (F0 * G.zoom);
  G.aimYaw = clamp(G.aimYaw + dx * k, -0.6, 0.6);
  G.aimPitch = clamp(G.aimPitch - dy * k, -0.35, 0.5);
});
const up = (e) => {
  if (app.mode === 'journey') return journey.pointerUp(e);
  if (app.mode === 'math') return math.pointerUp(e);
  if (app.mode !== 'classic' || e.pointerId !== G.pointerId) return;
  G.pointerId = null;
  releaseDraw();
};
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox' && e.target.type !== 'range')) return;
  sound.unlock();
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (app.paused) resume(); else pause();
    return;
  }
  if (app.paused) {
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); resume(); }
    return;
  }
  if (app.mode === 'journey') {
    if (journey.isOver()) {
      if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) { e.preventDefault(); $('#r-next').click(); }
      return;
    }
    if (journey.key(e, true)) e.preventDefault();
    return;
  }
  if (app.mode === 'math') { if (math.key(e, true)) e.preventDefault(); return; }
  if (app.mode !== 'classic') return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  G.keys[e.code] = true;
  if (e.code === 'Space' && !e.repeat) {
    if (G.state === 'intro') G.stateT = Math.max(G.stateT, 2.55);
    else if (G.state === 'impact') G.stateT = Math.max(G.stateT, 5);
    else if (G.state === 'result') { const n = $('#r-next'); (n.hidden ? $('#r-again') : n).click(); }
    else startDraw();
  }
  if (e.code === 'Enter' && G.state === 'result') { const n = $('#r-next'); (n.hidden ? $('#r-again') : n).click(); }
});
window.addEventListener('keyup', (e) => {
  if (app.mode === 'journey') { journey.key(e, false); return; }
  if (app.mode === 'math') { math.key(e, false); return; }
  G.keys[e.code] = false;
  if (e.code === 'Space' && app.mode === 'classic') releaseDraw();
});
window.addEventListener('blur', () => { G.keys = {}; });

// ---------- Schleife ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (app.mode === 'classic') {
    if (!app.paused) classicUpdate(dt);
    renderClassic();
  } else if (app.mode === 'journey') {
    if (!app.paused) journey.update(dt);
    journey.render();
  } else if (app.mode === 'math') {
    if (!app.paused) math.update(dt);
    math.render();
  } else {
    menuUpdate(dt);
    renderMenu();
  }
}

toMenu();
requestAnimationFrame(frame);
// Zugriff für Tests in der Konsole
window.__vt = { G, app, math, journey, store, startStage, toMenu };

// ---------- Offline / Installation ----------
// (in eingebetteten Ansichten ohne Service Worker einfach überspringen)
try {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) { /* nicht erlaubt */ }
    });
  }
} catch (e) { /* nicht erlaubt */ }
