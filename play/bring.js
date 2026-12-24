// play/bring.js: call the helper and they bring the big tool you need (the one that glows: play/toolglow.js, kit.need). H, on the d-pad up.
// It is the crew member who rakes and tidies: the one who carries material goes on with that. They walk over to it, pick it up, walk to whoever called and hand it over, or lay it
// down right there when those hands are busy. Real walking at a working pace: a tool close by you fetch faster yourself. Knocked off their feet with it, they get up and pick it up again.
//
//   br.ask()                  what H, a button on a controller or pointing at the helper does: bring me the tool that glows. True when there is one to bring
//   const br = makeBring(X)      X: what play/folks.js has.   host: br.call(id, who), br.step(dt)    everybody: br.wish(input), br.on(id) somebody is bringing it, br.pack()
// The host works it out. The tool itself is in the shared list all the time (play/tools.js, state 'c': the helper has it), so everybody sees it carried.
// who: the letter of the player as in that list, so it does not matter how many there are.
import { seen } from '../actors/way.js';
export const BRING = { pace: 7.5, near: 14, pick: 1.1, reach: 4.6, bored: 6 };      // guesses. pace: ft a second. near: closer to it than this and there is nothing to call for
const { hypot, sin, cos } = Math, ARM = 5;

export function makeBring(X, { say, ask }) {
  const st = X.me.state, boss = !X.duo?.guest, mine = boss ? 'h' : 'g'; let job = null, line = [], kit0 = null, help0 = null, heard = [];
  const kit = () => X.kit, man = () => X.help?.tidy, rec = () => X.mh?.people?.find((p) => p.id === `crew${X.help.crew.indexOf(man()) + 1}`), up = () => { const p = rec(); return !p || p.mode === 'free'; };
  const stateOf = (who) => (who === mine ? st : (X.duo?.mates || [])[0]?.state) || st, L = () => (boss ? [...(job ? [[job.id, job.who]] : []), ...line] : heard), on = (id) => L().some((q) => q[0] === id);
  /** Is there something to call for? kit.need lies somewhere, further than a few steps, and nobody is on it yet. */
  const offer = () => { const K = kit(), id = K?.need, t = id && K.list.get(id); return !!t && t.s === 'd' && !on(id) && !X.me.on && !X.haul.drive.on && !X.build.done && !!man() && !/^(rail|mesh|gate)$/.test(st.carry || '') && hypot(t.x - st.x, t.z - st.z) > BRING.near ? id : null; };
  const go = (x, z, carry) => { const p = man().state, W = X.haul.load?.way?.(p.x, p.z, x, z) || [[x, z]]; job.to = [x, z]; job.end = W.at(-1); job.at = [p.x, p.z]; job.still = 0; man().give([...W.map((q) => ({ go: q, carry, pace: BRING.pace })), { do: 'idle', secs: 99, carry, face: [x, z] }]); };
  /** Down where the helper stands. The wheelbarrow with its grips there and the wheel in front. */
  const lay = (p) => { const k = job.id === 'mixbarrow' ? ARM : 0; kit().lend.down(job.id, p.x - sin(p.heading) * k, p.z - cos(p.heading) * k, p.heading); };
  const stop = () => { if (job && job.t.s === 'c') { const p = man().state; lay(p); } job = null; X.help.free(); };
  const br = {
    on, offer, get job() { return job; }, pack: () => L(), unpack(l) { heard = Array.isArray(l) ? l : []; },
    call(id, who = 'h') { if (!boss || on(id) || kit().list.get(id)?.s !== 'd' || !man()) return false; line.push([id, who]); return true; },
    /** H. Nothing else wants it: no goose to shout at, no van to wave at. */
    wish(input) { if (!input?.honk?.pressed || X.hud.goose?.() || X.hud.hail?.()) return; br.ask(); },
    ask() { const id = offer(); if (!id) return false; if (boss) br.call(id, mine); else { ask({ call: id }); heard = [...heard, [id, mine]]; } return true; },
    step(dt) {
      const K = kit(); if (K && !K.helper) K.helper = (id) => (on(id) ? 'on' : offer() === id ? 'can' : ''); if (!boss || !K) return;
      if (K !== kit0 || X.help !== help0) { kit0 = K; help0 = X.help; job = null; line = []; return; }      // Career: another Project
      if (X.build.done) { if (job) stop(); line = []; return; }
      if (!job) { while (line.length) { const [id, who] = line.shift(), t = K.list.get(id); if (t?.s !== 'd') continue; X.help.take(); job = { id, who, t, leg: 'tool', wait: 0 }; say('T', 'fetch'); go(...K.midOf(t)); return; } return; }
      const p = man().state, t = job.t, c = stateOf(job.who); if (K.list.get(job.id) !== t || (t.s !== 'd' && t.s !== 'c')) { job = null; X.help.free(); return; }      // somebody got it already
      if (!up()) { if (t.s === 'c') lay(p); job.leg = 'tool'; job.down = true; return; } if (job.down) { job.down = false; go(...K.midOf(t)); }
      if (t.s === 'c') { const far = job.id === 'mixbarrow' ? ARM : 0; K.lend.at(job.id, p.x - sin(p.heading) * far, p.z - cos(p.heading) * far, p.heading); }
      if (job.leg === 'pick') { if ((job.wait -= dt) > 0) return; if (t.s !== 'd') return; K.lend.up(job.id); job.leg = 'you'; go(c.x, c.z, job.id); return; }
      const to = job.leg === 'tool' ? K.midOf(t) : [c.x, c.z], d = hypot(p.x - to[0], p.z - to[1]);
      if (d < (job.leg === 'tool' ? 2.8 : BRING.reach)) {
        if (job.leg === 'tool') { job.leg = 'pick'; job.wait = BRING.pick; man().give([{ do: 'set', secs: 99, face: to }]); return; }
        const id = job.id, who = job.who; if (!K.lend.to(id, who)) lay(p); say('T', 'here'); job = null; X.help.free(); return;
      }
      if (hypot(to[0] - job.to[0], to[1] - job.to[1]) > 5 && (job.again = (job.again || 0) + dt) > 0.7) { job.again = 0; go(to[0], to[1], job.leg === 'you' ? job.id : undefined); return; }      // whoever called walked on
      if (hypot(p.x - job.at[0], p.z - job.at[1]) > 2) { job.at = [p.x, p.z]; job.still = 0; } else if ((job.still += dt) > BRING.bored && !seen(p.x, p.z) && !seen(...job.end)) { p.x = job.end[0]; p.z = job.end[1]; job.still = 0; job.to = [1e9, 1e9]; }      // stuck behind something: the same way out as play/load.js
    },
  };
  return br;
}
