// play/rumble.js: what he feels in the controller at the jobs he walks (plans/NEXT-fun.md 6.4). Reads the pass's now, changes nothing. No controller, not the one in use, a browser that cannot, or switched off: nothing, and no fault.
//
//   const rumble = makeRumble({ pad: thePad, device: () => input.device });
//   rumble.update(dt, now);        each picture. now: his own pass's now, or null
//   rumble.on = false;             the row in the options. Kept in the browser
//   rumble.hit(step)   rumble.play(ms, weak, strong)   rumble.hum(weak, strong)   rumble.stop()
import { CUT } from '../fence/now/dials.js';

/** [ms, weak, strong]. weak: the small quick motor, strong: the big slow one. step: by grade, REALLY BAD to PERFECT. */
export const FEEL = {
  step: [[90, 0, 0.35], [90, 0, 0.35], [40, 0.2, 0], [45, 0.4, 0], [60, 0.7, 0]],
  start: [40, 0.3, 0], fall: [120, 0, 0.8],
  /** The jaws of the hog ring pliers: from, to, while they shut. */ jaws: [0.15, 0.6],
  /** The saw: this much, and this much more where it is all steel. */ saw: [0.15, 0.45],
  /** A hum is a row of short ones: a new one every so many seconds, each so many ms, so there is no gap. */ every: 0.1, each: 110,
};
const KEY = 'ph3d.rumble', { min, max, sqrt } = Math, clamp = (v) => max(0, min(1, v));
/** How much steel the blade is in at depth d, 0 the top of the pipe, 1 the bottom: a lot in the walls, little in the hollow. */
export const steelAt = (d) => { const y = 2 * clamp(d) - 1, chord = (r) => (Math.abs(y * CUT.out) < r ? 2 * sqrt(r * r - (y * CUT.out) ** 2) : 0); return (chord(CUT.out) - chord(CUT.in)) / (2 * CUT.out); };

export function makeRumble({ pad = () => null, device = () => '' } = {}) {
  let on = true; try { on = localStorage.getItem(KEY) !== '0'; } catch { /* no room to remember: on */ }
  let had = null, job = '', age = 1e9, n, hold = null, fell = -1, d = 0, busy = 0, next = 0, going = false;
  /** Is that a press he has not felt yet? The rules count them (last.n). */
  const news = (L) => !!L && (L.n !== undefined ? L.n !== n : L.age < age - 1e-6);
  const motor = () => (on && device() === 'pad' ? pad()?.vibrationActuator || null : null);
  const send = (ms, weak, strong) => { const m = motor(); if (!m?.playEffect) return false; try { m.playEffect('dual-rumble', { startDelay: 0, duration: ms, weakMagnitude: clamp(weak), strongMagnitude: clamp(strong) })?.catch?.(() => {}); } catch { return false; } return true; };
  const api = {
    get on() { return on; },
    set on(v) { if (!v) api.stop(); on = !!v; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* fine */ } },
    /** One buzz. A hum waits until it is over. */
    play(ms, weak = 0, strong = 0) { busy = ms / 1000; return send(ms, weak, strong); },
    hit(step) { return api.play(...FEEL.step[max(0, min(4, step | 0))]); },
    /** Goes on for as long as it is called each picture. */
    hum(weak = 0, strong = 0) { if (busy > 0 || next > 0) return false; next = FEEL.every; going = true; return send(FEEL.each, weak, strong); },
    stop() { busy = next = 0; if (!going) return; going = false; try { motor()?.reset?.()?.catch?.(() => {}); } catch { /* fine */ } },
    update(dt, now) {
      busy = max(0, busy - dt); next = max(0, next - dt); if (next < 1e-6) next = 0; if (busy < 1e-6) busy = 0;
      if (!now) { if (had) { if (news(had.last)) api.hit(had.last.step); else if (hold !== null && had.job === 'rings' && had.last) api.hit(had.last.step); else api.stop(); } had = null; job = ''; age = 1e9; n = undefined; hold = null; fell = -1; d = 0; return; }      // the pass is gone the moment its work is: the answer to the last press is still owed
      if (now !== had || now.job !== job) { const fresh = now !== had; had = now; job = now.job; if (fresh) { age = now.last ? now.last.age : 1e9; n = now.last?.n; } hold = null; fell = now.shot?.fell ?? -1; d = now.shot?.d || 0; if (now.state !== 'done') api.play(...FEEL.start); }
      const L = now.last, S = now.job === 'cut' ? now.shot : null; let hit = false;
      if (news(L)) { api.hit(L.step); hit = true; } age = L ? L.age : 1e9; n = L?.n;
      if (now.job === 'rings') { if (now.hold != null) api.hum(FEEL.jaws[0] + (FEEL.jaws[1] - FEEL.jaws[0]) * clamp(now.hold)); else if (hold !== null && L && !hit) api.hit(L.step); }      // shut: the click has the buzz of the grade
      hold = now.hold ?? null;
      if (S) { const f = S.fell ?? -1; if (f >= 0 && fell < 0) api.play(...FEEL.fall); else if ((S.d || 0) > d + 1e-7 && f < 0) api.hum(FEEL.saw[0] + FEEL.saw[1] * steelAt(S.d)); fell = f; d = S.d || 0; }
    },
  };
  return api;
}
