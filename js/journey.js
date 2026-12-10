// Wanderung – das Hauptspiel in der 2D-Seitenansicht.
// Ohne Drücken ruht der Bogen. Halten spannt die Sehne, dabei hebt sich der Bogen langsam
// vom tiefsten Punkt aus (und senkt sich wieder). Loslassen schießt. Weil jeder Schuss gleich
// beginnt, lässt sich der Rhythmus lernen, und der letzte Schuss taugt als Vergleich.
// Landet der Pfeil im roten Zielbereich, steckt dort eine Fahne, der Schütze wandert hin
// und schießt von dort aus weiter. Daneben kostet ein Herz.
//
// Schwierigkeit: Für jede Haltedauer wird der Landepunkt vorausberechnet. Ein Ziel wird so
// gelegt, dass das Zeitfenster, in dem Loslassen trifft, zur Stufe passt (am Anfang über eine
// halbe Sekunde, später gut eine Zehntelsekunde).
//
// Adaptiv: Treffer erhöhen die Stufe, Fehlschüsse senken sie. Die Stufe steuert Tempo und
// Ausschlag des Bogens, Breite des Zielbereichs, Zeitfenster, Wind und die Zielhilfe.
//
// Route: 13 Landschaften (der Schütze zieht sich jeweils passend um), danach die Floßfahrt:
// Ziel ist ein anderes Boot, nach dem Treffer fährt er hin, springt hinüber und fährt damit
// weiter. Nach dem letzten Boot ist der Strand das Ziel – dort wartet der Liegestuhl.
// Die ersten Boote fahren auf glattem Wasser, danach kommt Dünung auf: Floß und Zielboot
// schaukeln langsam, der Schütze kippt mit, und damit ändert sich der Winkel des Bogens.
// Dazu liegen die Boote etwas weiter weg. Wer mehrmals danebenschießt, bekommt ruhigeres Wasser.

import { FLAT_THEMES, ROUTE, WATER_THEME, SUNSET_THEME, TARGETS_PER_LAND, WATER_TARGETS } from './flatthemes.js';
import { Vacation } from './vacation.js';
import { Cam2D, Terrain, WaterTerrain, drawWorld, drawArrow, drawTrail, drawArcher, drawPuff, drawLounger, launchPoint, Particles, vignette } from './flat.js';
import { BOAT_TYPES, DECK, bobOf, calmBob, deckAt, drawBoat, drawWaterFront, drawWake, drawSplash, drawBeach } from './boats.js';
import { clamp, lerp, easeOut, easeInOut } from './util.js';

const $ = (s) => document.querySelector(s);
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

// Physik und Steuerung
export const GRAV = 16;             // Schwerkraft (m/s²), etwas kräftiger als echt: flottere Flüge
export const VMAX = 24;             // Abschussgeschwindigkeit bei voller Spannung (Reichweite gut 38 m)
export const ANG_MID = 44 * DEG;    // Zahlenstrahl: Mitte der Bogenbewegung
export const ANG_AMP = 36 * DEG;    // Zahlenstrahl: Ausschlag 8° (flach) bis 80° (steil)
export const DRAW_TIME = 1.0;       // Sekunden bis zur vollen Spannung
export const V_MIN = 0.35;          // Kraft bei sofortigem Loslassen (Anteil von VMAX)
const HEARTS = 5;    // Herzen nach der Übungsstrecke
const PRACTICE = 8;  // Ziele in der Übungsstrecke (Einstellung „Automatisch“: bis dahin kein Ausscheiden)
// Dünung auf dem Wasser je Ziel (Index = schon erreichte Boote): zwei Boote ruhig, dann wird es welliger
const SEA_STEPS = [0, 0, 0.45, 0.7, 0.85, 1, 1, 1];

export function tensionOf(hold) { return easeOut(clamp(hold / DRAW_TIME, 0, 1)); }
export function speedOf(tension) { return VMAX * lerp(V_MIN, 1, tension); }
// Winkel nach t Sekunden Halten: beginnt unten, hebt sich langsam und senkt sich wieder
export function sweepAngle(t, mid, amp, period) { return mid - amp * Math.cos((TAU * t) / period); }

export class Journey {
  constructor(app) {
    this.app = app;
    this.cam = new Cam2D();
    this.phase = 'off';
    this.particles = new Particles(FLAT_THEMES[0]);
    this.holding = false;
    this.vac = new Vacation(this);
  }
  isOver() { return this.phase === 'over'; }
  wantsCapture() { return this.holding; }
  cancelDraw() {
    if (this.holding) this.app.sound.drawStop();
    this.holding = false;
    this.hold = 0;
  }

  // ---------- Start ----------
  start(land = 0) {
    const a = this.app;
    land = clamp(land | 0, 0, ROUTE.length - 1);
    this.startLand = land;
    this.landIdx = land;
    this.theme = ROUTE[land];
    this.prevTheme = null;
    this.fade = 1;
    this.level = Math.min(land * 2, 10); // Schwierigkeitsstufe (passt sich an), späte Landschaften starten gemäßigt
    this.outfit = this.theme.outfit;
    this.puffAt = null;
    this.water = false;
    this.onLand = false;
    this.boat = null;
    this.tboat = null;
    this.splashes = [];
    this.steps = null;
    this.hopU = 0;
    this.walking = false;
    this.lounging = false;
    this.endShown = false;
    this.winSaved = false;
    this.vac.reset();
    this.chairX = null;
    this.curtain = 0;
    this.missStreak = 0;
    this.count = 0;
    this.score = 0;
    this.hits = 0;
    this.bulls = 0;
    this.streak = 0;
    const lives = a.store.settings.lives ?? 'auto';
    this.practice = lives === 'auto';
    this.maxH = this.practice || !(lives > 0) ? Infinity : lives;
    this.hearts = this.maxH;
    this.mood = 'idle';
    this.moodAt = 0;
    this.face = 1;
    this.ghost = null;
    this.nextGhost = null;
    this.ghostHinted = false;
    this.time = 0;
    this.phaseT = 0;
    const a0 = 1.8 + land * 0.35;
    this.terrain = new Terrain(1234 + land * 77, { ampFn: (x) => lerp(a0, 4.6, clamp(x / 520, 0, 1)) });
    this.ax = 0;
    this.ay = this.terrain.h(0);
    this.arrow = null;
    this.trail = null;
    this.lastTrail = null;
    this.stuck = [];
    this.flags = [];
    this.holding = false;
    this.hold = 0;
    this.vib = 0;
    this.wind = 0;
    this.period = 0;
    this.walkFast = false;
    if (this.theme.water) this.setupWater(0);
    this.particles.set(this.theme);
    this.makeTarget();
    this.ang = this.restAng();
    this.relAng = this.ang;
    this.cam.x = (this.ax + this.zone.x) / 2;
    this.cam.s = 0;
    a.setMode('journey');
    a.showScreen(null);
    $('#hud').hidden = true;
    $('#mhud').hidden = true;
    $('#mpanel').hidden = true;
    $('#jhud').hidden = false;
    a.sound.ambient(this.theme.ambient);
    a.banner(this.theme.name, this.theme.mood, 2200);
    this.phase = 'intro';
    this.updateHud(true);
  }

