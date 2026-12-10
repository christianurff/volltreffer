// Rechenmodus „Zahlenstrahl“: eine Wanderung über einen langen Zahlenstrahl in der Landschaft.
// Der Strahl liegt auf den Hügeln, man sieht immer nur einen Ausschnitt. Anders als auf der
// Wanderung steht der Bogen fest in der richtigen Richtung: Halten zählt die Weite gleichmäßig
// hoch (Zahl für Zahl), Loslassen schießt – und der Pfeil landet genau auf der Zahl, die gerade
// angezeigt wird. Wie der Bogen auf der Wanderung läuft die Weite dabei immer wieder hoch und
// runter: erst von 1 bis etwas über die gesuchte Weite, dann in einem Band darum herum. Wer die
// Zahl verpasst, wartet, bis sie wiederkommt. Das Band liegt zufällig um die Weite, damit seine
// Mitte nichts verrät. Erst nach einem Treffer geht der Schütze zur Landestelle und schießt weiter.
//
// Beschriftung „halbleer“: nur Markierungspunkte und wenige Ankerzahlen. Wo ein Pfeil landet,
// erscheint die Zahl. Ziel „Erst schätzen“: Über dem Strahl schwebt eine große Fahne mit der
// Zielzahl und Fragezeichen. Man tippt, wo sie hingehört, die Fahne fliegt dorthin, dann zeigt
// sich die echte Stelle – gut geschätzt gibt einen Bonuspunkt.
// Der Pfeilflug ist der Bogen am Rechenstrich: Startzahl ± Bogenlänge = Landezahl.
//
// Zahlenstrahl-Reise: wie die Wanderung ein Weg durch die Landschaften, Station für Station.
// Sie beginnt beim Zahlenstrahl bis 20 und geht über 100 und 1000 bis zur Million. In jedem
// Zahlenraum erst Zahlen finden (Ziel gezeigt), dann schätzen, dann rückwärts oder gemischt
// und rechnen. Ein Deckel begrenzt, wie weit die Reise geht; am Ende wartet das Große Finale
// mit Feuerwerk. Innerhalb einer Station passt sich der Zielbereich wie gewohnt an.

import { FLAT_THEMES, PLAIN_THEME, FINALE_THEME } from './flatthemes.js';
import { Terrain, Particles } from './flat.js';
import { Journey } from './journey.js';
import { clamp, lerp, easeInOut } from './util.js';

const TAU = Math.PI * 2;
const $ = (s) => document.querySelector(s);
const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const fmt = (n) => (Math.abs(n) >= 1000 ? n.toLocaleString('de-DE') : String(n));
const FONT = 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif';

// Zahlenräume (weite Abstände: man sieht immer nur ein Stück voraus)
//   step: kleinster Schritt · u: Meter pro Einheit · fine/mid/label: Striche und Zahlen (voll)
//   dot/dotMid/anchor/strong: kleine und größere Punkte, beschriftete und hervorgehobene Zahlen (halbleer)
//   minJ/maxJ: Sprungweiten · est: Schätz-Toleranz · big: Stufe für die Zerlegung im Tipp
//   rate: so viele Schritte zählt die Weite beim Halten pro Sekunde hoch
//   swing: so viele Schritte (min, max) reicht das Band, in dem die Weite pendelt, unter und über die gesuchte Weite
const CFG = {
  10: { step: 1, u: 5.0, fine: 1, mid: 5, label: 1, dot: 1, dotMid: 5, anchor: 5, strong: 10, minJ: 2, maxJ: 6, est: 1, big: 5, rate: 2.2, swing: [2, 3] },
  20: { step: 1, u: 3.6, fine: 1, mid: 5, label: 1, dot: 1, dotMid: 5, anchor: 5, strong: 10, minJ: 3, maxJ: 9, est: 1, big: 10, rate: 2.8, swing: [2, 4] },
  100: { step: 1, u: 1.1, fine: 1, mid: 5, label: 10, dot: 5, dotMid: 10, anchor: 10, strong: 50, minJ: 10, maxJ: 30, est: 4, big: 10, rate: 8, swing: [4, 10] },
  1000: { step: 10, u: 0.11, fine: 10, mid: 50, label: 100, dot: 50, dotMid: 100, anchor: 100, strong: 500, minJ: 100, maxJ: 300, est: 40, big: 100, rate: 8, swing: [4, 10] },
};
// Große Zahlenräume wie bis 1000 aufgebaut, nur gröber: 100 Schritte auf dem Strahl
for (const R of [10000, 100000, 1000000]) {
  const s = R / 100;
  CFG[R] = { step: s, u: 110 / R, fine: s, mid: 5 * s, label: 10 * s, dot: 5 * s, dotMid: 10 * s, anchor: 10 * s, strong: 50 * s, minJ: 10 * s, maxJ: 30 * s, est: 4 * s, big: 10 * s, rate: 8, swing: [4, 10] };
}

// Stationen der Zahlenstrahl-Reise (land: Landschaft in der Reihenfolge der Wanderung).
// entry: Einstieg in einen Zahlenraum, dort darf man auch ohne Vorlauf beginnen.
export const TRIP = [
  { range: 20, dir: 'fwd', labels: 'full', target: 'show', flow: 'aim', what: 'Zahlen finden', entry: true },
  { range: 20, dir: 'fwd', labels: 'half', target: 'estimate', flow: 'aim', what: 'Erst schätzen, dann schießen' },
  { range: 20, dir: 'mix', labels: 'half', target: 'estimate', flow: 'aim', what: 'Vorwärts und rückwärts' },
  { range: 100, dir: 'fwd', labels: 'full', target: 'show', flow: 'aim', what: 'Der Hunderter-Strahl', entry: true },
  { range: 100, dir: 'fwd', labels: 'half', target: 'estimate', flow: 'aim', what: 'Schätzen bis 100' },
  { range: 100, dir: 'back', labels: 'half', target: 'estimate', flow: 'aim', what: 'Rückwärts' },
  { range: 100, dir: 'mix', labels: 'half', target: 'estimate', flow: 'calc', what: 'Erst rechnen, dann schießen' },
  { range: 1000, dir: 'fwd', labels: 'full', target: 'show', flow: 'aim', what: 'Der Tausender-Strahl', entry: true },
  { range: 1000, dir: 'fwd', labels: 'half', target: 'estimate', flow: 'aim', what: 'Schätzen bis 1000' },
  { range: 1000, dir: 'mix', labels: 'half', target: 'estimate', flow: 'shoot', what: 'Wie lang war der Bogen?' },
  { range: 10000, dir: 'fwd', labels: 'half', target: 'estimate', flow: 'aim', what: 'Bis 10.000', entry: true },
  { range: 100000, dir: 'mix', labels: 'half', target: 'estimate', flow: 'aim', what: 'Bis 100.000', entry: true },
  { range: 1000000, dir: 'mix', labels: 'half', target: 'estimate', flow: 'aim', what: 'Bis zur Million', entry: true },
].map((st, i) => ({ ...st, idx: i, land: i, goal: 5 }));
// Wählbare Deckel: so weit geht die Reise höchstens
export const TRIP_CAPS = [20, 100, 1000, 1000000];
// Stationen bis zum Deckel, dazu das Finale: alles zusammen, vor und zurück, Bogen nennen
export function tripRoute(cap) {
  const fin = { range: cap, dir: 'mix', labels: 'half', target: 'estimate', flow: 'shoot', what: 'Alles zusammen – mit Feuerwerk', idx: 'F', finale: true, goal: 6 };
  return [...TRIP.filter((st) => st.range <= cap), fin];
}
export const fmtNum = (n) => fmt(n);
const FIX_ANG = (40 * Math.PI) / 180; // fester Abschusswinkel im Zahlenstrahl
const EST_FLY = 0.5; // Sekunden, die die Schätz-Fahne bis zur getippten Stelle fliegt

