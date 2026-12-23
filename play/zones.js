// play/zones.js: ?zones=1. Every place where E or Space does something because of where you stand, drawn flat on the ground. A debug view:
// play/main.js only loads this file when the address asks for it, so it costs nothing otherwise, and nothing in the game reads it.
//
// The zones are not copied from the code that has them. It puts the player's place (st.x, st.z) on every spot of a grid for a moment, asks the
// same sources play/pick.js asks what they would offer there, and puts him back. So what is drawn is what the game does, also after a change.
// It asks as if his hands are empty and he is on foot: with something in his arms play/pick.js offers nothing at all.
//
//   const Z = makeZones({ scene, me, sources, build: () => build, fence: () => fence, load: () => haul.load, y: (x, z) => ground, free: (x, z) => can he stand there });
//   Z.scan({ x, z, r, step }) -> D     one look at a square of 2r ft.   Z.show(D)   draws it.   Z.draw(dt)   once a frame: a fresh one round the player now and then
//   Z.count(D) -> { zones, pairs, crowd, rneed }      plain numbers: dev/zones-look.mjs prints them
import * as THREE from 'three';
import { rate } from './pick.js';
import { makePoints, REACH } from '../duo/points.js';
import { openFor, openBare, FIRST } from '../fence/temphands.js';

const { floor, hypot, max, min, sin, cos, PI, round } = Math;
/** What sort of thing it is, by its key. work: what Space starts, at a hole, a post or along a stretch. */
export const SORT = { tool: '#2f7bff', machine: '#a24bff', material: '#ffb02e', work: '#19d3c5', other: '#ffffff' };
const sortOf = (k) => (/^(tool|mh:barrow)/.test(k) ? 'tool' : /^(in:|rear|ramps|ride|forks)/.test(k) ? 'machine' : /^(loose|strip|spare|shed|mh:pick)/.test(k) ? 'material' : 'other'), ALONG = new Set(['snip', 'unrail', 'down', 'scrap']), R2 = (v) => round(v * 100) / 100;