  // Floßfahrt: Wasser statt Gelände, der Schütze steht auf seinem Floß
  setupWater(x0) {
    this.water = true;
    this.onLand = false;
    this.landIdx = ROUTE.length - 1;
    this.theme = WATER_THEME;
    this.prevTheme = null;
    this.fade = 1;
    this.terrain = new WaterTerrain();
    this.boat = { x: x0, w: 1.9, deck: DECK.floss, type: 'floss' };
    this.terrain.boats.push(this.boat);
    this.tboat = null;
    this.seaGoal = 0;
    this.waveTold = false;
    this.ax = x0;
    this.ay = this.boat.deck;
    this.stuck = [];
    this.flags = [];
    this.waterHits = 0;
    this.boatSeq = 0;
    this.chairX = null;
    this.particles.set(this.theme);
    this.outfit = this.theme.outfit;
  }

  // Schwierigkeit aus der (adaptiven) Stufe
  diff() {
    const L = this.level;
    const u = (n) => clamp(L / n, 0, 1);
    return {
      mid: lerp(42, 44, u(24)) * DEG,
      amp: lerp(15, 36, u(24)) * DEG,     // Ausschlag des Bogens: anfangs klein und ruhig
      period: lerp(7, 3.2, u(30)),        // Sekunden für einmal hoch und wieder runter
      dMin: lerp(15, 12, u(16)),
      dMax: lerp(36, 38, u(20)),
      w: lerp(3.2, 1.25, u(36)),
      c: lerp(0.8, 0.4, u(36)),
      minWin: lerp(0.55, 0.13, u(24)),    // Zeitfenster (s), in dem Loslassen trifft
      maxWin: L < 5 ? 99 : lerp(1.4, 0.32, clamp((L - 5) / 22, 0, 1)),
      wind: L < 12 ? 0 : lerp(0.3, 1.6, clamp((L - 12) / 24, 0, 1)),
    };
  }

  // Ruhestellung des Bogens (tiefster Punkt der Bewegung), atmet ganz leicht
  restAng() { return (this.mid || 27 * DEG) - (this.amp || 15 * DEG) + Math.sin(this.time * 1.6) * 0.6 * DEG; }

  setMood(m) { this.mood = m; this.moodAt = this.time; }

  // Abschussgeschwindigkeit; power < 1 macht den Bogen schwächer (Zahlenstrahl: kurze Sprünge)
  vOf(ten) { return speedOf(ten) * (this.power || 1); }

  // Anteil der angedeuteten Flugbahn (0 = keine Hilfe)
  helpFrac() {
    const mode = this.app.store.settings.aimHelp;
    if (mode === 'off') return 0;
    if (mode === 'on') return 0.5;
    let f = lerp(0.5, 0, clamp((this.level - 1) / 9, 0, 1));
    if (this.missStreak >= 2) f = Math.max(f, 0.35);
    return f;
  }

  // Letzten Fehlschuss als Referenz zeigen? (Automatisch: am Anfang und nach mehreren Fehlschüssen)
  showGhost() {
    const mode = this.app.store.settings.ghost || 'auto';
    if (mode === 'off') return false;
    if (mode === 'on') return true;
    return this.level < 9 || this.missStreak >= 2;
  }

  // Flug simulieren: Landepunkt (x) bei Winkel und Geschwindigkeit, optional Flugspur
  // still: ohne Schaukeln rechnen (zum Ausmessen eines neuen Ziels)
  sim(ang, v, wind, trail, still) {
    const lp = this.launch(ang, still);
    let x = lp.x, y = lp.y;
    let vx = this.face * v * Math.cos(lp.a), vy = v * Math.sin(lp.a);
    const h = 1 / 120;
    if (trail) trail.push(x, y);
    for (let i = 0; i < 1400; i++) {
      vx += wind * h;
      vy -= GRAV * h;
      const nx = x + vx * h, ny = y + vy * h;
      const g1 = this.terrain.h(nx);
      if (ny <= g1) {
        const d0 = y - this.terrain.h(x), d1 = ny - g1;
        const u = d0 / (d0 - d1 || 1);
        const lx = x + (nx - x) * u;
        if (trail) trail.push(lx, y + (ny - y) * u);
        return lx;
      }
      x = nx;
      y = ny;
      if (trail && i % 2) trail.push(x, y);
    }
    return x;
  }

  // Landepunkt für jede Haltedauer (eine volle Bewegung plus Spannzeit, in 1/40 s)
  landingTable() {
    const dt = 1 / 40;
    const T = DRAW_TIME + this.period;
    const xs = [];
    for (let t = 0; t <= T + 1e-9; t += dt) {
      xs.push(this.sim(sweepAngle(t, this.mid, this.amp, this.period), this.vOf(tensionOf(t)), this.wind, null, true));
    }
    return { dt, xs };
  }

  // Längstes zusammenhängendes Zeitfenster (s), in dem Loslassen im Bereich zx ± w landet
  hitWindow(tab, zx, w) {
    let run = 0, best = 0;
    for (const x of tab.xs) {
      if (Math.abs(x - zx) <= w) { run++; if (run > best) best = run; } else run = 0;
    }
    return best * tab.dt;
  }

  makeTarget() {
    const D = this.diff();
    this.mid = D.mid;
    this.amp = D.amp;
    this.period = D.period;
    this.wind = D.wind ? (0.3 + Math.random() * 0.7) * D.wind * (Math.random() < 0.5 ? -1 : 1) : 0;
    if (this.water) return this.makeWaterTarget(D);
    const zx = this.pickX(D, (x) => Math.abs(this.terrain.slope(x)) <= 0.4, D.w);
    this.zone = { x: zx, w: D.w, c: D.c, born: this.time };
    this.updateHud(true);
  }

