// Badeurlaub am Ende der Wanderung: kleine Spielereien am Strand.
// Cocktail bestellen, im Meer abkühlen, Musik und Tanz, Sandburg bauen, Wasserball, Nickerchen.
// Jede Spielerei ist eine Folge von Schritten { dur, enter, fn(u, st), end }.

import { clamp, lerp, smooth, easeOut } from './util.js';
import { drawArcher, drawLounger, drawGlass, SC } from './archer.js';
import { waterY } from './flat.js';
import { drawCrab } from './boats.js';

const TAU = Math.PI * 2;

// Symbole der Knopfleiste: eigene SVGs im flachen Stil des Spiels (keine Emojis)
const ICONS = {
  cocktail: `<svg viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="vi-c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc65a"/><stop offset="1" stop-color="#ff6a3d"/></linearGradient></defs>
    <path d="M19 17 L14 8" stroke="#9a6a3e" stroke-width="1.8" stroke-linecap="round"/><path d="M5 10 Q13 1 23 7 Z" fill="#ffd23f"/><path d="M10 7.5 L14 8 L17 4.5" stroke="#f5b82a" stroke-width="1.2" fill="none"/>
    <path d="M28 18 L33 5 L38 5" stroke="#ff6a9a" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M11 16 H37 L33 41 Q32.8 43 31 43 H17 Q15.2 43 15 41 Z" fill="#e9f6ff" stroke="#a9d3ea" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M12.7 22 H35.3 L32.6 40 H15.4 Z" fill="url(#vi-c)"/><rect x="16.2" y="24" width="2.4" height="13" rx="1.2" fill="#fff" opacity=".55"/>
    <circle cx="36.5" cy="16.5" r="5.5" fill="#ff9a2a"/><circle cx="36.5" cy="16.5" r="3.8" fill="#ffc46a"/><path d="M36.5 12.7 V20.3 M32.7 16.5 H40.3" stroke="#ff9a2a" stroke-width="1"/></svg>`,
  swim: `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="20" r="11" fill="none" stroke="#ff5a4a" stroke-width="7"/>
    <circle cx="24" cy="20" r="11" fill="none" stroke="#fff" stroke-width="7" stroke-dasharray="8.64 8.64" transform="rotate(22 24 20)"/>
    <path d="M2 30 Q8 25.5 14 30 T26 30 T38 30 T50 30 V47 H2 Z" fill="#3f9acb" opacity=".92"/><path d="M2 30 Q8 25.5 14 30 T26 30 T38 30 T50 30" fill="none" stroke="#d4f0fa" stroke-width="2.2"/>
    <path d="M6 39 Q12 35.5 18 39 T30 39 T42 39" fill="none" stroke="#7cc3e6" stroke-width="2" stroke-linecap="round"/></svg>`,
  music: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M13 21 V15 Q13 12.5 15.5 12.5 H28" stroke="#3a4250" stroke-width="2.5" stroke-linecap="round" fill="none"/>
    <rect x="5" y="21" width="34" height="21" rx="5" fill="#2ec4b6"/><rect x="5" y="21" width="34" height="5" rx="2.5" fill="#5ad6ca"/>
    <circle cx="14" cy="33" r="6" fill="#26303c"/><circle cx="14" cy="33" r="2.4" fill="#5a6474"/><circle cx="30" cy="33" r="6" fill="#26303c"/><circle cx="30" cy="33" r="2.4" fill="#5a6474"/>
    <rect x="19.5" y="23" width="5" height="2.6" rx="1" fill="#ffd23f"/>
    <circle cx="38" cy="13" r="3.3" fill="#e0487a"/><path d="M41 13 V3 Q44.5 5 46 8" stroke="#e0487a" stroke-width="2.2" stroke-linecap="round" fill="none"/>
    <circle cx="31" cy="8" r="2.4" fill="#2f8fd6"/><path d="M33.2 8 V1.5" stroke="#2f8fd6" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  castle: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 14 V3" stroke="#6e4626" stroke-width="1.8" stroke-linecap="round"/><path d="M24 3.5 L33 6.5 L24 9.5 Z" fill="#e0483e"/>
    <rect x="3" y="40" width="42" height="5" rx="2.5" fill="#d9b878"/>
    <path d="M6 41 V21 H8.5 V18 H11 V21 H13 V18 H15.5 V21 H17 V28 H19 V17 H20.5 V14 H23 V17 H25 V14 H27.5 V17 H29 V28 H31 V21 H32.5 V18 H35 V21 H37 V18 H39.5 V21 H42 V41 Z" fill="#e3c27e"/>
    <path d="M36.5 21 H42 V41 H36.5 Z M24.5 17 H29 V41 H24.5 Z" fill="#cfa964"/>
    <path d="M20 41 V35.5 A4 4 0 0 1 28 35.5 V41 Z" fill="#9a7a48"/><rect x="10" y="27" width="3" height="4" rx="1.5" fill="#9a7a48"/><rect x="35" y="27" width="3" height="4" rx="1.5" fill="#9a7a48"/><rect x="22.5" y="21" width="3" height="4" rx="1.5" fill="#9a7a48"/></svg>`,
  ball: `<svg viewBox="0 0 48 48" aria-hidden="true"><g transform="rotate(-15 24 24)">
    <path d="M24 24 L24 6 A18 18 0 0 1 39.59 15 Z" fill="#e0483e"/><path d="M24 24 L39.59 15 A18 18 0 0 1 39.59 33 Z" fill="#fff"/>
    <path d="M24 24 L39.59 33 A18 18 0 0 1 24 42 Z" fill="#2f8fd6"/><path d="M24 24 L24 42 A18 18 0 0 1 8.41 33 Z" fill="#fff"/>
    <path d="M24 24 L8.41 33 A18 18 0 0 1 8.41 15 Z" fill="#ffd23f"/><path d="M24 24 L8.41 15 A18 18 0 0 1 24 6 Z" fill="#fff"/></g>
    <circle cx="24" cy="24" r="18" fill="none" stroke="#1b2233" stroke-opacity=".12" stroke-width="1.2"/><circle cx="24" cy="24" r="4" fill="#fff"/>
    <ellipse cx="16" cy="14" rx="5" ry="2.6" fill="#fff" opacity=".45" transform="rotate(-35 16 14)"/></svg>`,
  nap: `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="21" cy="34" r="16" fill="#ffb870" opacity=".35"/><path d="M8 34 A13 13 0 0 1 34 34 Z" fill="#ff9a3a"/>
    <rect x="3" y="33.5" width="36" height="3" rx="1.5" fill="#f08a7a"/><rect x="9" y="39" width="24" height="2.6" rx="1.3" fill="#f4a98a"/><rect x="14" y="43.5" width="14" height="2.2" rx="1.1" fill="#f8c2a4"/>
    <path d="M30 6 H38 L30 14 H38" stroke="#5a6aa8" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M39.5 17 H45 L39.5 22.5 H45" stroke="#7a8ac0" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`,
  done: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M11 25 L20 34 L37 15" stroke="#fff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`,
};

