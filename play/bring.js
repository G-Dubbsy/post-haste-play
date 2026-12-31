// play/bring.js: call the helper and they bring the big tool you need (the one that glows: play/toolglow.js, kit.need). H, on the d-pad up.
// It is the crew member who rakes and tidies: the one who carries material goes on with that. They walk over to it, pick it up, walk to whoever called and hand it over, or lay it
// down right there when those hands are busy. Real walking at a working pace: a tool close by you fetch faster yourself. Knocked off their feet with it, they get up and pick it up again.
//
// The same with posts for the post pounder, which holds one (play/load.js, pound): H from the seat of the machine that wears it, or pointing at the helper. They take a few (BRING.trip) from the nearest place there are any, set one in, and stay beside
// the machine and set in the next as soon as it is empty, until those are gone. Called while there is still one in it, they come and stand by.
//   br.ask()                  what H, a button on a controller or pointing at the helper does: bring me the tool that glows. True when there is one to bring
//   const br = makeBring(X)      X: what play/folks.js has.   host: br.call(id, who), br.step(dt)    everybody: br.wish(input), br.on(id) somebody is bringing it, br.pack()
// The host works it out. The tool itself is in the shared list all the time (play/tools.js, state 'c': the helper has it), so everybody sees it carried.
// who: the letter of the player as in that list, so it does not matter how many there are.
import { seen } from '../actors/way.js';
export const BRING = { pace: 7.5, near: 14, pick: 1.1, reach: 4.6, bored: 6, trip: 4, set: 0.9 };      // guesses. trip: how many posts at a time. set: seconds to set one in. pace: ft a second. near: closer to it than this and there is nothing to call for
const { hypot, sin, cos } = Math, ARM = 5, POST = 'post';