  // Zielpunkt so legen, dass das Trefferfenster zur Stufe passt
  pickX(D, okFn, w) {
    const tab = this.landingTable();
    const ok = [];
    let best = null, bestDist = Infinity;
    for (let d = D.dMin; d <= D.dMax; d += 0.5) {
      const x = this.ax + d;
      if (!okFn(x)) continue;
      const win = this.hitWindow(tab, x, w * 0.85);
      if (win >= D.minWin && win <= D.maxWin) ok.push(x);
      const dist = win < D.minWin ? D.minWin - win : win > D.maxWin ? win - D.maxWin : 0;
      if (dist < bestDist) { bestDist = dist; best = x; }
    }
    const zx = ok.length ? ok[Math.floor(Math.random() * ok.length)] + (Math.random() - 0.5) * 0.4 : best;
    return zx == null ? this.ax + 24 : zx;
  }

  // Auf dem Wasser: das nächste Boot – oder nach dem letzten Boot der Strand
  makeWaterTarget(D) {
    const T = this.terrain;
    const sea = SEA_STEPS[Math.min(this.waterHits, SEA_STEPS.length - 1)];
    this.seaGoal = sea;
    if (sea > 0 && !this.waveTold) {
      this.waveTold = true;
      this.app.banner('Wellen!', 'Jetzt schaukelt dein Boot – und der Bogen schaukelt mit.', 3000);
    }
    // bei Wellen liegen die Ziele etwas weiter weg
    if (sea > 0) D = { ...D, dMin: lerp(D.dMin, 23, sea), dMax: Math.max(D.dMax, 37) };
    if (this.waterHits >= WATER_TARGETS) {
      T.beachX = this.ax + this.boat.w + lerp(11, 16, sea);
      const w = D.w * 1.2;
      // Ziel nah am Ufer, damit der Liegestuhl nicht weit vom Wasser steht
      const zx = clamp(this.pickX(D, (x) => x - w > T.beachX + 1.5 && x + w < T.beachX + 10, w), T.beachX + 1.5 + w, T.beachX + 10 - w);
      this.zone = { x: zx, w, c: D.c * 1.2, born: this.time, beach: true };
      this.chairX = zx + w + 3.5;
      this.tboat = null;
    } else {
      const w = clamp(D.w, 1.25, 2.6);
      const zx = this.pickX(D, (x) => x - w > this.ax + this.boat.w + 1.2, w);
      const type = BOAT_TYPES[this.boatSeq % BOAT_TYPES.length];
      this.tboat = { x: zx, w, deck: DECK[type], type, born: this.time };
      this.boatSeq++;
      T.boats.push(this.tboat);
      this.zone = { x: zx, w, c: D.c, born: this.time };
    }
    this.updateHud(true);
  }

  // ---------- Eingabe ----------
  press() {
    if (this.phase === 'intro') { this.phaseT = 99; return; }
    if (this.phase === 'walk' || this.phase === 'sail' || this.phase === 'finale') { this.walkFast = true; return; }
    if (this.phase === 'landed' && this.phaseT > 0.3) { this.phaseT = 99; return; }
    if (this.phase !== 'aim' || this.holding) return;
    this.holding = true;
    this.hold = 0;
    this.app.sound.drawStart();
    this.app.hint('');
  }
  releasePress() {
    if (!this.holding) return;
    this.holding = false;
    this.shoot();
  }
  pointerDown(e) { this.pid = e.pointerId; this.press(); }
  pointerUp(e) { if (e.pointerId === this.pid) this.releasePress(); }
  key(e, down) {
    if (down && this.vac.key(e)) return true;
    if (e.code !== 'Space' && e.code !== 'Enter') return false;
    if (down && !e.repeat) this.press();
    else if (!down) this.releasePress();
    return true;
  }

  // Auf dem Wasser: Neigung (rad, gegen den Uhrzeigersinn) und Heben des Boots unter dem Schützen
  rollNow() {
    if (!this.water || this.onLand || !this.boat) return 0;
    return this.hopU ? this.hopRoll || 0 : this.boat.roll || 0;
  }
  bobNow() { return this.water && !this.onLand && !this.hopU && this.boat ? bobOf(this.boat, this.time) : 0; }

  // Wo und in welchem Winkel der Pfeil losfliegt. ang ist der Bogenwinkel gegenüber dem Körper;
  // kippt das Boot, kippt der Schütze mit (Drehung um die Füße).
  launch(ang, still) {
    const r = still ? 0 : this.rollNow();
    const y0 = this.ay + (still ? 0 : this.bobNow());
    const lp = launchPoint(this.ax, y0, this.face, ang);
    if (!r) return { x: lp.x, y: lp.y, a: ang };
    const dx = lp.x - this.ax, dy = lp.y - y0, c = Math.cos(r), s = Math.sin(r);
    return { x: this.ax + dx * c - dy * s, y: y0 + dx * s + dy * c, a: ang + r * this.face };
  }

  // Dünung nachführen: Stärke langsam anpassen, Boote heben, senken und neigen
  updateSea(dt) {
    const T = this.terrain;
    T.t = this.time;
    // Wellenhöhe passt sich der Stufe an: Bei langsamem Bogen wirkt das Kippen stärker, also
    // kleinere Wellen; geübte Schützen bekommen höhere (bis knapp 9° Neigung).
    // Nach mehreren Fehlschüssen wird das Wasser ruhiger, am Strand legt es sich ganz.
    const byLevel = lerp(0.75, 1.3, clamp((this.level - 8) / 16, 0, 1));
    const mercy = Math.max(0.55, 1 - 0.15 * Math.max(0, this.missStreak - 1));
    const goal = this.onLand ? 0 : (this.seaGoal || 0) * byLevel * mercy;
    const d = goal - T.sea;
    T.sea += Math.sign(d) * Math.min(Math.abs(d), dt * (d > 0 ? 0.2 : 0.35));
    for (const b of T.boats) {
      b.bob = calmBob(b, this.time) + T.swell(b.x);
      b.roll = T.sea > 0 ? Math.atan(T.swellSlope(b.x)) : 0;
    }
  }

  // Abschuss mit der aktuellen Spannung (Zahlenstrahl: eigener Abschuss)
  shoot() { this.fire(this.ang, this.aimV(), tensionOf(this.hold)); }

  // Geschwindigkeit, mit der der Pfeil jetzt losfliegen würde
  aimV() { return this.vOf(tensionOf(this.hold)); }
  // Wie weit die Sehne gezogen aussieht (0..1)
  drawFrac() { return this.holding ? tensionOf(this.hold) : 0; }
  aimHint() { return 'Gedrückt halten: Der Bogen spannt sich und hebt sich langsam. Loslassen schießt. (Leertaste geht auch)'; }

  fire(ang, v, ten) {
    const a = this.app;
    const lp = this.launch(ang);
    this.arrow = { x: lp.x, y: lp.y, vx: this.face * v * Math.cos(lp.a), vy: v * Math.sin(lp.a) };
    this.trail = [lp.x, lp.y];
    this.relAng = ang;
    this.relTension = ten;
    this.hold = 0;
    this.vib = 1;
    a.sound.release();
    setTimeout(() => a.sound.whoosh(0.6), 60);
    this.phase = 'flight';
    this.phaseT = 0;
  }