export const ACTS = [
  { id: 'cocktail', label: 'Cocktail' },
  { id: 'swim', label: 'Abkühlen' },
  { id: 'music', label: 'Musik' },
  { id: 'castle', label: 'Sandburg' },
  { id: 'ball', label: 'Wasserball' },
  { id: 'nap', label: 'Nickerchen' },
];

// alkoholfrei, versteht sich
const DRINKS = [
  { name: 'Sonnen-Saft', col: ['#ffc65a', '#ff6a3d'] },
  { name: 'Erdbeer-Traum', col: ['#ffb0cc', '#e0487a'] },
  { name: 'Blaue Lagune', col: ['#8adcff', '#2f8fd6'] },
  { name: 'Kiwi-Kracher', col: ['#c4f07a', '#4cae4c'] },
  { name: 'Ananas-Shake', col: ['#fff09a', '#ffb02e'] },
];

const ARMS_DOWN = [[-0.16, 0.6], [0.18, 0.58]];

export class Vacation {
  constructor(j) {
    this.j = j;
    this.el = null;
    this.reset();
  }

  reset() {
    this.isOpen = false;
    this.act = null;
    this.actor = null;
    this.crab = null;
    this.glasses = [];
    this.drinkN = 0;
    this.castle = 0;
    this.castleShown = 0;
    this.flat = 0;
    this.shovelOut = false;
    this.ball = null;
    this.ballRest = null;
    this.sunset = 0;
    this.playing = false;
    this.parts = [];
    this.hide();
  }

