// duo/tree.js — sends only what changed. A tree is plain data; diff() says what is different from what the other side
// already has, merge() puts that into its copy. Short lists of numbers go whole. Plus tracks: positions that arrive
// twenty times a second, played back smoothly a moment behind.
const isObj = (v) => v !== null && typeof v === 'object', clone = (v) => (isObj(v) ? (Array.isArray(v) ? v.map(clone) : Object.fromEntries(Object.entries(v).map(([k, q]) => [k, clone(q)]))) : v), same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
export { clone };
/** What has to be sent to turn old into now. undefined: nothing. old is brought up to date on the way. null means gone. */
export function diff(old, now) {
  let out; const put = (k, v) => { (out ||= {})[k] = v; };
  for (const k in now) {
    const v = now[k]; if (v === undefined) continue; if (!isObj(v)) { if (old[k] !== v) { old[k] = v; put(k, v); } continue; }
    if (Array.isArray(v)) { if (!Array.isArray(old[k]) || !same(old[k], v)) { old[k] = v.slice(); put(k, v); } continue; }
    if (!isObj(old[k]) || Array.isArray(old[k])) { old[k] = clone(v); put(k, clone(v)); continue; } const d = diff(old[k], v); if (d) put(k, d);
  }
  for (const k in old) if (now[k] === undefined || !(k in now)) { delete old[k]; put(k, null); } return out;
}
export function merge(into, d) { for (const k in d) { const v = d[k]; if (v === null) delete into[k]; else if (isObj(v) && !Array.isArray(v) && isObj(into[k]) && !Array.isArray(into[k])) merge(into[k], v); else into[k] = clone(v); } return into; }

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** Numbers that move. turn: which of them are angles. quat: where four-number turns start. */
export function makeTrack({ turn = [], quat = [] } = {}) {
  const S = []; const out = [];
  return {
    S, clear() { S.length = 0; }, get last() { return S[S.length - 1]?.[1]; }, get still() { return S.length < 2; },
    /** Nothing arrives while a thing is still, so the moment before it moves again is written in first. */
    push(T, a) { const e = S[S.length - 1]; if (e && T <= e[0]) { e[1] = a; return; } if (e && T - e[0] > 0.09) S.push([T - 0.05, e[1]]); S.push([T, a]); if (S.length > 40) S.shift(); },
    at(t) {
      if (!S.length) return null; while (S.length > 2 && S[1][0] <= t) S.shift(); const A = S[0], B = S[1]; if (!B || t <= A[0]) return A[1]; const k = Math.min(1, (t - A[0]) / (B[0] - A[0])), a = A[1], b = B[1]; if (a.length !== b.length) return k < 0.5 ? a : b;
      out.length = a.length; for (let i = 0; i < a.length; i++) out[i] = a[i] + (b[i] - a[i]) * k; for (const i of turn) out[i] = a[i] + wrap(b[i] - a[i]) * k;
      for (const i of quat) { const s = a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3] < 0 ? -1 : 1; let l = 0; for (let j = i; j < i + 4; j++) { out[j] = a[j] + (b[j] * s - a[j]) * k; l += out[j] * out[j]; } l = Math.sqrt(l) || 1; for (let j = i; j < i + 4; j++) out[j] /= l; } return out;
    },
  };
}

/** The other computer's clock, played back a little late: late enough that the next packet is nearly always here already. */
export function makeClock() {
  let best = null, late = 0.03, t = null; const now = () => performance.now() / 1000;
  return {
    get delay() { return Math.min(0.4, Math.max(0.07, 0.055 + late * 1.15)); },
    heard(T) { const o = T - now(); if (best === null || o > best || best - o > 3) best = o; else best -= 0.0004; const l = best - o; late = l > late ? l : Math.max(0.005, late * 0.985 + l * 0.015); },
    /** Move on by dt and say what time it is over there, as drawn here. */
    step(dt) { if (best === null) return -1; const want = now() + best - this.delay; if (t === null || Math.abs(want - t) > 0.6) t = want; else t += Math.max(0, dt + (want - t) * 0.06); return t; },
    get t() { return t ?? -1; }, reset() { best = null; t = null; },
  };
}