export function makeBring(X, { say, ask }) {
  const st = X.me.state, PD = () => X.haul?.load?.pound, boss = !X.duo?.guest, mine = X.duo?.id || 'h'; let job = null, hailed = null, line = [], kit0 = null, help0 = null, heard = [];
  const kit = () => X.kit, man = () => X.help?.tidy, rec = () => X.mh?.people?.find((p) => p.id === `crew${X.help.crew.indexOf(man()) + 1}`), up = () => { const p = rec(); return !p || p.mode === 'free'; };
  const stateOf = (who) => (who === mine ? st : X.duo?.stateOf(who)) || st, L = () => (boss ? [...(job ? [[job.id, job.who]] : []), ...line] : heard), on = (id) => L().some((q) => q[0] === id);
  /** Is there something to call for? kit.need lies somewhere, further than a few steps, and nobody is on it yet. */
  const offer = () => { const K = kit(), id = K?.need, t = id && K.list.get(id); return !!t && t.s === 'd' && !on(id) && !X.me.on && !X.haul.drive.on && !X.build.done && !!man() && !/^(rail|mesh|gate)$/.test(st.carry || '') && hypot(t.x - st.x, t.z - st.z) > BRING.near ? id : null; };
  const go = (x, z, carry) => { const p = man().state, W = X.haul.load?.way?.(p.x, p.z, x, z) || [[x, z]]; job.to = [x, z]; job.end = W.at(-1); job.at = [p.x, p.z]; job.still = 0; man().give([...W.map((q) => ({ go: q, carry, pace: BRING.pace })), { do: 'idle', secs: 99, carry, face: [x, z] }]); };
  /** Down where the helper stands. The wheelbarrow with its grips there and the wheel in front. */
  const lay = (p) => { const k = job.id === 'mixbarrow' ? ARM : 0; if (job.id === POST) { PD()?.lay(p.x, p.z, p.heading, job.n); job.n = 0; return; } kit().lend.down(job.id, p.x - sin(p.heading) * k, p.z - cos(p.heading) * k, p.heading); };
  const stop = () => { if (job?.id === POST) { if (job.n > 0) lay(man().state); over(); return; } if (job && job.t.s === 'c') { const p = man().state; lay(p); } job = null; X.help.free(); };
  const br = {
    on, offer, get job() { return job; }, pack: () => L(), unpack(l) { heard = Array.isArray(l) ? l : []; },
    /** Is there a post to call for? One the pounder can still use, and nobody is bringing it yet. */ post,
    call(id, who = 'h') { if (id === POST) { if (!boss || on(id) || !post()) return false; line.push([id, who]); return true; } if (!boss || on(id) || kit().list.get(id)?.s !== 'd' || !man()) return false; line.push([id, who]); return true; },
    /** H. Nothing else wants it: no goose to shout at, no van to wave at. */
    wish(input) { if (!input?.honk?.pressed || X.hud.goose?.() || (X.hud.hail === hail ? hailed?.() : X.hud.hail?.())) return; br.ask(); },
    ask() { const p = post(), id = p && X.me.on?.pounds ? POST : offer() || (p ? POST : null); /* on foot the tool on the screen goes first */ if (!id) return false; if (boss) br.call(id, mine); else { ask({ call: id }); heard = [...heard, [id, mine]]; } return true; },
    step(dt) {
      if (X.hud && X.hud.hail !== hail) { hailed = X.hud.hail; X.hud.hail = hail; }
      const G = X.haul?.gear; if (G && boss && !G.onOff) G.onOff = (m, x, z) => PD()?.off(m, x, z);      // the pounder comes off a machine with a post in it (play/load.js)
      const K = kit(); if (K && !K.helper) K.helper = (id) => (on(id) ? 'on' : offer() === id ? 'can' : ''); if (!boss || !K) return;
      if (K !== kit0 || X.help !== help0) { kit0 = K; help0 = X.help; job = null; line = []; return; }      // Career: another Project
      if (X.build.done) { if (job) stop(); line = []; return; }
      if (!job) { while (line.length) { const [id, who] = line.shift(), t = K.list.get(id); if (id === POST) { if (!PD()?.on) continue; X.help.take(); job = { id, who, side: -1, n: 0, put: 0 }; say('T', 'fetch'); toPile(); return; } if (t?.s !== 'd') continue; X.help.take(); job = { id, who, t, leg: 'tool', wait: 0 }; say('T', 'fetch'); go(...K.midOf(t)); return; } return; }
      if (job.id === POST) return bringPost(dt);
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
  hail.after = () => !hailed?.(); return br;

  // ── A post for the pounder ──
  function post() { const P = PD(); return !!P?.on && !on(POST) && (!X.me.on || !!X.me.on.pounds) && !X.haul.drive?.on && !X.build.done && !!man() && P.need > P.due('bring') && !!P.from(man().state); }
  /** The words at the bottom for whoever sits on it and drives from one mark to the next: with nothing in it, and sooner, so the next ones are there in time. Never while he works on a post or has one to drive right there: then the line is the job's.
   *  X.hud.hail is who else can be called with that key (a concrete truck), and that one goes first. hail.after: it comes behind what the job says, not in its place (play/hud.js). */
  function hail() { return hailed?.() || (X.me.on?.pounds && roams() && post() ? (PD().empty ? 'Call the helper for posts' : 'Call the helper for the next posts') : ''); }
  function roams() { const P = X.build.pass; return P?.kind !== 'drivem' || (P.phase === 'ride' && !P.can); }
  function over() { const P = PD(); if (P) P.got.bring = P.hand.bring = 0; job = null; X.help.free(); }
  function toPile() { const P = PD(), a = P.from(man().state), n = Math.min(BRING.trip, P.need - P.due('bring')); if (!a || n < 1) return over(); job.want = P.got.bring = n; job.a = a; job.leg = 'pile'; go(a.x, a.z); }
  function toRig() { const P = PD(), q = P.beside(man().state, job.side); job.side = q[2]; job.leg = 'rig'; job.stand = false; go(q[0], q[1], P.looks(job.n)); }
  function bringPost(dt) {
    const P = PD(), p = man().state; if (!P?.on || !(P.need > 0)) return stop();      // none left for it: he lays down what he has
    if (!up()) { if (job.n > 0) lay(p); P.hand.bring = 0; job.leg = 'down'; return; } if (job.leg === 'down') return toPile();      // knocked over: he picks one up again
    if (job.leg === 'take') { if ((job.wait -= dt) > 0) return; job.n = P.hand.bring = P.got.bring = P.take(job.a, job.want); if (job.n) toRig(); else toPile(); return; }
    const to = job.leg === 'pile' ? [job.a.x, job.a.z] : P.beside(p, job.side), d = Math.min(hypot(p.x - to[0], p.z - to[1]), job.leg === 'pile' ? hypot(p.x - job.end[0], p.z - job.end[1]) : 99);
    if (job.leg === 'pile') { if (d < 2.8) { job.leg = 'take'; job.wait = BRING.pick; man().give([{ do: 'set', secs: 99, face: to }]); return; } }
    else if (P.there(p, d, 2.4)) {
      if (P.empty && P.still) { if (!job.sets) man().give([{ do: 'set', secs: 99, face: P.at() }]); if ((job.sets = (job.sets || 0) + dt) < BRING.set) return; job.sets = 0; if (P.put()) { P.hand.bring = P.got.bring = --job.n; if (job.n < 1) { say('T', job.put ? 'last' : 'loaded'); over(); return; } if (!job.put++) say('T', 'loaded'); job.stand = false; } } else if (job.sets) { job.sets = 0; job.stand = false; }
      if (!job.stand) { job.stand = true; man().give([{ do: 'idle', secs: 999, carry: P.looks(job.n), face: P.at() }]); } return;      // he stays beside it with the rest
    } else if (job.stand || job.sets) { job.sets = 0; return toRig(); }      // it rolled on
    if (hypot(to[0] - job.to[0], to[1] - job.to[1]) > (job.leg === 'rig' ? 2 : 5) && (job.again = (job.again || 0) + dt) > 0.7) { job.again = 0; if (job.leg === 'rig') toRig(); else toPile(); return; }
    if (hypot(p.x - job.at[0], p.z - job.at[1]) > 2) { job.at = [p.x, p.z]; job.still = 0; } else if ((job.still += dt) > BRING.bored && !seen(p.x, p.z) && !seen(...job.end)) { p.x = job.end[0]; p.z = job.end[1]; job.still = 0; job.to = [1e9, 1e9]; }
  }
}
