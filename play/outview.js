// play/outview.js: a crew on its own (play/outmen.js), drawn: their truck, the real one of the company, and the men. What they hold comes from play/toolview.js.
//   const V = makeOutView({ scene, y, out })      V.draw(dt, cam)      V.crew   [{ person, state }] for the tools
import { makePerson } from '../actors/person.js';
import { truckShell } from '../actors/truck.js';
import { lookOf } from './outmen.js';

const FAR = 460;
export function makeOutView({ scene, y = () => 0, out }) {
  const trucks = new Map(), men = new Map(); let crew = [];
  const seen = (x, z, cam) => Math.hypot(cam.position.x - x, cam.position.z - z) < FAR;
  function truck(r, cam) {
    let k = trucks.get(r.id); if (!k) { if (!seen(r.x, r.z, cam)) return; trucks.set(r.id, k = truckShell(r.id)); scene.add(k.obj); } k.used = true; k.obj.visible = r.on && seen(r.x, r.z, cam); if (!k.obj.visible) return;
    const s = Math.sin(r.h), c = Math.cos(r.h), F = k.spec.front, B = k.spec.rear, f = y(r.x + s * F, r.z + c * F), b = y(r.x + s * B, r.z + c * B); k.obj.position.set(r.x, f + (b - f) * F / (F - B), r.z); k.obj.rotation.set(Math.atan2(f - b, B - F), r.h, 0); for (const w of k.wheels) { w.m.rotation.x = (w.x < 0 ? 1 : -1) * r.odo / k.spec.r; if (w.m2) w.m2.rotation.x = -w.m.rotation.x; }
  }
  return {
    get crew() { return crew; }, trucks, men,
    draw(dt, cam) {
      crew = []; const L = out.list; if (!L.length && !trucks.size && !men.size) return; for (const k of trucks.values()) k.used = false; for (const m of men.values()) m.used = false;
      for (const r of L) {
        truck(r, cam); for (const m of r.men) {
          if (m.in || !r.on) continue; const st = m.st; let p = men.get(m.name); if (!p) { if (!seen(st.x, st.z, cam)) continue; const person = makePerson({ seed: lookOf(m), role: 'crew' }); person.obj.rotation.order = 'YXZ'; scene.add(person.obj); men.set(m.name, p = { person }); }
          p.used = true; const o = p.person.obj; o.visible = seen(st.x, st.z, cam); if (!o.visible) continue; const bk = st.back || 0, up = p.person.over = st.up || 0; o.position.set(st.x + Math.sin(st.heading) * bk, y(st.x, st.z) + up, st.z + Math.cos(st.heading) * bk); o.rotation.set(0, st.heading, 0);
          p.person.look(null); p.person.update(dt, { pose: st.carry === 'mixbarrow' && st.pose === 'idle' ? 'barrow' : st.pose, carry: st.carry, speed: st.speed || 0 }); p.state = st; crew.push(p);
        }
      }
      for (const k of trucks.values()) if (!k.used) k.obj.visible = false; for (const p of men.values()) if (!p.used) p.person.obj.visible = false;
    },
  };
}
