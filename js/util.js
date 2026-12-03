// Kleine Hilfsfunktionen: Mathe, Zufall, Rauschen, Farben

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Deterministischer Zufallsgenerator (mulberry32)
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 1D-Value-Noise
export function makeNoise(rand) {
  const p = new Float32Array(256);
  for (let i = 0; i < 256; i++) p[i] = rand();
  return (x) => {
    const i = Math.floor(x);
    const f = x - i;
    const a = p[i & 255];
    const b = p[(i + 1) & 255];
    const u = f * f * (3 - 2 * f);
    return a + (b - a) * u;
  };
}

export function fbm(noise, x, oct = 3) {
  let s = 0, amp = 0.5, fr = 1, n = 0;
  for (let i = 0; i < oct; i++) {
    s += noise(x * fr + i * 17.3) * amp;
    n += amp;
    amp *= 0.5;
    fr *= 2.03;
  }
  return s / n;
}

// ---------- Farben ----------
const cache = new Map();
export function hex(h) {
  let c = cache.get(h);
  if (c) return c;
  let s = h.replace('#', '');
  if (s.length === 3) s = s.split('').map((x) => x + x).join('');
  c = [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  cache.set(h, c);
  return c;
}
const toArr = (c) => (typeof c === 'string' ? hex(c) : c);

export function mixc(a, b, t) {
  const A = toArr(a), B = toArr(b);
  return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
}
export function css(c, alpha) {
  const A = toArr(c);
  if (alpha === undefined) return `rgb(${A[0] | 0},${A[1] | 0},${A[2] | 0})`;
  return `rgba(${A[0] | 0},${A[1] | 0},${A[2] | 0},${alpha})`;
}
export function mix(a, b, t, alpha) {
  return css(mixc(a, b, t), alpha);
}
// Abdunkeln / Aufhellen
export function shade(c, amt) {
  return amt < 0 ? mixc(c, [0, 0, 0], -amt) : mixc(c, [255, 255, 255], amt);
}