  land(x, y, dx, dy) {
    const a = this.app;
    const z = this.zone;
    const off = x - z.x;
    const inZone = Math.abs(off) <= z.w;
    const bull = Math.abs(off) <= z.c;
    const st = { x, y, dx, dy, hit: inZone };
    const T = this.terrain;
    const wet = this.water && !(T.deck(x) > -1) && T.floor(x) < 0.02;
    if (this.water && inZone && this.tboat) {
      const tb = this.tboat;
      st.boat = tb;
      st.bx = x - tb.x;
      st.by = y - deckAt(tb, x, this.time);
      st.r0 = tb.roll || 0;
    }
    if (wet) {
      st.sink = this.time;
      this.splashes.push({ x, t: this.time });
    }
    this.stuck.push(st);
    this.lastTrail = this.trail;
    this.arrow = null;
    this.trail = null;
    this.landX = x;
    if (inZone) {
      this.hits++;
      this.streak++;
      this.missStreak = 0;
      this.level += bull ? 1.5 : 1;
      this.flags.push(st.boat ? { x, born: this.time, boat: st.boat, bx: st.bx } : { x, born: this.time });
      this.setMood('happy');
      if (bull) {
        this.bulls++;
        this.score += 3;
        const refill = this.hearts < this.maxH;
        if (refill) this.hearts++;
        a.sound.hit(10);
        a.popup('Volltreffer!', refill ? '+3 · ein Herz zurück' : '+3', 'gold');
      } else {
        this.score += 1;
        a.sound.hit(8);
        a.popup('Treffer!', '+1', 'red');
      }
      this.result = 'hit';
    } else {
      this.streak = 0;
      if (isFinite(this.maxH)) this.hearts--;
      this.missStreak++;
      this.nextGhost = this.lastTrail;
      // Wer danebenschießt, bekommt es leichter: der Bogen hebt sich langsamer, ab dem 2. Fehlschuss größerer Zielbereich
      this.level = Math.max(0, this.level - 1.5);
      this.period = Math.max(this.period, this.diff().period);
      this.setMood('sad');
      let sub = !isFinite(this.hearts) ? 'Nochmal!' : this.hearts > 0 ? `noch ${this.hearts} ${this.hearts === 1 ? 'Herz' : 'Herzen'}` : 'keine Herzen mehr';
      if (this.missStreak === 2 && this.hearts > 0) {
        z.w *= 1.3;
        z.c *= 1.2;
        z.born = this.time;
        sub += ' · Zielbereich vergrößert';
      }
      if (wet) a.sound.splash(); else a.sound.ground();
      a.sound.miss();
      const what = (wet ? 'Platsch! ' : '') + (off * this.face < 0 ? 'Zu kurz' : 'Zu weit');
      a.popup(what, sub, 'plain');
      this.result = 'miss';
    }
    this.phase = 'landed';
    this.phaseT = 0;
    this.updateHud(true);
  }