  // ---------- Knopfleiste ----------
  build() {
    if (this.el) return;
    const el = document.createElement('div');
    el.id = 'vac';
    el.className = 'vac';
    el.hidden = true;
    el.innerHTML =
      ACTS.map((a, i) => `<button class="vac-b" data-act="${a.id}" title="${a.label} (Taste ${i + 1})"><span class="vi">${ICONS[a.id]}</span><span class="vl">${a.label}</span></button>`).join('') +
      `<button class="vac-b done" data-act="done" title="Fertig (Eingabetaste)"><span class="vi">${ICONS.done}</span><span class="vl">Fertig</span></button>`;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      this.j.app.sound.unlock();
      this.trigger(b.dataset.act);
    });
    // vor den Hinweisen einhängen, damit Pause- und Ergebnisbildschirm darüber liegen
    const ui = document.getElementById('ui');
    ui.insertBefore(el, document.getElementById('hint'));
    this.el = el;
  }

  open() {
    this.build();
    this.isOpen = true;
    this.el.hidden = false;
    document.getElementById('ui').classList.add('vac-on');
    this.syncButtons();
    if (!this.hinted) {
      this.hinted = true;
      this.j.app.hint('Urlaub! Tippe unten, was er am Strand machen soll.');
    }
  }

  hide() {
    this.isOpen = false;
    if (this.el) this.el.hidden = true;
    const ui = document.getElementById('ui');
    if (ui) ui.classList.remove('vac-on');
  }

  syncButtons() {
    if (!this.el) return;
    for (const b of this.el.querySelectorAll('.vac-b')) {
      const id = b.dataset.act;
      if (id === 'done') continue;
      b.disabled = !!this.act;
      b.classList.toggle('on', !!this.act && this.act.id === id);
      if (id === 'castle') b.querySelector('.vl').textContent = this.castle >= 5 ? 'Platt machen' : 'Sandburg';
    }
  }

  trigger(id) {
    const j = this.j, s = j.app.sound;
    if (id === 'done') {
      s.click();
      this.hide();
      j.over(true);
      return;
    }
    const make = this['do_' + id];
    if (this.act || !make) return;
    s.click();
    j.app.hint('');
    this.act = { id, T: 0, i: 0, st: 0, steps: make.call(this) };
    const s0 = this.act.steps[0];
    if (s0 && s0.enter) s0.enter();
    this.syncButtons();
  }

  // Tasten 1–6 und Eingabe
  key(e) {
    if (!this.isOpen || e.repeat) return false;
    const n = '123456'.indexOf(e.key);
    if (n >= 0) { this.trigger(ACTS[n].id); return true; }
    if (e.code === 'Enter') { this.trigger('done'); return true; }
    return false;
  }

  // ---------- Hilfen ----------
  get cx() { return this.j.chairX; }
  get T() { return this.j.terrain; }
  gy(x) { return this.T.floor(x); }
  crabHome() { return this.cx + 2.4 + Math.sin(this.j.time * 0.5) * 0.9; }
  crabX() { return this.crab && this.crab.x != null ? this.crab.x : this.crabHome(); }
  get castleX() { return this.cx + 4.8; }

  lounge(opt = {}) { this.actor = { type: 'lounge', opt }; }
  stand(x, face, o = {}) {
    this.actor = { type: 'stand', x, y: this.gy(x) + (o.dy || 0), face, arms: o.arms || ARMS_DOWN, walk: !!o.walk, wt: o.wt || 0, mood: o.mood || 'happy', moodT: o.moodT ?? 9, squat: o.squat || 0, held: o.held };
  }
  walkArms(wt) {
    const sw = Math.sin(wt * 9) * 0.09;
    return [[-0.16 - sw, 0.6], [0.18 + sw, 0.58]];
  }
  walk(x0, x1, speed = 4.5, o = {}) {
    const face = Math.sign(x1 - x0) || 1;
    return {
      dur: Math.max(0.05, Math.abs(x1 - x0) / speed),
      enter: o.enter,
      fn: (u, st) => {
        const x = lerp(x0, x1, u);
        this.stand(x, face, { walk: true, wt: st * 1.25, arms: this.walkArms(st * 1.25), held: o.held });
        if (o.each) o.each(x, st);
      },
    };
  }
  getUp(x, face = 1) {
    return { dur: 0.25, enter: () => this.j.app.sound.hop(), fn: (u) => this.stand(x, face, { dy: Math.sin(u * Math.PI) * 0.15, arms: [[-0.25, 1.0], [0.3, 1.05]] }) };
  }
  liedown() {
    return { dur: 0.2, enter: () => this.j.app.sound.hop(), fn: () => this.lounge() };
  }
  wait(dur, fn) { return { dur, fn: fn || (() => {}) }; }

  // Partikel in Weltkoordinaten
  add(p) { this.parts.push({ age: 0, vx: 0, vy: 0, g: 0, life: 1, size: 1, ...p }); }

  // ---------- Spielereien ----------
  do_cocktail() {
    const j = this.j, s = j.app.sound;
    const d = DRINKS[this.drinkN++ % DRINKS.length];
    const off = this.cx + 10;
    let c0 = this.crabX();
    // drei Schlucke, jeder trinkt ein Drittel
    const sipStep = (n) => ({
      dur: 0.95,
      enter: () => setTimeout(() => s.slurp(), 120),
      fn: (u) => {
        const sip = u < 0.7 ? Math.sin((u / 0.7) * Math.PI) : 0;
        const level = Math.max(0.04, 1 - n / 3 - 0.32 * clamp((u - 0.15) / 0.4, 0, 1));
        this.lounge({ drink: { col: d.col, level }, sip });
      },
    });
    return [
      { dur: 1.2, enter: () => { s.bell(); c0 = this.crabX(); }, fn: (u) => { this.lounge(); this.crab = { x: lerp(c0, off, u * u), fast: true }; } },
      this.wait(0.5, () => { this.lounge(); this.crab = { x: off }; }),
      { dur: 2.2, fn: (u) => { this.lounge(); this.crab = { x: lerp(off, this.cx + 1.05, easeOut(u)), carry: d.col }; } },
      {
        dur: 0.5,
        enter: () => {
          s.star(2);
          j.app.banner(d.name, 'Zum Wohl!', 1800);
          for (let i = 0; i < 6; i++) this.add({ kind: 'spark', x: this.cx + 0.3, y: this.gy(this.cx) + 1.4, vx: Math.cos(i) * 1.2, vy: Math.sin(i) * 1.2 + 0.6, life: 0.6 });
        },
        fn: () => { this.lounge({ drink: { col: d.col, level: 1 }, sip: 0 }); this.crab = { x: this.cx + 1.05 }; },
      },
      sipStep(0),
      sipStep(1),
      sipStep(2),
      {
        dur: 0.8,
        enter: () => { s.ahh(); this.add({ kind: 'heart', x: this.cx - 0.5, y: this.gy(this.cx) + 2.1, vy: 0.7, life: 1.2, size: 1.2 }); },
        fn: (u) => {
          this.lounge({ drink: { col: d.col, level: 0.04 }, sip: 0 });
          this.crab = { x: lerp(this.cx + 1.05, this.crabHome(), smooth(u)) };
        },
        end: () => {
          this.glasses.push(d.col);
          if (this.glasses.length > 7) this.glasses.shift();
          this.crab = null;
        },
      },
    ];
  }

  do_swim() {
    const j = this.j, s = j.app.sound;
    const bx = this.T.beachX;
    const x0 = this.cx + 0.2, shore = bx + 0.5, spot = bx - 2.8, wade = bx - 1.5;
    const dripping = (x, st) => {
      if (Math.random() < 0.5) this.add({ kind: 'drop', x: x + (Math.random() - 0.5) * 0.5, y: this.gy(x) + 0.6 + Math.random() * 1.2, vy: -0.5, g: -9, life: 0.5 });
    };
    return [
      this.getUp(x0, -1),
      this.walk(x0, shore, 5.5),
      {
        dur: 0.75,
        enter: () => s.hop(),
        fn: (u) => {
          const y0 = this.gy(shore);
          this.actor = { type: 'swim', noRing: true, x: lerp(shore, spot, u), y: lerp(y0, -0.84, u) + Math.sin(u * Math.PI) * 1.4, face: -1, arms: [[-0.2, 1.6], [0.25, 1.62]] };
        },
        end: () => {
          s.bigSplash();
          j.splashes.push({ x: spot, t: j.time });
          for (let i = 0; i < 14; i++) this.add({ kind: 'drop', x: spot + (Math.random() - 0.5) * 0.6, y: 0.1, vx: (Math.random() - 0.5) * 3, vy: 2.5 + Math.random() * 3, g: -9, life: 0.9 });
        },
      },
      {
        dur: 3.6,
        fn: (u, st) => {
          const x = spot - Math.sin(u * Math.PI) * 1.4;
          const p = st * 6;
          this.actor = { type: 'swim', x, y: -0.84 + Math.sin(st * 2.4) * 0.05, face: u < 0.5 ? -1 : 1, arms: [[-0.32, 0.95 + Math.sin(p) * 0.12], [0.36, 0.95 + Math.cos(p) * 0.12]] };
          if (Math.random() < 0.06) this.add({ kind: 'drop', x: x + (Math.random() - 0.5) * 0.9, y: 0.05, vx: (Math.random() - 0.5), vy: 1.6, g: -9, life: 0.5 });
        },
      },
      {
        dur: 1.0,
        fn: (u, st) => {
          const x = lerp(spot, wade, u);
          const p = st * 7;
          this.actor = { type: 'swim', x, y: -0.84 + Math.sin(st * 2.4) * 0.05, face: 1, arms: [[-0.32, 0.95 + Math.sin(p) * 0.12], [0.36, 0.95 + Math.cos(p) * 0.12]] };
        },
      },
      {
        dur: 0.9,
        fn: (u, st) => {
          const x = lerp(wade, shore, u);
          const wt = st * 1.1;
          this.actor = { type: 'swim', noRing: true, walk: true, wt, x, y: Math.max(this.gy(x), -0.84), face: 1, arms: this.walkArms(wt) };
        },
      },
      this.walk(shore, x0, 5, { each: dripping }),
      {
        dur: 0.9,
        enter: () => {
          s.shake();
          for (let i = 0; i < 22; i++) {
            const a = Math.random() * TAU;
            this.add({ kind: 'drop', x: x0, y: this.gy(x0) + 1.2, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3 + 1.5, g: -9, life: 0.7 });
          }
        },
        fn: (u, st) => this.stand(x0 + Math.sin(st * 45) * 0.05 * (1 - u), 1, { arms: [[-0.48, 1.0], [0.5, 1.02]] }),
      },
      this.liedown(),
    ];
  }

  do_music() {
    const j = this.j, s = j.app.sound;
    const x = this.cx + 0.55;
    let dur = 6.8;
    let lastNote = 0;
    const beat = 0.42;
    return [
      {
        dur: 0.3,
        enter: () => { dur = s.tune() || 6.8; this.playing = true; },
        fn: (u) => { this.stand(x, 1, { dy: Math.sin(u * Math.PI) * 0.15, arms: [[-0.25, 1.0], [0.3, 1.05]] }); this.crab = { x: lerp(this.crabX(), this.cx + 3.0, u) }; },
      },
      {
        get dur() { return Math.max(1, dur - 0.3); },
        fn: (u, st) => {
          const T = st + 0.3;
          const n = Math.floor(T / beat), ph = (T % beat) / beat;
          const bounce = Math.abs(Math.sin(ph * Math.PI)) * 0.14;
          const move = Math.floor(n / 8) % 2;
          let arms, face;
          if (move === 0) {
            // Arme abwechselnd hoch, Blick wechselt alle zwei Schläge
            face = n % 4 < 2 ? 1 : -1;
            const a = n % 2 ? 1 : 0;
            arms = [[-0.28, lerp(0.75, 1.62, a)], [0.32, lerp(1.62, 0.75, a)]];
          } else {
            // beide Arme oben, winken, Seitschritt
            face = 1;
            const w = Math.sin(T * 9) * 0.12;
            arms = [[-0.22 + w, 1.66], [0.28 + w, 1.68]];
          }
          const sx = move ? Math.sin(T * (Math.PI / beat) * 0.5) * 0.35 : 0;
          this.stand(x + sx, face, { dy: bounce, arms });
          this.crab = { x: this.cx + 3.0 + Math.sin(T * 3.7) * 0.25, dance: true, hop: Math.abs(Math.sin(ph * Math.PI)) * 0.12 };
          if (T - lastNote > 0.42) {
            lastNote = T;
            this.add({ kind: 'note', ch: Math.random() < 0.5 ? 1 : 2, col: ['#ff6a3d', '#2f8fd6', '#e0487a', '#4cae4c'][n % 4], x: this.cx + 2.15, y: this.gy(this.cx + 2.15) + 0.55, vx: (Math.random() - 0.3) * 0.7, vy: 1.0, life: 1.8, size: 0.9 + Math.random() * 0.5 });
          }
        },
        end: () => { this.playing = false; },
      },
      {
        dur: 0.5,
        fn: (u) => { this.stand(x, 1, { arms: [[-0.3, 1.6], [0.35, 1.62]], mood: 'happy', moodT: u * 0.3 }); this.crab = { x: lerp(this.cx + 3.0, this.crabHome(), smooth(u)) }; },
        end: () => { this.crab = null; },
      },
      this.liedown(),
    ];
  }

  do_castle() {
    const j = this.j, s = j.app.sound;
    const x0 = this.cx + 0.2, bx = this.castleX - 1.15;
    const shovel = (ctx, hx, hy, k, face) => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#2f8fd6';
      ctx.lineWidth = Math.max(1.5, 0.05 * k / SC);
      const m = k / SC;
      ctx.beginPath(); ctx.moveTo(hx - face * 0.05 * m, hy - 0.12 * m); ctx.lineTo(hx + face * 0.25 * m, hy + 0.3 * m); ctx.stroke();
      ctx.fillStyle = '#2f8fd6';
      ctx.beginPath(); ctx.ellipse(hx + face * 0.3 * m, hy + 0.38 * m, 0.1 * m, 0.14 * m, -0.6 * face, 0, TAU); ctx.fill();
      ctx.restore();
    };
    if (this.castle >= 5) {
      // fertige Burg: draufspringen und platt machen
      const top = this.gy(this.castleX) + 0.35;
      return [
        this.getUp(x0, 1),
        this.walk(x0, bx - 0.6, 4.5),
        {
          dur: 0.6,
          enter: () => s.hop(),
          fn: (u) => this.stand(lerp(bx - 0.6, this.castleX, u), 1, { dy: lerp(0, top - this.gy(this.castleX), u) + Math.sin(u * Math.PI) * 1.1, arms: [[-0.25, 1.6], [0.3, 1.62]] }),
          end: () => {
            s.thud();
            for (let i = 0; i < 24; i++) this.add({ kind: 'sand', x: this.castleX + (Math.random() - 0.5) * 1.4, y: this.gy(this.castleX) + Math.random() * 0.8, vx: (Math.random() - 0.5) * 4, vy: 1 + Math.random() * 3, g: -9, life: 0.8 });
          },
        },
        {
          dur: 0.9,
          fn: (u) => {
            this.flat = easeOut(clamp(u / 0.35, 0, 1));
            this.stand(this.castleX, 1, { dy: (1 - this.flat) * 0.3, mood: 'happy', moodT: u * 0.9, arms: [[-0.3, 1.6], [0.35, 1.62]] });
          },
          end: () => { this.castle = 0; this.castleShown = 0; this.flat = 0; this.syncButtons(); },
        },
        this.walk(this.castleX, x0, 4.5),
        this.liedown(),
      ];
    }
    const from = this.castle, to = this.castle + 1;
    const steps = [
      this.getUp(x0, 1),
      this.walk(x0, bx, 4.5, { enter: () => { this.shovelOut = true; }, held: shovel }),
      {
        dur: 1.8,
        enter: () => s.scrape(),
        fn: (u, st) => {
          const dig = Math.sin(st * 9);
          this.stand(bx, 1, { squat: 1, arms: [[-0.05, 0.5], [0.3 + dig * 0.08, 0.45 + dig * 0.12]], held: shovel, mood: 'idle' });
          this.castleShown = lerp(from, to, smooth(clamp(u * 1.15, 0, 1)));
          if (Math.random() < 0.3) this.add({ kind: 'sand', x: bx + 0.6, y: this.gy(bx) + 0.3, vx: 1 + Math.random() * 1.5, vy: 1.5 + Math.random() * 2, g: -9, life: 0.5 });
        },
        end: () => { this.castle = to; this.castleShown = to; this.syncButtons(); },
      },
    ];
    if (to === 5) {
      steps.push({
        dur: 1.4,
        enter: () => { s.fanfare(); j.app.banner('Die Burg ist fertig!', 'Nochmal tippen, dann wird sie platt gemacht.', 2600); },
        fn: (u) => this.stand(bx, 1, { mood: 'happy', moodT: u * 1.4, arms: [[-0.3, 1.6], [0.35, 1.62]], held: shovel }),
      });
    } else {
      steps.push(this.wait(0.3, () => this.stand(bx, 1, { held: shovel })));
    }
    steps.push(this.walk(bx, x0, 4.5, { held: shovel, enter: () => {} }));
    steps.push({ ...this.liedown(), end: () => { this.shovelOut = false; } });
    return steps;
  }

  do_ball() {
    const s = this.j.app.sound;
    const px = this.cx + 0.6, kx = this.cx + 3.3;
    const pY = () => this.gy(px) + 2.55;
    const kY = () => this.gy(kx) + 0.75;
    const R = 0.28;
    let c0 = this.crabX();
    const flight = (fromP, dur = 0.9, h = 1.6) => ({
      dur,
      enter: () => s.boing(fromP ? 1 : 1.3),
      fn: (u) => {
        const xa = fromP ? px + 0.2 : kx, ya = fromP ? pY() : kY();
        const xb = fromP ? kx : px + 0.2, yb = fromP ? kY() : pY();
        this.ball = { x: lerp(xa, xb, u), y: lerp(ya, yb, u) + 4 * h * u * (1 - u), rot: u * 5 };
        const hitP = fromP ? u < 0.25 : u > 0.8;
        this.stand(px, 1, { arms: hitP ? [[0.0, 1.75], [0.25, 1.78]] : [[-0.2, 1.0], [0.3, 1.1]], mood: 'happy' });
        const hitK = fromP ? u > 0.8 : u < 0.25;
        this.crab = { x: kx, hop: hitK ? 0.25 : 0, dance: hitK };
      },
    });
    const xe = this.cx - 2.3;
    return [
      {
        dur: 0.6,
        enter: () => { c0 = this.crabX(); this.ballRest = null; s.hop(); },
        fn: (u) => {
          this.stand(px, 1, { arms: [[0.0, 1.75], [0.25, 1.78]] });
          this.ball = { x: px + 0.2, y: pY(), rot: 0 };
          this.crab = { x: lerp(c0, kx, smooth(u)), fast: true };
        },
      },
      flight(true), flight(false), flight(true), flight(false), flight(true),
      {
        // die Krabbe haut ihn zu weit, über ihn drüber
        dur: 1.3,
        enter: () => s.boing(1.5),
        fn: (u) => {
          const yb = this.gy(xe) + R;
          this.ball = { x: lerp(kx, xe, u), y: lerp(kY(), yb, u) + 4 * 3.0 * u * (1 - u), rot: -u * 7 };
          this.stand(px, u > 0.35 ? -1 : 1, { arms: u > 0.3 && u < 0.6 ? [[0.1, 1.85], [0.3, 1.9]] : [[-0.2, 1.0], [0.3, 1.1]], mood: 'idle' });
          this.crab = { x: kx, hop: u < 0.2 ? 0.25 : 0 };
        },
        end: () => s.boing(0.6),
      },
      {
        dur: 0.8,
        fn: (u) => {
          const b = Math.abs(Math.sin(u * Math.PI * 2)) * (1 - u) * 0.5;
          this.ball = { x: xe - u * 0.9, y: this.gy(xe - u * 0.9) + R + b, rot: -7 - u * 4 };
          this.stand(px, -1, { mood: 'happy', moodT: 0.2 + u * 0.6, arms: [[-0.25, 1.2], [0.3, 1.25]] });
          this.crab = { x: kx, dance: true };
        },
        end: () => { this.ballRest = xe - 0.9; this.ball = null; },
      },
      {
        dur: 0.4,
        fn: (u) => { this.stand(px, 1); this.crab = { x: lerp(kx, this.crabHome(), smooth(u)) }; },
        end: () => { this.crab = null; },
      },
      this.liedown(),
    ];
  }

  do_nap() {
    const s = this.j.app.sound;
    let lastZ = 0, lastSnore = -9;
    return [
      {
        dur: 8.6,
        fn: (u, st) => {
          this.lounge({ sleep: true });
          this.sunset = smooth(clamp(st / 2.2, 0, 1)) * (1 - smooth(clamp((st - 6.2) / 2.2, 0, 1)));
          if (st - lastZ > 0.85 && st < 7.6) {
            lastZ = st;
            this.add({ kind: 'z', x: this.cx - 0.75, y: this.gy(this.cx) + 1.9, vx: 0.35, vy: 0.45, life: 2.2, size: 0.8 });
          }
          if (st - lastSnore > 2.3 && st < 7.4) { lastSnore = st; s.snore(); }
        },
        end: () => { this.sunset = 0; },
      },
      { dur: 0.6, enter: () => s.ahh(), fn: () => this.lounge() },
    ];
  }

  // ---------- Ablauf ----------
  update(dt) {
    const a = this.act;
    if (a) {
      a.T += dt;
      a.st += dt;
      let st = a.steps[a.i];
      while (st && a.st >= st.dur) {
        st.fn(1, st.dur);
        if (st.end) st.end();
        a.st -= st.dur;
        a.i++;
        st = a.steps[a.i];
        if (st && st.enter) st.enter();
      }
      if (st) st.fn(clamp(a.st / st.dur, 0, 1), a.st);
      else {
        this.act = null;
        this.actor = null;
        this.crab = null;
        this.ball = null;
        this.syncButtons();
      }
    }
    for (const p of this.parts) {
      p.age += dt;
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.parts = this.parts.filter((p) => p.age < p.life);
  }

  inChair() { return !this.actor || this.actor.type === 'lounge'; }

  beachOpts() {
    return { crab: { hidden: true }, castle: this.castleShown, castleX: this.castleX, flat: this.flat, shovelOut: this.shovelOut };
  }

  camXs(portrait = false) {
    // quer links etwas Meer zeigen; im Hochformat nur, wenn gebadet wird
    const out = portrait ? [] : [Math.max(this.T.beachX - 2.5, this.cx - 14)];
    if (this.act && this.act.id === 'swim') out.push(this.T.beachX - 7);
    if (this.ballRest != null || (this.act && this.act.id === 'ball')) out.push(this.cx - 3.6);
    return out;
  }

  // ---------- Zeichnen ----------
  // Dinge im Sand: Radio, leere Gläser, Ball, Glas auf der Krabbe
  drawProps(ctx, cam) {
    const k = cam.s, t = this.j.time;
    const at = (x) => [cam.sx(x), cam.sy(this.gy(x))];
    // Radio auf dem Handtuch
    {
      const [x, y] = at(this.cx + 2.15);
      const pulse = this.playing ? 1 + Math.abs(Math.sin(t * 15)) * 0.12 : 1;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#3a4250';
      ctx.lineWidth = Math.max(1, k * 0.03);
      ctx.beginPath(); ctx.moveTo(x + k * 0.22, y - k * 0.42); ctx.lineTo(x + k * 0.38, y - k * 0.82); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - k * 0.2, y - k * 0.42); ctx.quadraticCurveTo(x, y - k * 0.62, x + k * 0.2, y - k * 0.42); ctx.stroke();
      ctx.fillStyle = '#2ec4b6';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x - k * 0.36, y - k * 0.44, k * 0.72, k * 0.44, k * 0.08); else ctx.rect(x - k * 0.36, y - k * 0.44, k * 0.72, k * 0.44);
      ctx.fill();
      for (const dx of [-0.2, 0.2]) {
        ctx.fillStyle = '#26303c';
        ctx.beginPath(); ctx.arc(x + dx * k, y - k * 0.2, k * 0.12 * pulse, 0, TAU); ctx.fill();
        ctx.fillStyle = '#5a6474';
        ctx.beginPath(); ctx.arc(x + dx * k, y - k * 0.2, k * 0.05 * pulse, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = this.playing ? '#ffd23f' : '#c9f0ea';
      ctx.fillRect(x - k * 0.06, y - k * 0.38, k * 0.12, k * 0.06);
      ctx.restore();
    }
    // ausgetrunkene Gläser unter dem Schirm
    this.glasses.forEach((col, i) => {
      const [x, y] = at(this.cx - 1.3 - i * 0.32);
      drawGlass(ctx, x, y, k, col, 0.06, 1, 0);
    });
    // Krabbe (nach dem Radio, damit sie davor läuft), ggf. mit Glas auf dem Rücken
    {
      const c = this.crab || {};
      const [x, y] = at(this.crabX());
      drawCrab(ctx, x, y - (c.hop || 0) * k, k, t, c);
      if (c.carry) drawGlass(ctx, x, y - k * 0.36, k, c.carry, 1, 1, Math.sin(t * 12) * 0.05);
    }
    if (this.ballRest != null && !this.ball) this.drawBall(ctx, cam, this.ballRest, this.gy(this.ballRest) + 0.28, 0);
  }

  drawBall(ctx, cam, x, y, rot) {
    const k = cam.s, r = 0.28 * k;
    const sx = cam.sx(x), sy = cam.sy(y);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    const gy = cam.sy(this.gy(x));
    const hh = clamp(1 - (gy - sy) / (k * 4), 0.3, 1);
    ctx.beginPath(); ctx.ellipse(sx, gy + 1, r * hh, r * 0.25 * hh, 0, 0, TAU); ctx.fill();
    const cols = ['#e0483e', '#ffffff', '#2f8fd6', '#ffffff', '#ffd23f', '#ffffff'];
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = cols[i];
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.arc(sx, sy, r, rot + (i / 6) * TAU, rot + ((i + 1) / 6) * TAU); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(sx, sy, r * 0.22, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.ellipse(sx - r * 0.35, sy - r * 0.4, r * 0.3, r * 0.18, -0.6, 0, TAU); ctx.fill();
    ctx.restore();
  }

  drawActor(ctx, cam) {
    const j = this.j, A = this.actor;
    if (!A || A.type === 'lounge') {
      drawLounger(ctx, cam, this.cx, this.T.h(this.cx), j.time, 1, A ? A.opt : {});
      return;
    }
    if (A.type === 'swim') { this.drawSwimmer(ctx, cam, A); return; }
    drawArcher(ctx, cam, {
      x: A.x, y: A.y, face: A.face, ang: 0, draw: 0, walk: A.walk, t: A.walk ? A.wt : j.time,
      mood: A.mood, moodT: A.moodT, outfit: 'beach', noBow: true, arms: A.arms, squat: A.squat, held: A.held,
    });
  }

  drawSwimmer(ctx, cam, A) {
    const j = this.j, k = cam.s;
    const sx = cam.sx(A.x);
    const wy = waterY(cam, A.x, j.time);
    const rx = 0.6 * k, ry = 0.15 * k, th = Math.max(3, 0.17 * k);
    if (!A.noRing) {
      this.ring(ctx, sx, wy - 0.02 * k, rx, ry, th, Math.PI, TAU);
      // Wellenringe ums Schwimmen
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = Math.max(1, k * 0.03);
      for (const d of [0, 0.5]) {
        const ph = (j.time * 0.8 + d) % 1;
        ctx.globalAlpha = 1 - ph;
        ctx.beginPath(); ctx.ellipse(sx, wy + k * 0.04, rx * (1.1 + ph * 0.9), ry * (1.1 + ph * 0.9), 0, 0, TAU); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, cam.W, wy + 0.03 * k);
    ctx.clip();
    drawArcher(ctx, cam, {
      x: A.x, y: A.y, face: A.face, ang: 0, draw: 0, walk: !!A.walk, t: A.walk ? A.wt : j.time,
      mood: 'happy', moodT: 9, outfit: 'beach', noBow: true, arms: A.arms,
    });
    ctx.restore();
    if (!A.noRing) this.ring(ctx, sx, wy - 0.02 * k, rx, ry, th, 0, Math.PI);
  }

  ring(ctx, cx, cy, rx, ry, th, a0, a1) {
    ctx.save();
    ctx.lineWidth = th;
    const n = 6;
    for (let i = 0; i < n; i++) {
      ctx.strokeStyle = i % 2 ? '#ffffff' : '#ff5a4a';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, lerp(a0, a1, i / n), lerp(a0, a1, (i + 1) / n) + 0.01);
      ctx.stroke();
    }
    ctx.restore();
  }

  // über allem: Ball im Flug, Partikel
  drawTop(ctx, cam) {
    const k = cam.s;
    if (this.ball) this.drawBall(ctx, cam, this.ball.x, this.ball.y, this.ball.rot);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of this.parts) {
      const u = p.age / p.life;
      const x = cam.sx(p.x), y = cam.sy(p.y);
      const fade = clamp((1 - u) * 2.5, 0, 1);
      ctx.globalAlpha = fade;
      switch (p.kind) {
        case 'drop':
          ctx.fillStyle = '#bfe8ff';
          ctx.beginPath(); ctx.arc(x, y, Math.max(1.2, k * 0.045), 0, TAU); ctx.fill();
          break;
        case 'sand':
          ctx.fillStyle = '#d9b878';
          ctx.beginPath(); ctx.arc(x, y, Math.max(1.2, k * 0.05), 0, TAU); ctx.fill();
          break;
        case 'spark':
          ctx.fillStyle = '#ffd84a';
          ctx.beginPath(); ctx.arc(x, y, Math.max(1.5, k * 0.07 * (1 - u)), 0, TAU); ctx.fill();
          break;
        case 'note': {
          // Note gezeichnet (Kopf, Hals, Fähnchen bzw. Balken)
          const wob = Math.sin(p.age * 6) * k * 0.15;
          const r = k * 0.08 * p.size, nx = x + wob;
          ctx.fillStyle = p.col;
          ctx.strokeStyle = p.col;
          ctx.lineWidth = Math.max(1.5, r * 0.45);
          ctx.lineCap = 'round';
          const heads = p.ch === 2 ? [[0, 0], [r * 2.6, -r * 0.6]] : [[0, 0]];
          for (const [dx, dy] of heads) {
            ctx.beginPath(); ctx.ellipse(nx + dx, y + dy, r * 1.15, r * 0.85, -0.4, 0, TAU); ctx.fill();
            ctx.beginPath(); ctx.moveTo(nx + dx + r, y + dy); ctx.lineTo(nx + dx + r, y + dy - r * 4); ctx.stroke();
          }
          ctx.beginPath();
          if (p.ch === 2) { ctx.moveTo(nx + r, y - r * 4); ctx.lineTo(nx + r * 3.6, y - r * 4.6); }
          else { ctx.moveTo(nx + r, y - r * 4); ctx.quadraticCurveTo(nx + r * 2.6, y - r * 3.2, nx + r * 2.2, y - r * 1.8); }
          ctx.stroke();
          break;
        }
        case 'z': {
          const sz = k * (0.35 + u * 0.4) * p.size;
          ctx.font = `900 ${Math.round(sz)}px ui-rounded, system-ui, sans-serif`;
          ctx.lineWidth = Math.max(2, sz * 0.14);
          ctx.strokeStyle = 'rgba(40,50,80,0.55)';
          ctx.strokeText('Z', x, y);
          ctx.fillStyle = '#ffffff';
          ctx.fillText('Z', x, y);
          break;
        }
        case 'heart': {
          const r = k * 0.16 * p.size;
          ctx.fillStyle = '#ff5a8a';
          ctx.beginPath();
          ctx.moveTo(x, y + r * 1.1);
          ctx.bezierCurveTo(x - r * 2.2, y - r * 0.3, x - r * 0.9, y - r * 1.9, x, y - r * 0.7);
          ctx.bezierCurveTo(x + r * 0.9, y - r * 1.9, x + r * 2.2, y - r * 0.3, x, y + r * 1.1);
          ctx.fill();
          break;
        }
      }
    }
    ctx.restore();
  }
}
