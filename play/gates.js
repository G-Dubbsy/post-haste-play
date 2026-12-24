// play/gates.js — a hung gate is a gate. Stand at it and press E: it opens, or it shuts. One that was hung badly drags
// on the ground; Q takes it off its latch so it can be levelled and latched again (step 3 and 4 of fence/passes/gate.js).
// The swing and the wall are play/yard.js (gateTick). No three.js.
//
//   const gates = makeGates({ fence, me, yard, redo, can });
//   gates.hint(K)     the E / Q prompt, '' when there is no gate at your hands
//   gates.step(input) every frame, after everything else that reads E: a machine, a load or work to start comes first
import { on, emit } from '../shared/bus.js';
import { E as EP, mine as myE } from '../shared/press.js';

const REACH = 5.5, BAD = 0.6;
/** Hung too badly to swing freely? */
export const drags = (leaf) => leaf.state === 'shut' && (leaf.q ?? 1) < BAD;

/** redo(run): one player, the build takes the gate up again now. can(): may it still be put right? */
export function makeGates({ fence, me, yard, redo = null, can = () => true }) {
  const st = me.state, runs = fence.runs.filter((r) => r.gate), by = new Map(runs.map((r) => [String(r.id), r]));
  const mid = (r) => { const s = fence.sides[r.side]; return [s.ax + s.ux * (r.s0 + r.len / 2), s.az + s.uz * (r.s0 + r.len / 2)]; };
  /** The hung gate you are standing at, with nothing in your hands and no work in them either. */
  function near() {
    if (me.on || st.mode !== 'walk' || st.busy || st.carry || yard.working || (!EP.on && (st.near || yard.atStart))) return null; let b = null, bd = REACH;      // a machine at your elbow, or work to start: E is for that
    for (const r of runs) {
      if (r.leaf.state !== 'shut') continue; const s = fence.sides[r.side], k = Math.max(0, Math.min(r.len, (st.x - s.ax) * s.ux + (st.z - s.az) * s.uz - r.s0)), d = Math.hypot(s.ax + s.ux * (r.s0 + k) - st.x, s.az + s.uz * (r.s0 + k) - st.z);
      if (d < bd) { bd = d; b = r; }
    }
    return b;
  }
  const bad = (L) => (L.slide ? 'It binds. Level it again' : 'It drags. Hang it again');
  const isOpen = (L) => (L.want ?? L.swing) > 0.5, fixable = (L) => drags(L) && can();
  const off = [
    on('gateSwing', (d) => { const r = by.get(String(d.r)); if (r && r.leaf.state === 'shut') r.leaf.want = d.open ? 1 : 0; }),
    on('gateRedo', (d) => { const r = by.get(String(d.r)), L = r?.leaf; if (!L || L.state !== 'shut') return; L.state = 'hung'; L.swing = L.slide ? 0 : 1; L.want = undefined; L.redo = (L.redo || 0) + 1; if (!d.far) redo?.(r, !!d.wait); }),      // wait: taken off, and hung again when you say so
  ];
  return {
    /** For play/pick.js. */
    choices() { const r = near(); if (!r) return []; const L = r.leaf, s = fence.sides[r.side], [x, z] = mid(r), at = (k) => [s.ax + s.ux * k, s.az + s.uz * k]; return [{ key: 'gate', x, z, y: 5, r: r.len / 2, w: 1, say: isOpen(L) ? 'Shut the gate' : 'Open the gate', frame: [...at(r.s0), ...at(r.s0 + r.len), fence.spec.height || 5], more: fixable(L) ? [['Q', bad(L)]] : null, alt: fixable(L) }]; },
    near, /** Is there one to hang again at your hands? */ get fix() { const r = near(); return !!r && fixable(r.leaf); },
    hint(K) { const r = near(); if (!r) return ''; const L = r.leaf; return K('E', isOpen(L) ? 'Shut the gate' : 'Open the gate') + (fixable(L) ? ` &nbsp; ${K('Q', bad(L))}` : ''); },
    step(input) {
      const r = near(); if (!r || !myE('gate')) return; const L = r.leaf, [x, z] = mid(r);
      if (input.use.pressed) { input.use.pressed = false; emit('gateSwing', { r: r.id, open: isOpen(L) ? 0 : 1, drag: drags(L) ? 1 : 0, x, y: 3, z }); }
      else if (input.alt?.pressed && fixable(L)) { input.alt.pressed = false; emit('gateRedo', { r: r.id, x, y: 3, z }); emit('digNote', { text: L.slide ? 'Loosen its rollers, level it and roll it again' : 'Gate off its latch. Level it and latch it again', who: 'you' }); }
    },
    /** Point at it (play/grabs.js): every hung gate, and what the two keys do there, whoever is standing where. */
    list() { return runs.filter((r) => r.leaf.state === 'shut').map((r) => { const s = fence.sides[r.side], [x, z] = mid(r), at = (k) => [s.ax + s.ux * k, s.az + s.uz * k]; return { r, x, z, open: isOpen(r.leaf), fix: fixable(r.leaf), frame: [...at(r.s0), ...at(r.s0 + r.len), fence.spec.height || 5] }; }); },
    swing(r) { const L = r.leaf, [x, z] = mid(r); emit('gateSwing', { r: r.id, open: isOpen(L) ? 0 : 1, drag: drags(L) ? 1 : 0, x, y: 3, z }); return true; },
    takeOff(r) { const [x, z] = mid(r); emit('gateRedo', { r: r.id, x, y: 3, z, wait: 1 }); emit('digNote', { text: r.leaf.slide ? 'The rollers are loose. Level it again' : 'Gate off its latch', who: 'you' }); return true; },
    dispose() { for (const f of off) f(); },
  };
}