  // ---------- Ablauf ----------
  update(dt) {
    const a = this.app;
    this.time += dt;
    this.phaseT += dt;
    this.vib = Math.max(0, this.vib - dt * 3);
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / 2.4);
      if (this.fade >= 1) this.prevTheme = null;
    }
    // Beim Halten hebt sich der Bogen, sonst ruht er unten
    if (this.holding) this.hold += dt;
    if (this.phase === 'aim' || this.phase === 'intro') {
      if (this.fixedAng != null) this.ang = lerp(this.ang, this.fixedAng + Math.sin(this.time * 1.6) * 0.4 * DEG, 1 - Math.exp(-dt * 7));
      else if (this.holding) this.ang = sweepAngle(this.hold, this.mid, this.amp, this.period);
      else this.ang = lerp(this.ang, this.restAng(), 1 - Math.exp(-dt * 7));
    }

    switch (this.phase) {
      case 'intro':
        if (this.phaseT > 1.4) { this.phase = 'aim'; this.phaseT = 0; }
        break;
      case 'aim':
        if (!this.holding && this.phaseT > 1.2 && this.count < 2 && !this.everShot) {
          a.hint(this.aimHint());
        }
        break;
      case 'flight': {
        this.everShot = true;
        let left = dt;
        const h = 1 / 240;
        while (left > 0 && this.arrow) {
          const s = Math.min(h, left);
          const ar = this.arrow;
          ar.vx += this.wind * s;
          ar.vy -= GRAV * s;
          const nx = ar.x + ar.vx * s, ny = ar.y + ar.vy * s;
          const g1 = this.terrain.h(nx);
          if (ny <= g1) {
            const d0 = ar.y - this.terrain.h(ar.x), d1 = ny - g1;
            const u = d0 / (d0 - d1 || 1);
            const lx = ar.x + (nx - ar.x) * u, ly = ar.y + (ny - ar.y) * u;
            const sp = Math.hypot(ar.vx, ar.vy);
            this.trail.push(lx, ly);
            this.land(lx, ly, ar.vx / sp, ar.vy / sp);
            break;
          }
          ar.x = nx;
          ar.y = ny;
          this.trail.push(nx, ny);
          left -= s;
        }
        if (this.arrow && this.phaseT > 12) this.land(this.arrow.x, this.terrain.h(this.arrow.x), 1, -1);
        break;
      }
      case 'sail':
        this.runSteps(dt);
        if (!this.steps.length) {
          if (this.zone.beach) this.startFinale();
          else this.arrive();
        }
        break;
      case 'toWater':
        if (!this.swapped && this.phaseT >= 0.7) {
          this.swapped = true;
          this.setupWater(this.ax);
          this.puffAt = this.time - 0.35;
          a.sound.ambient(this.theme.ambient);
          a.banner(this.theme.name, this.theme.mood, 2800);
          const st = a.store.journey;
          st.reached = Math.max(st.reached || 0, this.landIdx);
          a.save();
          this.makeTarget();
          this.cam.s = 0;
          this.updateHud(true);
        }
        this.curtain = this.phaseT < 0.7 ? this.phaseT / 0.7 : Math.max(0, 1 - (this.phaseT - 0.7) / 0.7);
        if (this.phaseT >= 1.4) { this.curtain = 0; this.phase = 'aim'; this.phaseT = 0; }
        break;
      case 'finale':
        if (!this.lounging) {
          this.runSteps(dt);
          if (!this.steps.length) {
            this.lounging = true;
            this.loungeAt = this.time;
            this.puffAt = this.time;
            this.outfit = 'beach';
            a.sound.poof();
            setTimeout(() => a.sound.fanfare(), 350);
            a.banner('Geschafft!', 'Badeurlaub am Meer – den hast du dir verdient.', 3400);
          }
        } else if (!this.endShown && this.time - this.loungeAt > 3.8) {
          // jetzt ist Urlaub: Knopfleiste mit den Spielereien
          this.endShown = true;
          this.vac.open();
        }
        break;
      case 'landed':
        if (this.result === 'hit' && this.phaseT > 0.75) this.startWalk();
        else if (this.result === 'miss' && this.phaseT > 1.3) {
          if (this.hearts <= 0) this.over();
          else {
            this.ghost = this.nextGhost;
            this.setMood('idle');
            this.phase = 'aim';
            this.phaseT = 0;
            if (this.ghost && this.showGhost() && !this.ghostHinted) {
              this.ghostHinted = true;
              a.hint('Die gestrichelte Linie zeigt deinen letzten Schuss.');
            }
          }
        }
        break;
      case 'walk': {
        const sp = (this.walkFast ? 30 : 18) * dt;
        const wd = Math.sign(this.walkTo - this.ax);
        this.ax += wd * sp;
        if ((this.walkTo - this.ax) * wd <= 1e-6) this.ax = this.walkTo;
        this.ay = this.terrain.h(this.ax);
        this.walkAnim += dt * (this.walkFast ? 2.2 : 1.5);
        // Pfeile auf dem Weg aufsammeln
        this.stuck = this.stuck.filter((s) => (s.x - this.ax) * this.face > 0.35);
        if (this.ax === this.walkTo) this.arrive();
        break;
      }
    }
    if (this.lounging) this.vac.update(dt);
    if (this.water) {
      for (const b of this.terrain.boats) if (b.drift) b.x -= dt * 0.45;
      this.updateSea(dt);
      this.stuck = this.stuck.filter((s) => !s.sink || this.time - s.sink < 1.2);
      this.splashes = this.splashes.filter((s) => this.time - s.t < 1.5);
    }
    this.updateCam(dt);
    const { W, H } = a.size();
    this.particles.update(dt, W, H, this.wind, this.camDx || 0);
  }

  // Schritte der Fahrt: fahren, aufs nächste Boot (oder an Land) springen, gehen
  runSteps(dt) {
    const st = this.steps[0];
    if (!st) return;
    if (st.type === 'sail') {
      const b = this.boat;
      const to = Math.max(st.to, b.x);
      b.x = Math.min(to, b.x + (this.walkFast ? 11 : 7) * dt);
      this.ax = b.x;
      this.ay = b.deck;
      if (b.x >= to - 1e-6) this.steps.shift();
    } else if (st.type === 'hop') {
      if (st.u == null) {
        st.u = 0;
        st.x0 = this.ax;
        st.from = this.boat;
        this.app.sound.hop();
      }
      st.u = Math.min(1, st.u + dt / 0.55);
      const e = easeInOut(st.u);
      // Absprung und Landung schaukeln mit (kein Ruck am Anfang und Ende)
      const y0 = deckAt(st.from, st.x0, this.time);
      const y1 = st.boat ? deckAt(st.boat, st.to, this.time) : this.terrain.floor(st.to);
      this.ax = lerp(st.x0, st.to, e);
      this.ay = lerp(y0, y1, e);
      this.hopU = st.u;
      this.hopRoll = lerp(st.from.roll || 0, st.boat ? st.boat.roll || 0 : 0, e);
      if (st.u >= 1) {
        this.hopU = 0;
        this.hopRoll = 0;
        this.ay = st.boat ? st.boat.deck : y1;
        this.boat.drift = true;
        if (st.boat) this.boat = st.boat;
        else this.onLand = true;
        this.steps.shift();
      }
    } else if (st.type === 'walk') {
      const sp = (this.walkFast ? 30 : 18) * dt;
      const wd = Math.sign(st.to - this.ax) || 1;
      this.ax += wd * Math.min(sp, Math.abs(st.to - this.ax));
      this.ay = this.terrain.h(this.ax);
      this.walking = true;
      this.walkAnim += dt * (this.walkFast ? 2.2 : 1.5);
      if (Math.abs(st.to - this.ax) < 1e-6) {
        this.walking = false;
        this.steps.shift();
      }
    }
  }

  startSail() {
    this.phase = 'sail';
    this.phaseT = 0;
    this.walkFast = false;
    this.walkAnim = 0;
    this.lastTrail = null;
    this.ghost = null;
    this.nextGhost = null;
    const b = this.boat, z = this.zone;
    if (z.beach) {
      const bx = this.terrain.beachX;
      this.steps = [
        { type: 'sail', to: bx - b.w - 0.15 },
        { type: 'hop', to: bx + 1.2 },
        { type: 'walk', to: Math.max(bx + 1.2, this.landX) },
      ];
    } else {
      const tb = this.tboat;
      this.steps = [
        { type: 'sail', to: tb.x - tb.w - b.w - 0.25 },
        { type: 'hop', to: tb.x, boat: tb },
      ];
    }
  }

  // Am Strand: zum Liegestuhl gehen, umziehen, hinlegen
  startFinale() {
    this.phase = 'finale';
    this.phaseT = 0;
    this.walkFast = false;
    this.setMood('happy');
    this.steps = [{ type: 'walk', to: this.chairX }];
    this.app.hint('');
  }

  startWalk() {
    if (this.water) return this.startSail();
    this.phase = 'walk';
    this.phaseT = 0;
    this.walkTo = this.landX;
    this.walkFast = false;
    this.walkAnim = 0;
    this.lastTrail = null;
    this.ghost = null;
    this.nextGhost = null;
  }

  arrive() {
    const a = this.app;
    this.count++;
    let toWater = false;
    if (this.water) {
      // auf dem neuen Boot: Pfeile und Fahne dort einsammeln, alte Boote weit hinten vergessen
      this.waterHits++;
      this.stuck = this.stuck.filter((s) => s.boat !== this.boat);
      this.flags = this.flags.filter((f) => f.boat !== this.boat && (f.boat ? f.boat.x : f.x) > this.ax - 60);
      this.terrain.boats = this.terrain.boats.filter((b) => b === this.boat || b.x > this.ax - 60);
    } else {
      this.flags = this.flags.filter((f) => f.x > this.ax - 40);
      if (this.count % TARGETS_PER_LAND === 0) {
        if (this.landIdx + 1 < FLAT_THEMES.length) {
          // neue Landschaft, neue Kleider
          this.landIdx++;
          this.prevTheme = this.theme;
          this.theme = ROUTE[this.landIdx];
          this.fade = 0;
          this.particles.set(this.theme);
          this.outfit = this.theme.outfit;
          this.puffAt = this.time;
          a.sound.poof();
          a.sound.ambient(this.theme.ambient);
          a.banner(this.theme.name, this.theme.mood, 2600);
          const st = a.store.journey;
          st.reached = Math.max(st.reached || 0, this.landIdx);
          a.save();
        } else toWater = true;
      }
    }
    this.setMood('idle');
    if (toWater) {
      // nach der letzten Landschaft: Überblendung aufs Floß
      this.phase = 'toWater';
      this.phaseT = 0;
      this.swapped = false;
    } else {
      this.makeTarget();
      this.phase = 'aim';
      this.phaseT = 0;
    }
    if (this.practice && this.count >= PRACTICE) {
      this.practice = false;
      this.maxH = HEARTS;
      this.hearts = HEARTS;
      this.updateHud(true);
      a.hint(`Übungsstrecke geschafft! Ab jetzt zählen ${HEARTS} Herzen – ein Volltreffer gibt eins zurück.`);
      setTimeout(() => { if (this.phase === 'aim' && !this.holding) a.hint(''); }, 5000);
    }
  }

  over(win = false) {
    this.phase = 'over';
    const a = this.app;
    const st = a.store.journey;
    const prev = st.best || 0;
    const rec = this.score > prev;
    if (rec) st.best = this.score;
    st.far = Math.max(st.far || 0, Math.round(this.ax));
    if (win && !this.winSaved) { st.done = (st.done || 0) + 1; this.winSaved = true; }
    this.vac.hide();
    a.save();
    a.hint('');
    $('#r-title').textContent = win ? 'Geschafft – Badeurlaub!' : 'Wanderung beendet';
    $('#r-score').textContent = this.score;
    $('#r-max').textContent = 'Punkte';
    $('#r-detail').textContent = `Ziele getroffen: ${this.hits} · Volltreffer: ${this.bulls} · Weg: ${Math.round(this.ax)} m`;
    $('#r-face').hidden = true;
    $('#r-stars').hidden = true;
    const recTxt = rec && prev > 0 ? 'Neuer Rekord!' : rec ? 'Dein erster Bestwert.' : `Bestwert: ${prev} Punkte`;
    $('#r-msg').textContent = win ? `Alle Landschaften, die Floßfahrt und jetzt Urlaub am Meer. ${recTxt}` : recTxt;
    if (win && this.vac.drinkN > 0) $('#r-detail').textContent += ` · Cocktails: ${this.vac.drinkN}`;
    const nx = $('#r-next');
    const ag = $('#r-again');
    nx.hidden = false;
    if (!win && this.landIdx > this.startLand) {
      // weiter ab der Landschaft, in der es geendet hat
      const from = this.landIdx;
      nx.textContent = `Weiter ab ${ROUTE[from].name}`;
      nx.onclick = () => { a.sound.click(); this.start(from); };
      ag.textContent = 'Von vorn';
      ag.onclick = () => { a.sound.click(); this.start(this.startLand); };
    } else if (win) {
      nx.textContent = 'Nochmal von vorn';
      nx.onclick = () => { a.sound.click(); this.start(0); };
      ag.textContent = 'Weiter Urlaub machen';
      ag.onclick = () => {
        a.sound.click();
        a.showScreen(null);
        this.phase = 'finale';
        this.vac.open();
      };
    } else {
      nx.textContent = win ? 'Nochmal von vorn' : 'Nochmal';
      nx.onclick = () => { a.sound.click(); this.start(win ? 0 : this.startLand); };
      ag.textContent = 'Landschaften';
      ag.onclick = () => { a.sound.click(); a.openJourneys(); };
    }
    $('#r-menu').onclick = () => { a.sound.click(); a.toMenu(); };
    a.sound.star(0);
    a.showScreen('result');
  }

  // ---------- Kamera ----------
  // Was die Kamera neben dem Schützen zeigen soll (Weltkoordinaten x)
  camFocus() { return [this.zone.x + this.face * (this.zone.w + 6)]; }
  camGy(W, H) { return W < H ? 0.7 : 0.66; }

  updateCam(dt) {
    const { W, H } = this.app.size();
    const cam = this.cam;
    cam.W = W;
    cam.H = H;
    const T0 = this.terrain;
    // auf dem Wasser ohne Schaukeln: das Bild soll ruhig bleiben, die Boote schaukeln darin
    const T = T0.hs ? { h: (x) => T0.hs(x) } : T0;
    const f = this.face;
    const ph = this.phase;
    const fin = ph === 'finale' || (ph === 'over' && this.lounging);
    const moving = ph === 'walk' || ph === 'sail' || fin;
    const xs = [this.ax - 5 * f];
    // am Strand: im Hochformat näher ran, quer mit Meer und Palmen
    if (fin) xs.push(...(W < H ? [this.chairX - 3.5, this.chairX + 6.8] : [this.chairX - 9, this.chairX + 8]), ...this.vac.camXs(W < H));
    else if (ph === 'walk') xs.push(this.ax + 24 * f, this.walkTo + 8 * f);
    else if (ph === 'sail') xs.push(this.ax + 18 * f, this.zone.x + (this.zone.w + 6) * f);
    else xs.push(...this.camFocus());
    let top = this.ay + (fin ? 5.5 : 3);
    if (this.arrow) {
      xs.push(this.arrow.x + 5 * f);
      top = Math.max(top, this.arrow.y + 1.5);
    }
    if ((this.phase === 'landed' || this.phase === 'landedTask') && this.landX != null) xs.push(this.landX + 5 * f);
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    if (this.zone && !moving) top = Math.max(top, T.h(this.zone.x) + 3);
    const yRef = fin ? T.h(this.chairX) : moving ? T.h(this.ax) : (T.h(this.ax) + T.h(this.zone.x)) / 2;
    cam.gy = this.camGy(W, H);
    let s = W / (x1 - x0);
    s = Math.min(s, (cam.gy * H - 70) / Math.max(4, top - yRef));
    s = Math.min(s, H / 9);
    // tiefe Täler sichtbar halten
    let low = yRef;
    for (let x = x0; x <= x1; x += 1.5) low = Math.min(low, T.h(x));
    s = Math.min(s, ((1 - cam.gy) * H - 16) / Math.max(1, yRef - low));
    s = Math.max(s, 6);
    const cx = (x0 + x1) / 2;
    const k = cam.s === 0 ? 1 : 1 - Math.exp(-dt * (this.arrow ? 2.2 : 3));
    const oldPx = cam.x * cam.s;
    if (cam.s === 0) { cam.s = s; cam.x = cx; cam.y = yRef; }
    cam.x = lerp(cam.x, cx, k);
    cam.y = lerp(cam.y, yRef, k);
    cam.s = lerp(cam.s, s, k);
    this.camDx = cam.x * cam.s - oldPx;
  }

  // ---------- HUD ----------
  updateHud(force) {
    const name = this.theme.name;
    const m = `${Math.max(0, Math.round(this.ax))} m`;
    const info = this.lounging ? `Urlaub am Meer · ${m}` : !this.water ? `Ziel ${this.count + 1} · ${m}` : this.zone && this.zone.beach ? `Zum Strand! · ${m}` : `Boot ${Math.min(this.waterHits + 1, WATER_TARGETS)} von ${WATER_TARGETS} · ${m}`;
    const key = `${name}|${info}|${this.hearts}|${this.maxH}|${this.practice}|${this.score}|${this.wind.toFixed(1)}|${this.lounging}`;
    if (!force && key === this.hudKey) return;
    this.hudKey = key;
    $('#j-land').textContent = name;
    $('#j-info').textContent = info;
    $('#j-score').textContent = this.score;
    let h = '';
    if (this.lounging) h = '';
    else if (this.practice) h = `<span class="practice" title="Bis hierhin kann man nicht ausscheiden">Übung ${Math.min(this.count, PRACTICE)} / ${PRACTICE}</span>`;
    else if (!isFinite(this.maxH)) h = '<span class="heart inf" title="Unbegrenzte Versuche">♥ ∞</span>';
    else for (let i = 0; i < this.maxH; i++) h += `<span class="heart ${i < this.hearts ? '' : 'lost'}">♥</span>`;
    $('#j-hearts').innerHTML = h;
    const w = $('#j-wind');
    if (Math.abs(this.wind) < 0.05 || this.lounging) w.hidden = true;
    else {
      w.hidden = false;
      const lvl = Math.abs(this.wind) < 0.7 ? 1 : Math.abs(this.wind) < 1.3 ? 2 : 3;
      $('#j-wind-arrow').style.transform = this.wind < 0 ? 'scaleX(-1)' : 'none';
      $('#j-wind-val').textContent = '●'.repeat(lvl) + '○'.repeat(3 - lvl);
    }
  }

  // ---------- Darstellung ----------
  render() {
    const a = this.app;
    const ctx = a.ctx;
    const cam = this.cam;
    if (!this.terrain || !cam.s) return;
    const { W, H } = a.size();
    const dusk = this.lounging ? this.vac.sunset : 0;
    drawWorld(ctx, cam, {
      theme: this.prevTheme || this.theme,
      theme2: dusk > 0.001 ? SUNSET_THEME : this.prevTheme ? this.theme : null,
      f: dusk > 0.001 ? dusk : this.fade,
      t: this.time,
      terrain: this.terrain,
      wind: this.wind,
    });
    // Zusätzliche Ebene (Zahlenstrahl)
    this.drawOverlay(ctx, cam);
    const ph = this.phase;
    // Wasser: Strand, Boote, Kielwasser, Wasser vor dem Rumpf
    if (this.water) {
      const T = this.terrain;
      if (T.beachX != null && this.chairX != null) {
        drawBeach(ctx, cam, T, this.chairX, this.time, this.lounging && this.vac.inChair(), this.lounging ? this.vac.beachOpts() : undefined);
        if (this.lounging) this.vac.drawProps(ctx, cam);
      }
      for (const b of T.boats) drawBoat(ctx, cam, b, this.time);
      if (ph === 'sail' && this.steps && this.steps[0] && this.steps[0].type === 'sail') drawWake(ctx, cam, this.boat, this.time, 1, T);
      drawWaterFront(ctx, cam, T.boats, this.theme, this.time, T);
    }
    // Zielbereich
    const hideZone = ph === 'walk' || ph === 'sail' || ph === 'finale' || ph === 'toWater' || this.lounging;
    if (this.zone && !hideZone) this.drawZone(ctx, cam, clamp((this.time - this.zone.born) / 0.5, 0, 1));
    // gesteckte Fahnen
    for (const f of this.flags) this.drawFlag(ctx, cam, f);
    // letzter Fehlschuss als Referenz (bleibt stehen, bis getroffen wird)
    if (this.ghost && (ph === 'aim' || ph === 'flight' || ph === 'landed') && this.showGhost()) this.drawGhost(ctx, cam, this.ghost);
    // aktuelle Flugspur
    if (this.trail) drawTrail(ctx, cam, this.trail, 0.4);
    else if (ph === 'landed' && this.lastTrail) drawTrail(ctx, cam, this.lastTrail, 0.4);
    // Zielhilfe
    if (this.phase === 'aim' && this.holding && this.helpFrac() > 0) this.drawHelp(ctx, cam);
    // Pfeile im Boden, im Boot oder versinkend im Wasser
    for (const s of this.stuck) {
      if (s.boat) {
        // steckt im Boot: schaukelt und kippt mit
        const b = s.boat, xb = b.x + s.bx;
        const yb = deckAt(b, xb, this.time) + (s.by || 0);
        const r = (b.roll || 0) - (s.r0 || 0), c = Math.cos(r), sn = Math.sin(r);
        const dx = s.dx * c - s.dy * sn, dy = s.dx * sn + s.dy * c;
        drawArrow(ctx, cam, xb + dx * 0.22, yb + dy * 0.22, dx, dy);
      } else if (s.sink) {
        const u = (this.time - s.sink) / 1.2;
        drawArrow(ctx, cam, s.x + s.dx * 0.22, s.y + s.dy * 0.22 - u * 0.5, s.dx, s.dy, { alpha: clamp(1 - u, 0, 1) });
      } else drawArrow(ctx, cam, s.x + s.dx * 0.22, s.y + s.dy * 0.22, s.dx, s.dy);
    }
    // Schütze (am Ende im Liegestuhl)
    const aiming = ph === 'aim' || ph === 'intro';
    const walking = ph === 'walk' || this.walking;
    const ten = this.drawFrac();
    const bob = this.bobNow();
    const roll = this.rollNow();
    if (this.lounging) this.vac.drawActor(ctx, cam);
    else {
      // auf schaukelndem Boot kippt der Schütze mit (um die Füße)
      ctx.save();
      if (roll) {
        const fx = cam.sx(this.ax), fy = cam.sy(this.ay + bob);
        ctx.translate(fx, fy);
        ctx.rotate(-roll);
        ctx.translate(-fx, -fy);
      }
      drawArcher(ctx, cam, {
        x: this.ax,
        y: this.ay + bob,
        face: this.face,
        ang: walking ? -0.55 : aiming ? this.ang : ph === 'sail' ? -0.3 : this.relAng,
        draw: aiming ? 0.08 + 0.92 * ten : 0,
        walk: walking,
        t: walking ? this.walkAnim : this.time,
        vib: this.vib,
        arrow: aiming,
        mood: this.mood,
        moodT: this.time - this.moodAt,
        outfit: this.outfit || this.theme.outfit,
        hop: this.hopU || 0,
      });
      ctx.restore();
    }
    if (this.puffAt != null) drawPuff(ctx, cam, this.lounging ? this.chairX : this.ax, (this.lounging ? this.terrain.h(this.chairX) : this.ay + bob), this.time - this.puffAt);
    if (this.splashes) for (const sp of this.splashes) drawSplash(ctx, cam, sp, this.time, this.water ? this.terrain : null);
    // Pfeil im Flug
    if (this.arrow) {
      const ar = this.arrow;
      const sp = Math.hypot(ar.vx, ar.vy);
      drawArrow(ctx, cam, ar.x, ar.y, ar.vx / sp, ar.vy / sp);
    }
    if (this.lounging) this.vac.drawTop(ctx, cam);
    this.drawTop(ctx, cam);
    this.particles.draw(ctx);
    if (dusk > 0.001) {
      // warmes Abendlicht auch auf Figur und Strand
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = `rgba(255,175,135,${0.4 * dusk})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    vignette(ctx, W, H, this.theme.night ? 0.3 : 0.16);
    if (this.curtain > 0) {
      ctx.fillStyle = `rgba(240,248,252,${this.curtain})`;
      ctx.fillRect(0, 0, W, H);
    }
    this.updateHud(false);
  }

  drawOverlay() {}
  drawTop() {}

  // Referenzspur: gestrichelt mit leichtem Schatten, Ring am Landepunkt
  drawGhost(ctx, cam, pts) {
    if (!pts || pts.length < 4) return;
    const st = Math.max(2, Math.floor(pts.length / 160) * 2);
    const path = () => {
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += st) {
        const x = cam.sx(pts[i]), y = cam.sy(pts[i + 1]);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.lineTo(cam.sx(pts[pts.length - 2]), cam.sy(pts[pts.length - 1]));
    };
    const night = this.theme.night;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([5, 7]);
    ctx.strokeStyle = night ? 'rgba(0,0,0,0.25)' : 'rgba(30,40,55,0.16)';
    ctx.lineWidth = 4.5;
    path(); ctx.stroke();
    ctx.strokeStyle = night ? 'rgba(255,240,200,0.75)' : 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2.2;
    path(); ctx.stroke();
    // Landepunkt
    ctx.setLineDash([]);
    const ex = cam.sx(pts[pts.length - 2]), ey = cam.sy(pts[pts.length - 1]);
    const r = clamp(cam.s * 0.16, 4, 7);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(30,40,55,0.25)';
    ctx.beginPath(); ctx.arc(ex, ey - r * 0.2, r + 1.5, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(ex, ey - r * 0.2, r, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  drawZone(ctx, cam, alpha) {
    const z = this.zone, T = this.terrain;
    const k = cam.s;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    // auf dem Wasser: gerade Leiste auf Deckhöhe des Zielboots (schaukelt mit)
    const tb = this.water && !z.beach ? this.tboat : null;
    const yOf = tb ? (x) => cam.sy(deckAt(tb, x, this.time)) : (x) => cam.sy(T.h(x));
    const band = (x0, x1, col, w, dy = 0) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      const n = Math.max(4, Math.ceil(((x1 - x0) * k) / 6));
      for (let i = 0; i <= n; i++) {
        const x = lerp(x0, x1, i / n);
        const sx = cam.sx(x), sy = yOf(x) + dy;
        i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
      }
      ctx.stroke();
    };
    const w = clamp(k * 0.28, 5, 11);
    band(z.x - z.w, z.x + z.w, 'rgba(60,10,10,0.22)', w + 4, w * 0.25);
    band(z.x - z.w, z.x + z.w, '#e0483e', w, w * 0.25);
    band(z.x - z.c, z.x + z.c, '#ff7a63', w * 0.55, w * 0.25);
    // kleine Markierungen an den Rändern
    ctx.fillStyle = '#ffffff';
    for (const ex of [z.x - z.w, z.x + z.w]) {
      const sx = cam.sx(ex), sy = yOf(ex) + w * 0.25;
      ctx.beginPath(); ctx.arc(sx, sy, w * 0.38, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  drawFlag(ctx, cam, f) {
    const k = cam.s;
    const age = this.time - f.born;
    const rise = easeOut(clamp(age / 0.45, 0, 1));
    if (rise <= 0) return;
    const fx = f.boat ? f.boat.x + f.bx - 0.25 : f.x - 0.25;
    const x = cam.sx(fx), y = cam.sy(f.boat ? deckAt(f.boat, fx, this.time) : this.terrain.h(fx));
    const ph = k * 2.2 * rise;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#f4f1ea';
    ctx.lineWidth = Math.max(2, k * 0.07);
    ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.lineTo(x, y - ph); ctx.stroke();
    const fw = Math.max(16, k * 0.95) * rise, fh = Math.max(11, k * 0.6);
    const wv = Math.sin(this.time * 4.5 + fx) * fh * 0.12;
    ctx.fillStyle = '#e0483e';
    ctx.beginPath();
    ctx.moveTo(x, y - ph);
    ctx.quadraticCurveTo(x + fw * 0.5, y - ph + wv, x + fw, y - ph + fh * 0.5 + wv * 0.4);
    ctx.quadraticCurveTo(x + fw * 0.5, y - ph + fh + wv, x, y - ph + fh);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Angedeutete Flugbahn: der Anfang des Flugs mit aktuellem Winkel
  // (ohne Halten so, wie der Schuss mit vollem Bogen fliegen würde)
  drawHelp(ctx, cam) {
    const frac = this.helpFrac();
    const pts = [];
    this.sim(this.ang, this.aimV(), this.wind, pts);
    const n = Math.floor((pts.length / 2) * frac) * 2;
    if (n < 6) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(20,30,40,0.35)';
    ctx.lineWidth = 1;
    const r = clamp(cam.s * 0.1, 2.2, 3.6);
    const base = this.holding ? 0.9 : 0.55;
    for (let i = 6; i < n; i += 6) {
      const q = i / n;
      ctx.fillStyle = `rgba(255,255,255,${base * (1 - q * 0.75)})`;
      ctx.beginPath(); ctx.arc(cam.sx(pts[i]), cam.sy(pts[i + 1]), r * (1 - q * 0.4), 0, TAU); ctx.fill();
      if (this.holding) ctx.stroke();
    }
    ctx.restore();
  }
}
