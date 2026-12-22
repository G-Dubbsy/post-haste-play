// play/shed.js — round H stage 4: the load comes loose on the way, and the truck leaves ruts on the lawn.
//
//   const F = makeShed({ L, truck, trailer, world, scene, me, build, level, say });
//   F.step(input)   fixed step, after the load: shakes the load, drops a piece, picks one up again with E
//   F.hint(K)       { h, mark } when a lost piece is near you, or null
//   F.lost()        pieces still lying somewhere      F.rows()  lines for the bill
// Some: one piece at most, and it takes some doing. Full: it can shed a lot. Calm: nothing comes off.
// Fallen pieces are our own simple things, not the mayhem's: they can land anywhere in town, far outside its 260 ft.
import * as THREE from 'three';
import { emit, on } from '../shared/bus.js';
import { mine as myE } from '../shared/press.js';
import { stock } from '../shared/stock.js';
import { heap, lay as kitMesh, showN } from './cargo.js';

const { hypot, sin, cos, abs, min, max, sign, PI } = Math;
const BIT = { posts: 3, pipe: 2, mesh: 1, concrete: 2 }, ODDS = [['posts', 3], ['pipe', 3], ['mesh', 2], ['concrete', 2]];
const SAY = { posts: 'You lost 3 posts', pipe: 'You lost 2 sticks of pipe', mesh: 'You lost a roll of mesh', concrete: 'You lost a bag of concrete' };
// posts and sticks of pipe come off more than one at a time
const IT = { posts: 'them', pipe: 'them', mesh: 'it', concrete: 'it' };