export function makeZones({ scene, me, sources, build, fence, load, y, free }) {
  const st = me.state, root = new THREE.Group(); root.name = 'zones'; scene.add(root); let wait = 0, lines = [];
  /** Where Space works from here, in reach. Temp fence has no list of work: what is in his hands decides, so every spot for every kind of material. */
  function work(spots, along, PT, x, z) {
    const L = []; for (const o of spots) if (hypot(o.x - x, o.z - z) < o.r) L.push(o);
    for (const q of along) for (const o of PT.of(q, q.kind) || []) if (hypot(o.x - x, o.z - z) < (o.r || REACH)) L.push({ key: `work:${o.id}`, x: o.x, z: o.z, r: o.r || REACH, say: o.say || q.kind, kind: q.kind }); return L;
  }
  function spotsOf() {
    const f = fence(), B = build(), along = []; let spots = []; if (f.spec.temp) { for (const k of [...FIRST, null]) for (const S of k ? openFor(f, k) : openBare(f)) spots.push({ key: `work:${S.key}`, x: S.mx, z: S.mz, r: S.r, say: S.say, kind: S.kind }); return { spots, along }; }
    for (const o of B.spotsNow || []) if (ALONG.has(o.q.kind)) { if (!along.includes(o.q)) along.push(o.q); } else spots.push({ key: `work:${o.id}`, x: o.x, z: o.z, r: o.r || REACH, say: o.say || o.q.kind, kind: o.q.kind }); return { spots, along };
  }
  const Z = {
    on: true, last: null,
    scan({ x = st.x, z = st.z, r = 45, step = 0.5 } = {}) {
      const n = round(2 * r / step), x0 = x - r + step / 2, z0 = z - r + step / 2, zones = new Map(), D = { x0, z0, step, n, zones: [], at: new Array(n * n).fill(null), free: new Uint8Array(n * n) }, was = [st.x, st.z], { spots, along } = spotsOf(), PT = makePoints({ fence: fence(), holes: () => [], marks: () => [], st });
      const put = (i, c, key, kind) => {
        let o = zones.get(key); if (!o) zones.set(key, o = { key, kind, sort: kind === 'Space' ? 'work' : sortOf(key), say: c.say, what: c.kind || '', x: c.x, z: c.z, w: c.w || 0, cells: [], in: new Uint8Array(n * n) });
        o.in[i] = 1; o.cells.push(i); (D.at[i] ||= []).push({ o, c });
      };
      try {
        for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) {
          st.x = x0 + k * step; st.z = z0 + j * step; D.free[i] = free(st.x, st.z) ? 1 : 0;
          for (const S of sources()) for (const c of S || []) if (c && c.k !== 'Space' && !c.dead && !c.idle) put(i, c, c.key, 'E');
          for (const c of work(spots, along, PT, st.x, st.z)) put(i, { ...c, near: 4 }, c.key, 'Space');
        }
      } finally { [st.x, st.z] = was; }
      for (const o of zones.values()) { let a = 0, b = 0; for (const i of o.cells) { a += i % n; b += floor(i / n); } o.mx = x0 + a / o.cells.length * step; o.mz = z0 + b / o.cells.length * step; } D.zones = [...zones.values()]; return D;
    },
    /** Sq ft of every zone, every two that overlap, how many you are in at once, and where turning round is not enough: only R gets you that one there. */
    count(D) {
      const A = D.step * D.step, zs = D.zones, pairs = [], crowd = { E: [], Space: [] }, stuck = new Map(), open = new Map(); let need = 0, any = 0;
      for (let a = 0; a < zs.length; a++) for (let b = a + 1; b < zs.length; b++) { let m = 0; const [p, q] = zs[a].cells.length < zs[b].cells.length ? [zs[a], zs[b]] : [zs[b], zs[a]]; for (const i of p.cells) if (q.in[i] && D.free[i]) m++; if (m) pairs.push({ a: p.key, b: q.key, same: p.kind === q.kind, key: p.kind === q.kind ? p.kind : 'both', sqft: R2(m * A), part: R2(m / max(1, p.cells.filter((i) => D.free[i]).length)), apart: R2(hypot(p.x - q.x, p.z - q.z)) }); }
      D.at.forEach((L, i) => {
        if (!L || !D.free[i]) return; const x = D.x0 + (i % D.n) * D.step, z = D.z0 + floor(i / D.n) * D.step; for (const k of ['E', 'Space']) {
          const M = L.filter((q) => q.o.kind === k); if (!M.length) continue; crowd[k][M.length] = (crowd[k][M.length] || 0) + A; if (k === 'E') any += A; for (const q of M) open.set(q.o, (open.get(q.o) || 0) + A); if (M.length < 2) continue;
          const won = new Set(); for (let h = 0; h < 32; h++) { const t = h / 32 * 2 * PI, fx = -sin(t), fz = -cos(t); let b = null, bs = 1e9; for (const q of M) { const s = rate(q.c, { x, z }, fx, fz); if (s < bs) { bs = s; b = q.o; } } won.add(b); }
          let some = false; for (const q of M) if (!won.has(q.o)) { stuck.set(q.o, (stuck.get(q.o) || 0) + A); some = true; } if (some && k === 'E') need += A;
        }
      });
      return { zones: zs.map((o) => ({ key: o.key, kind: o.kind, sort: o.sort, say: o.say, what: o.what, x: R2(o.x), z: R2(o.z), mx: R2(o.mx), mz: R2(o.mz), sqft: R2(o.cells.length * A), free: R2(open.get(o) || 0), lost: R2((stuck.get(o) || 0) / max(A, open.get(o) || 0)) })), pairs: pairs.sort((p, q) => q.sqft - p.sqft), crowd, reach: R2(any), rneed: R2(need) };
    },
    /** fills: the insides too. */
    show(D, { fills = true, high = 0.12, wide = 0.13 } = {}) {
      Z.clear(); if (!D) return; Z.last = D; const { n, step, x0, z0 } = D, H = (x, z) => y(x, z) + high, flat = (P, colour, opacity, order) => { if (!P.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false, fog: false })); m.renderOrder = order; m.frustumCulled = false; root.add(m); lines.push(m); };
      const quad = (P, a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d), pt = (x, z) => [x, H(x, z), z], bar = (P, ax, az, bx, bz, w) => { const l = hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l * w, nz = (bx - ax) / l * w, ux = (bx - ax) / l * w * 0.6, uz = (bz - az) / l * w * 0.6; quad(P, pt(ax - ux + nx, az - uz + nz), pt(bx + ux + nx, bz + uz + nz), pt(bx + ux - nx, bz + uz - nz), pt(ax - ux - nx, az - uz - nz)); };
      const edge = {}, fill = {}, bad = []; for (const o of D.zones) {
        const E = (edge[o.sort] ||= []), F = (fill[o.sort] ||= []), on = (k, j) => k >= 0 && j >= 0 && k < n && j < n && o.in[j * n + k];
        for (const i of o.cells) { const k = i % n, j = floor(i / n), x = x0 + k * step, z = z0 + j * step, h = step / 2; if (fills && !(k % 2) && !(j % 2)) quad(F, pt(x - h, z - h), pt(x + h * 3, z - h), pt(x + h * 3, z + h * 3), pt(x - h, z + h * 3)); }
        // the edge: half way between a spot that is in it and one that is not
        const k0 = min(...o.cells.map((i) => i % n)) - 1, k1 = o.cells.reduce((a, i) => max(a, i % n), 0), j0 = floor(o.cells[0] / n) - 1, j1 = floor(o.cells.at(-1) / n);
        for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) { const a = on(k, j), b = on(k + 1, j), c = on(k + 1, j + 1), d = on(k, j + 1); if (a === b && b === c && c === d) continue; const x = x0 + k * step, z = z0 + j * step, m = step / 2, S = []; if (!a !== !b) S.push([x + m, z]); if (!b !== !c) S.push([x + step, z + m]); if (!c !== !d) S.push([x + m, z + step]); if (!d !== !a) S.push([x, z + m]); for (let s = 0; s + 1 < S.length; s += 2) bar(E, ...S[s], ...S[s + 1], wide); }
      }
      D.at.forEach((L, i) => { if (!L || L.length < 2) return; const e = L.filter((q) => q.o.kind === 'E').length, s = L.length - e; if (e < 2 && s < 2) return; const k = i % n, j = floor(i / n); if ((k + j) % 4 > 1) return; const x = x0 + k * step, z = z0 + j * step, h = step / 2; quad(bad, pt(x - h, z - h), pt(x + h, z - h), pt(x + h, z + h), pt(x - h, z + h)); });
      for (const k in fill) flat(fill[k], SORT[k], 0.13, 90); flat(bad, '#ff2020', 0.5, 91); for (const k in edge) flat(edge[k], SORT[k], 0.95, 92);
    },
    clear() { for (const m of lines) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } lines = []; Z.last = null; },
    /** In play: a small fresh look round him twice a second. hold: a check draws it itself. */
    hold: false,
    draw(dt) { if (Z.hold || (wait -= dt) > 0) return; wait = 0.5; Z.show(Z.scan({ r: 20, step: 1 })); },
    dispose() { Z.clear(); root.removeFromParent(); },
  };
  return Z;
}