// Zerlegung eines Sprungs in Teilsprünge (schrittweise über die nächste glatte Zahl)
export function splitJump(from, to, big) {
  const dir = Math.sign(to - from);
  if (!dir) return [];
  const parts = [];
  let cur = from;
  const next = dir > 0 ? Math.ceil((cur + 1e-9) / big) * big : Math.floor((cur - 1e-9) / big) * big;
  if (cur % big !== 0 && (to - next) * dir > 0) {
    parts.push([cur, next]);
    cur = next;
  }
  const rest = Math.abs(to - cur);
  const bigPart = Math.floor(rest / big) * big;
  if (bigPart > 0 && bigPart < rest) {
    parts.push([cur, cur + dir * bigPart]);
    cur += dir * bigPart;
  }
  if (cur !== to) parts.push([cur, to]);
  return parts;
}

export class MathMode extends Journey {
  constructor(app) {
    super(app);
    // Ziffernblock
    $('#keypad').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      this.app.sound.click();
      this.keyInput(b.dataset.k);
    });
    $('#m-tip').onclick = () => { this.app.sound.click(); this.showTip(); };
    $('#m-next').onclick = () => { this.app.sound.click(); this.next(); };
  }

  X(n) { return n * this.cfg.u; }
  numAt(x) { return Math.round(x / this.cfg.u / this.cfg.step) * this.cfg.step; }

  // ---------- Start ----------
  // Zahlenstrahl-Reise ab Station pos (in der Route zum Deckel cap)
  startTrip(cap, pos = 0) {
    const route = tripRoute(cap);
    pos = clamp(pos | 0, 0, route.length - 1);
    this.start(this.tripSettings(route[pos]), { cap, route, pos, first: pos });
  }
  tripSettings(st) {
    return {
      range: st.range, dir: st.dir, labels: st.labels, target: st.target, flow: st.flow, help: 'count', goal: st.goal,
      theme: st.finale ? 13 : st.land, themeObj: st.finale ? FINALE_THEME : null,
    };
  }
  stage() { return this.trip ? this.trip.route[this.trip.pos] : null; }
  // Pause → Neu starten: dieselbe Station bzw. dieselben Einstellungen
  restart() {
    if (this.trip) this.startTrip(this.trip.cap, this.trip.pos);
    else this.start({ ...this.st });
  }
  // Fortschritt der Reise merken
  markReached() {
    const st = this.stage();
    if (!st) return;
    const t = this.app.store.mathTrip;
    if (st.finale) t.fin[this.trip.cap] = true;
    else t.reached = Math.max(t.reached || 0, st.idx);
    this.app.save();
  }

  start(settings, trip = null) {
    const a = this.app;
    this.trip = trip;
    this.time = 0;
    this.phaseT = 0;
    // späte Stationen beginnen mit etwas Vorsprung (Zielbereich nicht mehr ganz so breit)
    this.level = trip ? Math.min(trip.pos * 1.5, 9) : 0;
    this.curtain = 0;
    this.puffAt = null;
    this.fw = [];
    this.total = 0;
    this.stagesDone = 0;
    this.missStreak = 0;
    this.score = 0;
    this.hits = 0;
    this.bulls = 0;
    this.streak = 0;
    this.correct = 0;
    this.tasks = 0;
    this.estOk = 0;
    this.ests = 0;
    this.practice = false;
    this.maxH = Infinity;
    this.hearts = Infinity;
    this.mood = 'idle';
    this.moodAt = 0;
    this.ghostHinted = false;
    this.holding = false;
    this.hold = 0;
    this.vib = 0;
    this.wind = 0;
    this.walkFast = false;
    this.power = 1;
    this.applyStage(settings);
    a.setMode('math');
    a.showScreen(null);
    $('#hud').hidden = true;
    $('#jhud').hidden = true;
    $('#mhud').hidden = false;
    $('#mpanel').hidden = true;
    this.quietUntil = 0;
    if (trip) {
      this.markReached();
      const st = this.stage();
      a.banner(this.theme.name, `Zahlenstrahl bis ${fmt(this.R)} · ${st.what}`, 2600);
      this.quietUntil = this.time + 2.4;
    } else {
      const dirTxt = { fwd: 'vorwärts', back: 'rückwärts', mix: 'gemischt' }[settings.dir];
      a.banner('Zahlenstrahl-Wanderung', `Zahlenraum bis ${fmt(this.R)} · ${dirTxt}`, 2200);
    }
    this.phase = 'intro';
    this.updateHud(true);
  }

  // Alles, was am Zahlenraum und an der Landschaft hängt (auch beim Wechsel der Station)
  applyStage(settings) {
    const a = this.app;
    this.st = settings;
    this.R = settings.range;
    this.cfg = CFG[this.R] || CFG[20];
    this.goal = settings.goal || 8;
    this.theme = settings.themeObj || (settings.theme < 0 ? PLAIN_THEME : FLAT_THEMES[settings.theme] || FLAT_THEMES[0]);
    this.prevTheme = null;
    this.fade = 1;
    this.particles = new Particles(this.theme);
    this.terrain = new Terrain(77 + this.R + (settings.theme + 2) * 31, { ampFn: () => 1.7 });
    this.count = 0;
    this.ghost = null;
    this.nextGhost = null;
    this.arrow = null;
    this.trail = null;
    this.lastTrail = null;
    this.stuck = [];
    this.flags = [];
    this.arcs = [];
    this.revealed = new Map();
    this.split = null;
    this.estMark = null;
    this.keyMark = null;
    this.Z = null;
    this.L = null;
    this.B = null;
    this.showTarget = false;
    // Startzahl
    this.face = settings.dir === 'back' ? -1 : 1;
    this.newPass(true);
    this.zone = { x: this.ax + this.face * 20, w: 2, c: 0.5, born: 0 };
    this.fixedAng = FIX_ANG;
    this.vCache = new Map();
    this.ang = FIX_ANG;
    this.relAng = this.ang;
    this.cam.x = this.ax + this.face * 14;
    this.cam.s = 0;
    if (this.theme.ambient) a.sound.ambient(this.theme.ambient);
    else a.sound.stopAmbient();
  }

  // Station geschafft: Vorhang, neue Landschaft und neuer Zahlenstrahl
  nextStage() {
    this.stagesDone++;
    this.phase = 'stage';
    this.phaseT = 0;
    this.swapped = false;
    this.app.hint('');
  }
  stageUpdate() {
    const a = this.app;
    if (!this.swapped && this.phaseT >= 0.7) {
      this.swapped = true;
      this.trip.pos++;
      const st = this.stage();
      this.applyStage(this.tripSettings(st));
      // Neues ist erst einmal etwas leichter
      this.level *= 0.6;
      this.missStreak = 0;
      this.markReached();
      this.puffAt = this.time - 0.35;
      a.sound.poof();
      a.banner(st.finale ? 'Großes Finale' : this.theme.name, `Zahlenstrahl bis ${fmt(this.R)} · ${st.what}`, 2800);
      this.quietUntil = this.time + 2.9;
      this.updateHud(true);
    }
    this.curtain = this.phaseT < 0.7 ? this.phaseT / 0.7 : Math.max(0, 1 - (this.phaseT - 0.7) / 0.7);
    if (this.phaseT >= 1.4) {
      this.curtain = 0;
      this.phase = 'intro';
      this.phaseT = 0;
    }
  }

  // ---------- Feuerwerk (Finale) ----------
  launchFirework(x, big) {
    const cols = ['#ff5a5a', '#ffd23f', '#5ad1ff', '#a98bff', '#5ef0a0', '#ff8ad8', '#ffffff'];
    const c = cols[Math.floor(Math.random() * cols.length)];
    const c2 = cols[Math.floor(Math.random() * cols.length)];
    this.fw.push({ rocket: true, x, y: this.terrain.h(x) + 0.3, vx: (Math.random() - 0.5) * 2, vy: 12 + Math.random() * 4 + (big ? 2 : 0), c, c2, t: this.time, life: 0.85 + Math.random() * 0.35, big });
    this.app.sound.rocket();
  }
  updateFireworks(dt) {
    if (!this.fw || !this.fw.length) return;
    const out = [];
    for (const p of this.fw) {
      const age = this.time - p.t;
      if (p.rocket) {
        p.vy -= 9 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (age >= p.life) {
          // zerplatzen: Funken in alle Richtungen
          const n = p.big ? 60 : 40;
          const sp = p.big ? 9.5 : 7.5;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU + Math.random() * 0.1;
            const v = sp * (0.75 + Math.random() * 0.35);
            out.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: i % 3 ? p.c : p.c2, t: this.time, life: 1.3 + Math.random() * 0.5 });
          }
          this.app.sound.bang();
          continue;
        }
      } else {
        if (age >= p.life) continue;
        p.vx *= Math.exp(-dt * 1.6);
        p.vy = p.vy * Math.exp(-dt * 1.6) - 3.2 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      out.push(p);
    }
    this.fw = out;
  }
  drawFireworks(ctx, cam) {
    if (!this.fw || !this.fw.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const r0 = clamp(cam.s * 0.13, 2.4, 5);
    ctx.lineCap = 'round';
    for (const p of this.fw) {
      const age = this.time - p.t;
      const x = cam.sx(p.x), y = cam.sy(p.y);
      if (p.rocket) {
        ctx.fillStyle = '#fff6d8';
        ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.arc(x, y, r0 * 1.2, 0, TAU); ctx.fill();
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = '#ffd68a';
        ctx.lineWidth = r0;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - p.vx * cam.s * 0.06, y + p.vy * cam.s * 0.06); ctx.stroke();
      } else {
        // Funke mit kurzer Leuchtspur und weichem Schein
        const u = age / p.life;
        const a = Math.max(0, 1 - u) * (0.8 + 0.2 * Math.sin(age * 30 + p.x));
        const r = r0 * (1 - u * 0.45);
        ctx.globalAlpha = a * 0.25;
        ctx.fillStyle = p.c;
        ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, TAU); ctx.fill();
        ctx.globalAlpha = a;
        ctx.strokeStyle = p.c;
        ctx.lineWidth = r;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - p.vx * cam.s * 0.07, y + p.vy * cam.s * 0.07); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = a * 0.8;
        ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }

  // Finale geschafft: großes Feuerwerk, dann das Ergebnis
  finaleEnd() {
    this.phase = 'celebrate';
    this.phaseT = 0;
    this.nextRocket = 0;
    this.setMood('happy');
    this.app.sound.fanfare();
    this.app.banner('Geschafft!', `Du bist durch die ganze Zahlenstrahl-Reise bis ${fmt(this.R)} gekommen.`, 4000);
  }
  celebrateUpdate() {
    if (this.phaseT >= this.nextRocket && this.phaseT < 4.2) {
      this.nextRocket = this.phaseT + 0.35 + Math.random() * 0.3;
      const cam = this.cam;
      this.launchFirework(cam.wx(cam.W * (0.15 + Math.random() * 0.7)), Math.random() < 0.4);
    }
    if (this.phaseT > 6) this.overTrip();
  }

  overTrip() {
    this.phase = 'over';
    const a = this.app;
    const t = a.store.mathTrip;
    const cap = this.trip.cap;
    t.done[cap] = (t.done[cap] || 0) + 1;
    const prev = t.best || 0;
    if (this.score > prev) t.best = this.score;
    a.save();
    a.hint('');
    $('#r-title').textContent = 'Zahlenstrahl-Reise geschafft!';
    $('#r-score').textContent = this.score;
    $('#r-max').textContent = 'Punkte';
    const parts = [`${this.stagesDone + 1} Stationen`, `${this.hits} Treffer`, `${this.bulls} genau`];
    if (this.ests) parts.push(`gut geschätzt: ${this.estOk} von ${this.ests}`);
    if (this.tasks) parts.push(`richtig gerechnet: ${this.correct} von ${this.tasks}`);
    $('#r-detail').textContent = parts.join(' · ');
    $('#r-face').hidden = true;
    $('#r-stars').hidden = true;
    const from = this.trip.route[this.trip.first].range;
    $('#r-msg').textContent = `Vom Zahlenstrahl bis ${fmt(from)} bis zum Zahlenstrahl bis ${fmt(cap)}. ${this.score > prev && prev > 0 ? 'Neuer Rekord!' : ''}`;
    const nx = $('#r-next');
    nx.hidden = false;
    nx.textContent = 'Nochmal von vorn';
    nx.onclick = () => { a.sound.click(); this.startTrip(cap, 0); };
    const ag = $('#r-again');
    ag.textContent = 'Zur Reise';
    ag.onclick = () => { a.sound.click(); a.openTrip(); };
    $('#r-menu').onclick = () => { a.sound.click(); a.toMenu(); };
    $('#mpanel').hidden = true;
    a.sound.star(0);
    a.showScreen('result');
  }

  // Neuer Durchgang: an den Anfang (vorwärts) bzw. ans Ende (rückwärts) des Strahls
  newPass(first) {
    const R = this.R, st = this.cfg.step;
    const snap = (v) => Math.round(v / st) * st;
    const back = this.st.dir === 'back' || (this.st.dir === 'mix' && this.face < 0);
    if (this.st.dir === 'mix' && first) this.S = snap(ri(R * 0.35, R * 0.65));
    else this.S = back ? snap(ri(R * 0.85, R)) : snap(ri(0, R * 0.12));
    this.ax = this.X(this.S);
    this.ay = this.terrain.h(this.ax);
    this.stuck = [];
    this.arcs = [];
    this.revealed = new Map();
    this.ghost = null;
    if (!first) {
      this.cam.s = 0;
      this.app.popup('Neuer Durchgang', `Du startest bei ${fmt(this.S)}`, 'plain');
    }
  }

  // ---------- Runden ----------
  space(dir) { return dir > 0 ? this.R - this.S : this.S; }

  newRound() {
    const c = this.cfg, st = c.step;
    let dir = this.st.dir === 'back' ? -1 : this.st.dir === 'fwd' ? 1 : Math.random() < 0.5 ? -1 : 1;
    if (this.space(dir) < c.minJ) {
      if (this.st.dir === 'mix' && this.space(-dir) >= c.minJ) dir = -dir;
      else {
        this.face = dir;
        this.newPass(false);
      }
    }
    this.face = dir;
    // Breite des Zielbereichs wie auf der Wanderung (passt sich an)
    const D = this.diff();
    this.wind = 0;
    this.power = 1;
    // Trefferbereich in Metern wie auf der Wanderung, mindestens die ganze Zielzahl
    const w = Math.max(D.w, st * c.u * 0.55);
    const maxB = Math.min(c.maxJ, this.space(dir));
    // Sprungweite zufällig (nicht zweimal dieselbe), dann die Bogenkraft so wählen,
    // dass das Trefferfenster zur Stufe passt: kurze Sprünge brauchen einen schwächeren Bogen
    let B;
    for (let i = 0; i < 6; i++) {
      B = Math.round(ri(c.minJ, Math.max(c.minJ, maxB)) / st) * st;
      if (B !== this.B || maxB <= c.minJ) break;
    }
    this.vCache = new Map();
    this.dir = dir;
    this.B = B;
    this.Z = this.S + dir * B;
    // Band, in dem die Weite beim Halten pendelt (in Schritten): zufällig unter und über der Weite,
    // über das Ende des Strahls hinaus nur wenige Schritte
    const nB = Math.round(B / st), top = Math.round(this.space(dir) / st) + 3;
    this.swHi = Math.max(nB + 1, Math.min(top, nB + ri(c.swing[0], c.swing[1])));
    this.swLo = Math.max(1, Math.min(nB - 1, nB - ri(c.swing[0], c.swing[1])));
    this.zone = { x: this.X(this.Z), w, c: st * 0.5 * c.u, born: this.time };
    this.L = null;
    this.landX = null;
    this.triesHere = 0;
    this.split = null;
    this.estMark = null;
    this.keyMark = null;
    this.input = '';
    this.showTarget = false;
    this.ghost = null;
    this.nextGhost = null;
    this.setMood('idle');
    this.ang = FIX_ANG;
    if (this.st.flow === 'calc') {
      this.phase = 'calc';
      this.phaseT = 0;
      this.openPanel('calc');
    } else this.targetPhase();
    this.updateHud(true);
  }

  // Nach dem Rechnen bzw. sofort: Ziel zeigen, erst schätzen lassen oder verborgen lassen
  targetPhase() {
    $('#mpanel').hidden = true;
    this.phaseT = 0;
    const mode = this.st.target || 'estimate';
    if (mode === 'show') {
      this.showTarget = true;
      this.zone.born = this.time;
      this.phase = 'aim';
    } else if (mode === 'estimate') {
      this.phase = 'estimate';
      this.keyMark = null;
      this.app.hint(`Wo liegt die ${fmt(this.Z)}? Tippe auf den Zahlenstrahl – die Fahne fliegt hin. (Tastatur: ← → und Leertaste)`);
    } else {
      this.phase = 'aim';
    }
    this.updateHud(true);
  }

  // Schätzen: Tipp auf den Strahl
  estimateAt(n) {
    const a = this.app;
    const c = this.cfg;
    n = clamp(Math.round(n / c.step) * c.step, 0, this.R);
    const ok = Math.abs(n - this.Z) <= c.est;
    this.ests++;
    // die Fahne fliegt von dort, wo sie gerade schwebt, zur getippten Stelle
    const [fx, fy] = this.estHover(this.cam);
    this.estMark = { n, ok, t: this.time, fx, fy, fh: this.hoverFh(this.cam), told: false };
    this.keyMark = null;
    this.showTarget = true;
    this.zone.born = this.time + EST_FLY;
    a.hint('');
    a.sound.click();
    this.phase = 'estDone';
    this.phaseT = 0;
    this.updateHud(true);
  }

  // Fahne ist gelandet: echte Stelle zeigen, Punkt vergeben
  estReveal() {
    const a = this.app, m = this.estMark;
    m.told = true;
    if (m.ok) {
      this.estOk++;
      this.score += 1;
      a.sound.good();
      a.popup('Gut geschätzt!', `+1 · die ${fmt(this.Z)} ist jetzt markiert`, 'gold');
    } else {
      a.sound.bad();
      a.popup(`Die ${fmt(this.Z)} liegt hier`, `dein Tipp: ${fmt(m.n)}`, 'plain');
    }
    this.updateHud(true);
  }

  // ---------- Panel (Rechnen / Bogen nennen) ----------
  openPanel(kind) {
    this.panelKind = kind;
    this.input = '';
    $('#mpanel').hidden = false;
    $('#m-next').hidden = true;
    $('#m-tip').hidden = false;
    $('#keypad').classList.remove('off');
    const op = (kind === 'calc' ? this.dir : Math.sign(this.L - this.S)) > 0 ? '+' : '−';
    if (kind === 'calc') {
      $('#m-msg').textContent = 'Rechne zuerst: Wo musst du landen?';
      $('#m-eq').innerHTML = `<span class="n">${fmt(this.S)}</span><span class="op">${op}</span><span class="n">${fmt(this.B)}</span><span class="op">=</span><span class="box" id="m-in"></span>`;
    } else {
      $('#m-msg').textContent = 'Getroffen! Wie lang war dein Bogen?';
      $('#m-eq').innerHTML = `<span class="n">${fmt(this.S)}</span><span class="op">${op}</span><span class="box" id="m-in"></span><span class="op">=</span><span class="n">${fmt(this.L)}</span>`;
    }
    this.renderInput();
  }

  renderInput() {
    const el = $('#m-in');
    if (el) el.textContent = this.input || ' ';
  }

  keyInput(k) {
    if (this.phase !== 'calc' && this.phase !== 'task') {
      if (k === 'ok' && !$('#m-next').hidden) this.next();
      return;
    }
    if (k === 'del') this.input = this.input.slice(0, -1);
    else if (k === 'ok') return this.submit();
    else if (/^\d$/.test(k) && this.input.length < 7) this.input = (this.input === '0' ? '' : this.input) + k;
    this.renderInput();
  }

  submit() {
    if (!this.input) return;
    const v = parseInt(this.input, 10);
    const a = this.app;
    this.tasks++;
    $('#keypad').classList.add('off');
    $('#m-tip').hidden = true;
    if (this.phase === 'calc') {
      const ok = v === this.Z;
      const op = this.dir > 0 ? '+' : '−';
      if (ok) {
        this.correct++;
        this.score += 1;
        a.sound.good();
        $('#m-msg').innerHTML = `<b class="ok">Richtig!</b> ${fmt(this.S)} ${op} ${fmt(this.B)} = ${fmt(this.Z)} · Bonuspunkt`;
        $('#m-in').classList.add('ok');
      } else {
        a.sound.bad();
        $('#m-msg').innerHTML = `<b class="no">Nicht ganz.</b> ${fmt(this.S)} ${op} ${fmt(this.B)} = ${fmt(this.Z)}`;
        $('#m-in').classList.add('no');
        $('#m-in').textContent = fmt(this.Z);
      }
      this.phase = 'calcDone';
      this.phaseT = 0;
      this.updateHud(true);
      setTimeout(() => { if (this.phase === 'calcDone') this.targetPhase(); }, ok ? 1100 : 2400);
    } else {
      const B = Math.abs(this.L - this.S);
      const ok = v === B;
      const op = this.L > this.S ? '+' : '−';
      const cur = this.arcs[this.arcs.length - 1];
      if (cur) cur.label = `${op}${fmt(B)}`;
      if (ok) {
        this.correct++;
        this.score += 1;
        a.sound.good();
        $('#m-msg').innerHTML = `<b class="ok">Richtig!</b> ${fmt(this.S)} ${op} ${fmt(B)} = ${fmt(this.L)} · Bonuspunkt`;
        $('#m-in').classList.add('ok');
      } else {
        a.sound.bad();
        $('#m-msg').innerHTML = `<b class="no">Nicht ganz.</b> Der Bogen ist ${fmt(B)} lang: ${fmt(this.S)} ${op} ${fmt(B)} = ${fmt(this.L)}`;
        $('#m-in').classList.add('no');
        $('#m-in').textContent = fmt(B);
        this.split = { parts: splitJump(this.S, this.L, this.cfg.big), t: 0 };
      }
      this.phase = 'feedback';
      this.phaseT = 0;
      $('#m-next').hidden = false;
      this.updateHud(true);
      if (ok) this.autoNext = setTimeout(() => { if (this.phase === 'feedback') this.next(); }, 1600);
    }
  }

  showTip() {
    const to = this.phase === 'calc' ? this.Z : this.L;
    if (to == null) return;
    this.split = { parts: splitJump(this.S, to, this.cfg.big), t: 0 };
    $('#m-msg').textContent = this.phase === 'calc' ? 'Tipp: Springe in Teilschritten – erst bis zur glatten Zahl.' : 'Tipp: Zerlege den Bogen in Teilsprünge.';
  }

  // nach der Aufgabe zum Treffer: weitergehen
  next() {
    clearTimeout(this.autoNext);
    if (this.phase !== 'feedback') return;
    $('#mpanel').hidden = true;
    this.split = null;
    this.phase = 'landed';
    this.result = 'hit';
    this.phaseT = 99;
  }

  // ---------- Schuss ----------
  land(x, y, dx, dy) {
    const a = this.app;
    const c = this.cfg;
    this.stuck.push({ x, y, dx, dy });
    this.lastTrail = this.trail;
    this.arrow = null;
    this.trail = null;
    this.landX = x;
    const L = this.numAt(x);
    const inRange = L >= 0 && L <= this.R;
    this.L = L;
    if (inRange) this.revealed.set(L, this.time);
    const diff = Math.abs(L - this.Z);
    if (inRange && Math.abs(x - this.zone.x) <= this.zone.w) {
      this.hits++;
      this.missStreak = 0;
      this.level += diff === 0 ? 1.5 : 1;
      this.setMood('happy');
      if (diff === 0) {
        this.bulls++;
        this.score += 2;
        a.sound.hit(10);
        a.popup('Volltreffer!', `genau die ${fmt(L)} · +2`, 'gold');
      } else {
        this.score += 1;
        a.sound.hit(8);
        a.popup('Treffer!', `gelandet bei ${fmt(L)} · +1`, 'red');
      }
      if (this.stage() && this.stage().finale) {
        this.launchFirework(x, diff === 0);
        if (diff === 0) setTimeout(() => this.phase !== 'over' && this.launchFirework(x + 1.5, false), 260);
      }
      const B = Math.abs(L - this.S);
      const arc = { from: this.S, to: L, cur: true, label: `${L >= this.S ? '+' : '−'}${fmt(B)}`, born: this.time };
      this.arcs.push(arc);
      this.result = 'hit';
      if (this.st.flow === 'shoot' && L !== this.S) {
        arc.label = '?';
        this.phase = 'landedTask';
      } else this.phase = 'landed';
    } else {
      this.missStreak++;
      this.triesHere++;
      this.level = Math.max(0, this.level - 1.5);
      this.nextGhost = this.lastTrail;
      this.setMood('sad');
      a.sound.ground();
      a.sound.miss();
      const what = (L - this.Z) * this.face < 0 ? 'Zu kurz' : 'Zu weit';
      let sub = inRange ? `gelandet bei ${fmt(L)} · nochmal` : 'neben dem Zahlenstrahl · nochmal';
      if (!this.showTarget && this.triesHere >= 3) {
        this.showTarget = true;
        this.zone.born = this.time;
        sub = `Tipp: Die ${fmt(this.Z)} ist jetzt markiert`;
      }
      a.popup(what, sub, 'plain');
      this.result = 'miss';
      this.phase = 'landed';
    }
    this.phaseT = 0;
    this.updateHud(true);
  }

  startWalk() {
    super.startWalk();
    this.walkTo = this.X(this.L);
    this.setMood('happy');
  }

  arrive() {
    this.count++;
    this.total++;
    this.S = this.L;
    for (const arc of this.arcs) arc.cur = false;
    if (this.arcs.length > 3) this.arcs.shift();
    this.updateHud(true);
    if (this.count >= this.goal) {
      if (!this.trip) return this.over();
      return this.stage().finale ? this.finaleEnd() : this.nextStage();
    }
    this.newRound();
  }

  // ---------- Eingabe ----------
  pointerDown(e) {
    if (this.phase === 'estimate') {
      this.estimateAt(this.cam.wx(e.clientX) / this.cfg.u);
      return;
    }
    super.pointerDown(e);
  }
  pointerMove() {}

  key(e, down) {
    const k = e.key;
    if (down && (this.phase === 'calc' || this.phase === 'task')) {
      if (/^\d$/.test(k)) { this.keyInput(k); return true; }
      if (k === 'Backspace') { this.keyInput('del'); return true; }
      if (k === 'Enter') { this.keyInput('ok'); return true; }
      return e.code === 'Space';
    }
    if (down && this.phase === 'feedback' && (k === 'Enter' || e.code === 'Space')) { if (!e.repeat) this.next(); return true; }
    if (this.phase === 'estimate') {
      if (!down) return e.code === 'Space';
      const c = this.cfg;
      if (this.keyMark == null) this.keyMark = this.S + this.face * c.dot * (this.R <= 20 ? 3 : 2);
      const stp = (e.shiftKey ? 5 : 1) * c.step * (this.R >= 100 ? 2 : 1);
      if (k === 'ArrowRight') { this.keyMark = clamp(this.keyMark + stp, 0, this.R); return true; }
      if (k === 'ArrowLeft') { this.keyMark = clamp(this.keyMark - stp, 0, this.R); return true; }
      if ((k === 'Enter' || e.code === 'Space') && !e.repeat) { this.estimateAt(this.keyMark); return true; }
      return false;
    }
    if (this.phase === 'estDone' || this.phase === 'calcDone' || this.phase === 'landedTask') return e.code === 'Space';
    return super.key(e, down);
  }

  // ---------- Ablauf ----------
  preUpdate(dt) {
    if (this.phase === 'stage') this.stageUpdate();
    if (this.phase === 'celebrate') this.celebrateUpdate();
    this.updateFireworks(dt);
    if (this.phase === 'intro' && this.phaseT > 1.2) { this.phaseT = 0; this.newRound(); }
    if (this.phase === 'estDone' && this.estMark && !this.estMark.told && this.phaseT >= EST_FLY) this.estReveal();
    if (this.phase === 'estDone' && this.phaseT > EST_FLY + 1.4) { this.phase = 'aim'; this.phaseT = 0; }
    if (this.phase === 'landedTask' && this.phaseT > 0.9) { this.phase = 'task'; this.phaseT = 0; this.openPanel('task'); }
    if (this.split) this.split.t += dt;
  }

  helpFrac() {
    const h = this.st.help;
    return h === 'full' ? 1 : h === 'part' ? 0.35 : 0;
  }

  // Sprungweite beim Loslassen: zählt beim Halten gleichmäßig hoch, mit einem Schritt beginnend,
  // bis zum oberen Ende des Bands, dann wieder runter zum unteren Ende, wieder hoch und so fort.
  // Jede Zahl steht gleich lang da, die Wendezahlen einmal pro Runde.
  countNow() {
    const c = this.cfg;
    const hi = this.swHi || Math.round(this.space(this.face) / c.step) + 3;
    const lo = Math.min(this.swLo || 1, hi);
    const x = this.hold * c.rate;
    let steps;
    if (x < hi) steps = 1 + Math.floor(x);
    else {
      const D = hi - lo;
      if (D <= 0) steps = hi;
      else {
        const u = (x - hi) % (2 * D);
        steps = u < D ? hi - 1 - Math.floor(u) : lo + 1 + Math.floor(u - D);
      }
    }
    return steps * c.step;
  }

  // Abschussgeschwindigkeit, mit der der Pfeil genau bei Startzahl ± n landet (über die Hügel hinweg)
  vFor(n) {
    let v = this.vCache.get(n);
    if (v != null) return v;
    const tx = this.X(this.S + this.face * n);
    let lo = 0.5, hi = 80;
    for (let i = 0; i < 28; i++) {
      const mid = (lo + hi) / 2;
      if ((this.sim(FIX_ANG, mid, 0) - tx) * this.face < 0) lo = mid; else hi = mid;
    }
    v = (lo + hi) / 2;
    this.vCache.set(n, v);
    return v;
  }

  aimV() { return this.vFor(this.countNow()); }
  drawFrac() { return this.holding ? clamp(0.12 + (0.88 * this.countNow()) / (this.cfg.maxJ * 1.1), 0, 1) : 0; }
  aimHint() {
    return this.st.help === 'count'
      ? 'Gedrückt halten: Die Weite zählt hoch und wieder runter. Bei der richtigen Zahl loslassen. (Leertaste geht auch)'
      : 'Gedrückt halten: Der Bogen spannt sich mehr und wieder weniger. Im richtigen Moment loslassen. (Leertaste geht auch)';
  }

  shoot() {
    const n = this.countNow();
    this.shotCount = this.st.help === 'count' ? n : null;
    this.shotAt = this.time;
    this.fire(FIX_ANG, this.vFor(n), this.drawFrac());
  }

  update(dt) {
    this.preUpdate(dt);
    super.update(dt);
    if (this.phase === 'aim' && this.holding && this.st.help === 'count') {
      const n = this.countNow();
      if (this.lastCount != null && n !== this.lastCount) this.app.sound.tick(n > this.lastCount);
      this.lastCount = n;
    } else this.lastCount = null;
  }

  // Zahl über dem Schützen: läuft beim Spannen mit, bleibt nach dem Schuss kurz stehen
  drawTop(ctx, cam) {
    this.drawFireworks(ctx, cam);
    this.drawEstimate(ctx, cam);
    if (this.st.help !== 'count') return;
    let n = null, alpha = 1;
    if (this.phase === 'aim' && this.holding) n = this.countNow();
    else if (this.shotCount != null && (this.phase === 'flight' || this.phase === 'landed')) {
      n = this.shotCount;
      alpha = clamp(1 - (this.time - this.shotAt - 1.2) / 0.6, 0, 1);
    }
    if (n == null || alpha <= 0) return;
    const sign = this.face > 0 ? '+' : '−';
    const txt = `${sign}${fmt(n)}`;
    const fs = clamp(cam.s * 0.75, 20, 40);
    const x = cam.sx(this.ax), y = cam.sy(this.ay + 3.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `900 ${Math.round(fs)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = Math.max(ctx.measureText(txt).width + fs * 0.9, fs * 2.2);
    const h = fs * 1.35;
    ctx.fillStyle = 'rgba(20,25,35,0.22)';
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - h / 2 + 3, w, h, h / 2) : ctx.rect(x - w / 2, y - h / 2 + 3, w, h); ctx.fill();
    ctx.fillStyle = '#ff7a2f';
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2) : ctx.rect(x - w / 2, y - h / 2, w, h); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(txt, x, y + 1);
    ctx.restore();
  }

  camFocus() {
    const f = this.face;
    const pts = [this.ax + f * 34];
    if (this.showTarget && this.zone) pts.push(this.zone.x + f * (this.zone.w + 5));
    if (this.estMark) pts.push(this.X(this.estMark.n) + f * 3);
    for (const s of this.stuck) if ((s.x - this.ax) * f > 0) pts.push(s.x + f * 3);
    return pts;
  }

  camGy(W, H) {
    const base = W < H ? 0.62 : 0.6;
    if ($('#mpanel').hidden) return base;
    const ph = $('#mpanel').getBoundingClientRect().height;
    return Math.min(base, (H - ph - 70) / H);
  }

  // ---------- Ende ----------
  maxScore() {
    return this.goal * (2 + (this.st.flow === 'aim' ? 0 : 1) + (this.st.target === 'estimate' ? 1 : 0));
  }

  over() {
    this.phase = 'over';
    const a = this.app;
    const max = this.maxScore();
    const key = `${this.R}-${this.st.dir}-${this.st.flow}-${this.st.labels}-${this.st.target}`;
    const prev = a.store.mathBest[key] || 0;
    if (this.score > prev) a.store.mathBest[key] = this.score;
    a.save();
    a.hint('');
    const ratio = this.score / max;
    const stars = [0.35, 0.55, 0.75].filter((r) => ratio >= r).length;
    $('#r-title').textContent = `Zahlenstrahl bis ${fmt(this.R)}`;
    $('#r-score').textContent = this.score;
    $('#r-max').textContent = `von ${max}`;
    const parts = [`${this.goal} Ziele · ${this.bulls} genau getroffen`];
    if (this.ests) parts.push(`gut geschätzt: ${this.estOk} von ${this.ests}`);
    if (this.tasks) parts.push(`richtig gerechnet: ${this.correct} von ${this.tasks}`);
    if (this.score > prev && prev > 0) parts.push('neuer Rekord!');
    $('#r-detail').textContent = parts.join(' · ');
    $('#r-face').hidden = true;
    $('#r-stars').hidden = false;
    const starEls = $('#r-stars').children;
    for (let k = 0; k < 3; k++) {
      starEls[k].classList.remove('on');
      if (k < stars) setTimeout(() => { starEls[k].classList.add('on'); a.sound.star(k); }, 400 + k * 350);
    }
    $('#r-msg').textContent = stars >= 2 ? 'Stark geschätzt und gut gezielt!' : 'Übung macht den Meisterschützen.';
    const nx = $('#r-next');
    nx.hidden = false;
    nx.textContent = 'Einstellungen';
    nx.onclick = () => { a.sound.click(); a.openFree(); };
    const ag = $('#r-again');
    ag.textContent = 'Nochmal';
    ag.onclick = () => { a.sound.click(); this.start({ ...this.st }); };
    $('#r-menu').onclick = () => { a.sound.click(); a.toMenu(); };
    $('#mpanel').hidden = true;
    a.showScreen('result');
  }

  // ---------- HUD ----------
  updateHud(force) {
    if (!this.cfg) return;
    const op = this.dir > 0 ? '+' : '−';
    let txt;
    if (this.phase === 'intro') txt = `Start bei ${fmt(this.S)}`;
    else if (this.phase === 'calc') txt = `Rechne: ${fmt(this.S)} ${op} ${fmt(this.B)}`;
    else if (this.phase === 'estimate') txt = `Wo liegt die ${fmt(this.Z)}?`;
    else if (this.Z != null) txt = `Triff die ${fmt(this.Z)}`;
    else txt = `Start bei ${fmt(this.S)}`;
    const st = this.stage();
    const stTxt = st ? `${st.finale ? 'Großes Finale' : this.theme.name} · bis ${fmt(this.R)}` : '';
    const key = `${txt}|${this.score}|${this.count}|${stTxt}`;
    if (!force && key === this.hudKey) return;
    this.hudKey = key;
    $('#m-task').textContent = txt;
    const sp = $('#m-stage');
    if (sp) { sp.hidden = !st; sp.textContent = stTxt; }
    $('#m-score').textContent = this.score;
    let html = '';
    for (let i = 0; i < this.goal; i++) html += `<span class="dot ${i < this.count ? 'used' : ''}"></span>`;
    $('#m-arrows').innerHTML = html;
  }

  // ---------- Darstellung ----------
  // Punkt auf dem Strahl (Weltkoordinaten), knapp über dem Boden
  LP(n) { const x = this.X(n); return [x, this.terrain.h(x) + 0.06]; }

  drawOverlay(ctx, cam) {
    const c = this.cfg, R = this.R, T = this.terrain;
    const k = cam.s;
    const mode = this.st.labels || 'half';
    // sichtbarer Bereich
    const wx0 = cam.wx(-40), wx1 = cam.wx(cam.W + 40);
    const n0 = Math.max(0, Math.floor(wx0 / c.u)), n1 = Math.min(R, Math.ceil(wx1 / c.u));
    const xa = Math.max(this.X(0), wx0), xb = Math.min(this.X(R) + 1.6, wx1);
    const fs = clamp(k * 0.5, 12, 22);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Linie entlang des Geländes
    if (xb > xa) {
      const path = () => {
        ctx.beginPath();
        const N = Math.max(8, Math.ceil(((xb - xa) * k) / 8));
        for (let i = 0; i <= N; i++) {
          const x = lerp(xa, xb, i / N);
          const sx = cam.sx(x), sy = cam.sy(T.h(x) + 0.06);
          i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
        }
      };
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = clamp(k * 0.13, 4, 7);
      path(); ctx.stroke();
      ctx.strokeStyle = '#2b2f3a';
      ctx.lineWidth = clamp(k * 0.07, 2, 3.5);
      path(); ctx.stroke();
      // Pfeilspitze am Ende
      if (this.X(R) + 1.6 <= wx1) {
        const ex = this.X(R) + 1.6, ey = T.h(ex) + 0.06;
        const p = [cam.sx(ex), cam.sy(ey)];
        const sl = T.slope(ex);
        const ang = Math.atan2(-sl, 1);
        const ah = Math.max(7, k * 0.3);
        ctx.fillStyle = '#2b2f3a';
        ctx.save();
        ctx.translate(p[0], p[1]);
        ctx.rotate(ang);
        ctx.beginPath(); ctx.moveTo(ah * 1.2, 0); ctx.lineTo(-ah * 0.3, -ah * 0.65); ctx.lineTo(-ah * 0.3, ah * 0.65); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
    // Striche und Markierungspunkte
    ctx.strokeStyle = '#2b2f3a';
    for (let n = Math.ceil(n0 / c.step) * c.step; n <= n1; n += c.step) {
      const [x, y] = this.LP(n);
      const sx = cam.sx(x), sy = cam.sy(y);
      if (mode === 'full') {
        const major = n % c.label === 0;
        const mid = c.mid && n % c.mid === 0;
        if (!major && !mid && c.u * c.step * k < 5) continue;
        if (!major && n % c.fine !== 0) continue;
        const len = major ? fs * 0.6 : mid ? fs * 0.42 : fs * 0.26;
        ctx.lineWidth = major ? 2.4 : mid ? 1.7 : 1.1;
        ctx.beginPath(); ctx.moveTo(sx, sy - len * 0.35); ctx.lineTo(sx, sy + len); ctx.stroke();
      } else if (mode === 'half' && n % c.dot === 0) {
        const big = n % c.dotMid === 0;
        const r = big ? clamp(k * 0.15, 4, 7) : clamp(k * 0.08, 2.4, 4);
        ctx.fillStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.fill(); ctx.stroke();
      }
    }
    // Teilbögen (Tipp)
    if (this.split) {
      this.split.parts.forEach(([a, b], i) => {
        const prog = clamp((this.split.t - i * 0.45) / 0.45, 0, 1);
        if (prog <= 0) return;
        const span = Math.abs(this.X(b) - this.X(a));
        const h = Math.max(0.35, Math.min(span * 0.22, 2.2));
        const op = b > a ? '+' : '−';
        this.drawCleanArc(ctx, cam, a, b, h, '#2f9fe0', prog, `${op}${fmt(Math.abs(b - a))}`, 0.9);
      });
    }
    // Sprünge (Bögen am Rechenstrich)
    for (const arc of this.arcs) {
      const span = Math.abs(this.X(arc.to) - this.X(arc.from));
      const h = Math.max(0.6, Math.min(span * 0.28, 6));
      const prog = arc.cur ? clamp((this.time - arc.born) / 0.6, 0, 1) : 1;
      this.drawCleanArc(ctx, cam, arc.from, arc.to, h, arc.cur ? '#ff7a2f' : '#ffffff', prog, arc.label, arc.cur ? 1 : 0.6);
    }
    // Beschriftung
    const labels = new Map();
    if (mode === 'full') for (let n = Math.ceil(n0 / c.label) * c.label; n <= n1; n += c.label) labels.set(n, null);
    else if (mode === 'half') for (let n = Math.ceil(n0 / c.anchor) * c.anchor; n <= n1; n += c.anchor) labels.set(n, null);
    for (const [n] of this.revealed) if (n >= n0 - 1 && n <= n1 + 1) labels.set(n, 'land');
    if (this.estMark && this.estMark.told !== false) labels.set(this.estMark.n, this.estMark.ok ? 'estOk' : 'est');
    labels.set(this.S, 'start');
    if (this.showTarget && this.Z != null && this.time >= this.zone.born) labels.set(this.Z, labels.get(this.Z) === 'land' ? 'hit' : 'target');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [n, kind] of labels) if (!kind) this.label(ctx, cam, n, n % c.strong === 0 ? fs * 1.12 : fs, n % c.strong === 0 ? 'strong' : null);
    for (const [n, kind] of labels) if (kind) this.label(ctx, cam, n, fs * 1.06, kind);
    // Schätz-Markierung per Tastatur (die Fahne schwebt darüber)
    if (this.phase === 'estimate' && this.keyMark != null) this.label(ctx, cam, this.keyMark, fs * 1.06, 'est');
    ctx.restore();
  }

  // ---------- Schätzen: Fahne „Zielzahl?“ ----------
  // Größe der schwebenden Fahne (Pixel, Höhe des Tuchs)
  hoverFh(cam) { return clamp(Math.min(cam.W, cam.H) * 0.075, 30, 54); }
  // Fahne beim Planen auf dem Strahl (kleiner, Stange kürzer als bei der echten Zielfahne)
  plantFh(cam) { return Math.max(18, cam.s * 0.65); }

  // Wo die Fahne schwebt (Weltkoordinaten, Fuß der Stange): über dem Strahl vor dem Schützen,
  // leicht pendelnd; mit den Pfeiltasten direkt über der gewählten Stelle
  estHover(cam) {
    if (this.keyMark != null) {
      const [x, y] = this.LP(this.keyMark);
      return [x, y + 0.5 + (6 + Math.sin(this.time * 3) * 3) / cam.s];
    }
    const W = cam.W, H = cam.H;
    const ax = clamp(cam.sx(this.ax), 0, W);
    const sx = (this.face > 0 ? (ax + W) / 2 : ax / 2) + Math.sin(this.time * 0.8) * W * 0.05;
    const sy = H * 0.32 + Math.sin(this.time * 2.2) * 6;
    return [cam.wx(sx), cam.y + (cam.H * cam.gy - sy) / cam.s];
  }

  drawEstimate(ctx, cam) {
    if (this.st.target !== 'estimate' || this.Z == null) return;
    const txt = `${fmt(this.Z)}?`;
    if (this.phase === 'estimate') {
      const fh = this.hoverFh(cam);
      const [x, y] = this.estHover(cam);
      const bx = cam.sx(x), by = cam.sy(y);
      // erst einblenden, wenn der Name der Landschaft verschwunden ist
      const fadeIn = clamp((this.time - (this.quietUntil || 0)) / 0.4, 0, 1);
      if (fadeIn <= 0) return;
      ctx.save();
      ctx.globalAlpha = fadeIn;
      this.bigFlag(ctx, bx, by, fh, fh * 2.3, txt, '#ffc428', '#2a2000', fadeIn);
      // Hinweis: nach unten auf den Strahl tippen
      if (this.keyMark == null) {
        const b = Math.abs(Math.sin(this.time * 3.2)) * fh * 0.22;
        ctx.save();
        ctx.fillStyle = '#ffc428';
        ctx.strokeStyle = 'rgba(42,32,0,0.55)';
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';
        for (let i = 0; i < 2; i++) {
          const yy = by + fh * (0.35 + i * 0.5) + b;
          const w = fh * 0.42;
          ctx.beginPath(); ctx.moveTo(bx - w, yy); ctx.lineTo(bx, yy + w * 0.75); ctx.lineTo(bx + w, yy); ctx.lineTo(bx + w * 0.62, yy - w * 0.28); ctx.lineTo(bx, yy + w * 0.2); ctx.lineTo(bx - w * 0.62, yy - w * 0.28); ctx.closePath();
          ctx.globalAlpha = (i ? 0.6 : 1) * fadeIn;
          ctx.stroke(); ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
      return;
    }
    const m = this.estMark;
    if (!m || this.phase === 'calc' || this.phase === 'calcDone') return;
    // Flug von der Schwebestelle zur getippten Stelle, danach steht sie dort
    const u = easeInOut(clamp((this.time - m.t) / EST_FLY, 0, 1));
    const [lx, ly] = this.LP(m.n);
    const x = lerp(m.fx, lx, u), y = lerp(m.fy, ly, u);
    const fh = lerp(m.fh, this.plantFh(cam), u);
    const pole = lerp(m.fh * 2.3, Math.max(fh + 6, cam.s * 1.2), u);
    const landed = u >= 1;
    const col = !landed ? '#ffc428' : m.ok ? '#46c878' : '#8a64d6';
    const tc = !landed ? '#2a2000' : '#ffffff';
    // nach dem Aufdecken etwas zurücknehmen, damit der Schuss im Blick bleibt
    const alpha = this.phase === 'estDone' ? 1 : 0.8;
    this.bigFlag(ctx, cam.sx(x), cam.sy(y), fh, pole, txt, col, tc, alpha);
  }

  // Fahne mit Stange, Fuß bei (bx, by) in Pixeln; fh: Höhe des Tuchs, pole: Länge der Stange
  bigFlag(ctx, bx, by, fh, pole, txt, col, tc, alpha) {
    const fx = this.face;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.font = `900 ${Math.round(fh * 0.66)}px ${FONT}`;
    const fw = Math.max(fh * 1.7, ctx.measureText(txt).width + fh * 0.8);
    const top = by - pole;
    // Stange
    ctx.strokeStyle = 'rgba(20,25,35,0.35)';
    ctx.lineWidth = Math.max(3, fh * 0.12) + 2;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, top); ctx.stroke();
    ctx.strokeStyle = '#f4f1ea';
    ctx.lineWidth = Math.max(3, fh * 0.12);
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, top); ctx.stroke();
    // Tuch (weht leicht)
    const wave = Math.sin(this.time * 4) * fh * 0.06;
    const cloth = (dy) => {
      ctx.beginPath();
      ctx.moveTo(bx, top + dy);
      ctx.quadraticCurveTo(bx + fx * fw * 0.5, top + dy + wave, bx + fx * fw, top + dy + wave * 0.5);
      ctx.lineTo(bx + fx * fw, top + dy + fh + wave * 0.5);
      ctx.quadraticCurveTo(bx + fx * fw * 0.5, top + dy + fh + wave, bx, top + dy + fh);
      ctx.closePath();
    };
    ctx.fillStyle = 'rgba(20,25,35,0.22)';
    cloth(3); ctx.fill();
    ctx.fillStyle = col;
    cloth(0); ctx.fill();
    ctx.fillStyle = tc;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, bx + (fx * fw) / 2, top + fh / 2 + wave * 0.7 + 1);
    // Knauf
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(bx, top - 1, Math.max(2.5, fh * 0.09), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Zielbereich auf dem Strahl (nur wenn sichtbar)
  drawZone(ctx, cam, alpha) {
    if (!this.showTarget || this.Z == null) return;
    const c = this.cfg, T = this.terrain;
    const k = cam.s;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    const band = (xa, xb, col, w) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      const n = Math.max(4, Math.ceil(((xb - xa) * k) / 6));
      for (let i = 0; i <= n; i++) {
        const x = lerp(xa, xb, i / n);
        const sx = cam.sx(x), sy = cam.sy(T.h(x) + 0.06);
        i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
      }
      ctx.stroke();
    };
    const w = clamp(k * 0.26, 6, 11);
    const zx = this.X(this.Z), half = c.step * 0.5 * c.u;
    band(zx - this.zone.w, zx + this.zone.w, 'rgba(70,190,115,0.85)', w);
    band(zx - half, zx + half, '#ffc428', w * 1.1);
    // Fähnchen mit der Zielzahl
    const [x, y] = this.LP(this.Z);
    const base = [cam.sx(x), cam.sy(y)], top = [cam.sx(x), cam.sy(y + 2.4)];
    ctx.strokeStyle = '#f2f2f2';
    ctx.lineWidth = Math.max(2, k * 0.07);
    ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(top[0], top[1]); ctx.stroke();
    const fw = Math.max(30, k * 1.25), fh = Math.max(20, k * 0.75);
    const wave = Math.sin(this.time * 4) * fh * 0.06;
    const fx = this.face;
    ctx.fillStyle = '#ffc428';
    ctx.beginPath();
    ctx.moveTo(top[0], top[1]);
    ctx.quadraticCurveTo(top[0] + fx * fw * 0.5, top[1] + wave, top[0] + fx * fw, top[1] + wave * 0.5);
    ctx.lineTo(top[0] + fx * fw, top[1] + fh + wave * 0.5);
    ctx.quadraticCurveTo(top[0] + fx * fw * 0.5, top[1] + fh + wave, top[0], top[1] + fh);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2a2000';
    ctx.font = `800 ${Math.round(fh * 0.62)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fmt(this.Z), top[0] + (fx * fw) / 2, top[1] + fh / 2 + wave * 0.7);
    ctx.restore();
  }

  label(ctx, cam, n, fs, kind) {
    const [x, y] = this.LP(n);
    const sx = cam.sx(x);
    const sy = cam.sy(y) + fs * 1.25;
    const txt = fmt(n);
    ctx.font = `800 ${Math.round(fs)}px ${FONT}`;
    const w = ctx.measureText(txt).width + fs * 0.7;
    const h = fs * 1.3;
    const col = {
      start: '#ff7a2f', target: '#ffc428', hit: '#46c878', land: '#2f9fe0', est: '#8a64d6', estOk: '#46c878', strong: '#3a4252',
    }[kind] || 'rgba(255,252,244,0.92)';
    ctx.fillStyle = 'rgba(20,25,35,0.18)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(sx - w / 2, sy - h / 2 + 2, w, h, h / 2); else ctx.rect(sx - w / 2, sy - h / 2 + 2, w, h);
    ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(sx - w / 2, sy - h / 2, w, h, h / 2); else ctx.rect(sx - w / 2, sy - h / 2, w, h);
    ctx.fill();
    ctx.fillStyle = kind === 'target' ? '#2a2000' : kind ? '#ffffff' : '#2b2f3a';
    ctx.fillText(txt, sx, sy + 1);
    // kleine Verbindung zum Strahl
    if (kind && kind !== 'strong') {
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx, cam.sy(y) + 3); ctx.lineTo(sx, sy - h / 2); ctx.stroke();
    }
  }

  drawCleanArc(ctx, cam, na, nb, h, color, prog, label, alpha) {
    const T = this.terrain;
    const xa = this.X(na), xb = this.X(nb);
    const ya = T.h(xa) + 0.06, yb = T.h(xb) + 0.06;
    const N = 40;
    const pts = [];
    const nEnd = Math.max(2, Math.round(N * prog));
    for (let i = 0; i <= nEnd; i++) {
      const t = i / N;
      pts.push([cam.sx(lerp(xa, xb, t)), cam.sy(lerp(ya, yb, t) + 4 * h * t * (1 - t))]);
    }
    if (pts.length < 2) return;
    const k = cam.s;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(20,25,35,0.35)';
    ctx.lineWidth = Math.max(4, k * 0.11) + 3;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(4, k * 0.11);
    ctx.stroke();
    if (prog >= 1) {
      const a = pts[pts.length - 1], b = pts[pts.length - 3] || pts[0];
      let vx = a[0] - b[0], vy = a[1] - b[1];
      const l = Math.hypot(vx, vy) || 1;
      vx /= l; vy /= l;
      const s = Math.max(8, k * 0.3);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(a[0] + vx * s * 0.3, a[1] + vy * s * 0.3);
      ctx.lineTo(a[0] - vx * s - vy * s * 0.6, a[1] - vy * s + vx * s * 0.6);
      ctx.lineTo(a[0] - vx * s + vy * s * 0.6, a[1] - vy * s - vx * s * 0.6);
      ctx.closePath();
      ctx.fill();
    }
    if (label && prog >= 1) {
      const t = 0.5;
      const top = [cam.sx(lerp(xa, xb, t)), cam.sy(lerp(ya, yb, t) + h)];
      const fs = clamp(k * 0.5, 13, 26);
      ctx.font = `800 ${Math.round(fs)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const w = ctx.measureText(label).width + fs * 0.8;
      const hh = fs * 1.3;
      const y = top[1] - hh * 0.75;
      ctx.fillStyle = color === '#ffffff' ? 'rgba(255,255,255,0.94)' : color;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(top[0] - w / 2, y - hh / 2, w, hh, hh / 2);
      else ctx.rect(top[0] - w / 2, y - hh / 2, w, hh);
      ctx.fill();
      ctx.fillStyle = color === '#ffffff' ? '#24303f' : '#ffffff';
      ctx.fillText(label, top[0], y + 1);
    }
    ctx.restore();
  }
}