export function makeShed({ L, truck, trailer, world, scene, me, build, level = 1, duo = null, say = () => {} }) {      // duo: you're the friend, the host says what fell off
  const full = level >= 1, room = level && !duo ? (full ? 6 : 1) : 0, need = full ? 1 : 1.7, T = truck.state;
  const geo = { posts: new THREE.CylinderGeometry(0.12, 0.12, 9, 8).rotateZ(PI / 2), pipe: new THREE.CylinderGeometry(0.08, 0.08, stock.rail, 8).rotateZ(PI / 2), mesh: new THREE.CylinderGeometry(0.62, 0.62, 5, 16).rotateZ(PI / 2), concrete: new THREE.BoxGeometry(1.5, 0.36, 1.0) };
  const mat = { posts: new THREE.MeshLambertMaterial({ color: '#c5cbce' }), pipe: new THREE.MeshLambertMaterial({ color: '#b9c0c4' }), mesh: new THREE.MeshLambertMaterial({ color: '#a9b2b6' }), concrete: new THREE.MeshLambertMaterial({ color: '#c8b48a' }) };
  const down = [];
  let shake = 0, shed = 0, ids = 0, heard = null; const gone = new Set(); let surf = T.surface, lastSpeed = 0, rutted = false, rutT = 0;
  const off = on('bump', (e) => { if ((e.who === 'truck' || e.who === 'trailer') && shed < room) shake += min(1.2, (e.q || 0.3) * 1.6); });
  const lift = (q) => { down.splice(down.indexOf(q), 1); q.g.removeFromParent(); }, shape = (k) => { const g = new THREE.Group(), km = kitMesh(heap(k)); if (km) { showN(km, BIT[k]); km.position.y = k === 'mesh' ? -0.75 : -0.2; g.add(km); scene.add(g); return g; } for (let i = 0; i < (k === 'posts' ? 3 : k === 'pipe' ? 2 : 1); i++) { const m = new THREE.Mesh(geo[k], mat[k]); m.position.set(0, i * 0.22, (i - 0.5) * 0.3); m.castShadow = true; g.add(m); } scene.add(g); return g; };
  function piece(k, n) {
    const g = shape(k);
    const side = -sign(T.speed * T.yawRate || 1), lz = (Math.random() - 0.3) * 10, p = trailer.at(side * 3.6, lz), h = T.heading, v = T.speed;
    const q = { id: ++ids, k, n, g, x: p.x, z: p.z, y: 2.6, vx: -sin(h) * v * 0.8 + cos(h) * side * 7, vz: -cos(h) * v * 0.8 - sin(h) * side * 7, vy: 5, spin: (Math.random() - 0.5) * 9, rest: false };
    g.position.set(q.x, q.y, q.z); g.rotation.y = h; down.push(q); return q;
  }
  function loose() {
    const pool = ODDS.filter(([k]) => L.onTruck[k] >= BIT[k]); if (!pool.length) return; let r = Math.random() * pool.reduce((a, [, w]) => a + w, 0), k = pool[0][0];
    for (const [kk, w] of pool) { r -= w; if (r <= 0) { k = kk; break; } }
    L.onTruck[k] -= BIT[k]; L.refresh(); const q = piece(k, BIT[k]); shed++; shake = 0;
    emit('clang', { x: q.x, y: 2, z: q.z, q: 0.8 }); say(`${SAY[k]}! Stop and get ${IT[k]} with E`, 3.5);
  }
  const F = {
    get down() { return down; },
    step(input) {
      const dt = 1 / 60, v = T.speed, moving = abs(v) > 2 && !me.on?.bit;
      // what loosens it: hard corners, curbs at speed (bumps come by event)
      if (moving && shed < room) {
        const lat = abs(v * (T.yawRate || 0)); if (lat > 26) shake += (lat - 26) / 26 * dt * 2.2;
        if (T.surface !== surf && abs(v) > 16) shake += 0.45; if (abs(v - lastSpeed) / dt > 60) shake += 0.25;
        shake = max(0, shake - dt * 0.08); if (shake >= need) loose();
      }
      surf = T.surface; lastSpeed = v;
      // ruts: the first time the truck works its way across grass, a few dollars and a line on the bill
      if (!rutted && level && !duo && abs(v) > 3 && T.surface === 'grass') { rutT += dt; if (rutT > 1.2) { rutted = true; build.money -= 25; emit('digNote', { text: 'Ruts in the lawn. -$25', who: 'you' }); emit('thud', { x: T.x, y: 0.5, z: T.z, q: 0.4 }); } }
      // the pieces: a bounce, a roll, then they lie there
      for (const q of down) {
        if (q.rest) continue; q.vy -= 32 * dt; let nx = q.x + q.vx * dt, nz = q.z + q.vz * dt; if (!world.free(nx, nz, 0.5)) { q.vx *= -0.3; q.vz *= -0.3; nx = q.x; nz = q.z; }
        q.x = nx; q.z = nz; q.y += q.vy * dt; const gy = (world.y?.(q.x, q.z) || 0) + 0.25;
        if (q.y < gy) { q.y = gy; if (abs(q.vy) > 3) { q.vy = -q.vy * 0.35; emit('thud', { x: q.x, y: 0.4, z: q.z, q: 0.5 }); } else q.vy = 0; q.vx *= 0.8; q.vz *= 0.8; if (hypot(q.vx, q.vz) < 0.6 && !q.vy) q.rest = true; }
        q.g.position.set(q.x, q.y, q.z); q.g.rotation.x += q.spin * dt * (q.k === 'mesh' ? 1 : 0.2); q.spin *= 0.98;
      }
      // E beside it: back on the truck
      const st = me.state; if (input.use.pressed && !me.on && !st.carry && !L.arm && !st.busy) { const q = down.find((d) => hypot(d.x - st.x, d.z - st.z) < 6 && myE('shed:' + d.id)); if (q) { input.use.pressed = false; lift(q); if (duo) { gone.add(q.id); duo.ask('haul', { r: q.id }); } else { L.onTruck[q.k] += q.n; L.refresh(); } emit('carryGrab', { x: st.x, y: 3, z: st.z, q: 0.6 }); say('Back on the truck', 2); } }
    },
    /** For play/pick.js. */
    choices() { const st = me.state; return me.on || st.carry || L.arm || st.busy ? [] : down.filter((d) => hypot(d.x - st.x, d.z - st.z) < 6).map((d) => ({ key: `shed:${d.id}`, x: d.x, z: d.z, y: 2.4, r: 0.8, w: 0, say: `Put ${IT[d.k]} back on the truck`, obj: d.g })); },
    hint(K) { const st = me.state; if (me.on || st.carry) return null; const q = down.find((d) => hypot(d.x - st.x, d.z - st.z) < 6); if (q) return { h: K('E', `Put ${IT[q.k]} back on the truck`), loud: true }; const f = down.find((d) => hypot(d.x - st.x, d.z - st.z) < 90); return f ? { soft: true, mark: [f.x, 3, f.z, 'Lost off the load'] } : null; },
    /** Host: the friend put this one back. */
    take(id) { const q = down.find((d) => d.id === id); if (q) { lift(q); L.onTruck[q.k] += q.n; L.refresh(); } },
    /** What lies where, for the link, and the friend's end of it. */
    pack() { const r = (v) => Math.round(v * 10) / 10; return down.filter((q) => q.rest).map((q) => [q.id, q.k, q.n, r(q.x), r(q.z), r(q.g.rotation.y)].join(':')).join(); },
    unpack(s) {
      if (!duo || s == null || s === heard) return; heard = s; const now = new Map(s.split(',').filter(Boolean).map((e) => { const [id, k, ...v] = e.split(':'); return [+id, [k, ...v.map(Number)]]; }));
      for (const q of [...down]) if (!now.has(q.id)) lift(q); for (const [id, [k, n, x, z, h]] of now) if (!gone.has(id) && !down.some((q) => q.id === id)) { const g = shape(k); g.position.set(x, (world.y?.(x, z) || 0) + 0.25, z); g.rotation.y = h; down.push({ id, k, n, g, x, z, rest: true }); say(`${SAY[k]}! Hop out and get ${IT[k]} with E`, 3.5); }
    },
    lost() { return down.length; },
    /** The fallen ones nobody went back for: the helper brings more, and it costs. */
    rows() { return rutted ? '<tr><td>Ruts in the lawn</td><td>-$25</td></tr>' : ''; },
    /** How many pieces came off, picked up again or not: the drive's "nothing lost" asks this. */
    get count() { return shed; },
    dispose() { off(); for (const q of down) q.g.removeFromParent(); },
  };
  return F;
}
