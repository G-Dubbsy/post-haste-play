// play/handover.js: the end of a Project (round 32). The last piece ends nothing: everything stays open, the clock stands still, and he goes round and does again what
// the game lets him do again (fence/passes/fix.js, play/gates.js). Then he walks to the customer, or to the front door, and tells them he is done. That is when the work
// is judged and paid; where Inspector Ray comes, he comes after that. No three.js, no page: dev/handover-check.mjs runs it.
//
//   const H = makeHandover({ fence, build, boss, ray, by })      made with every yard (play/yard.js): yard.hand      ray(): play/ray.js or null      by(): a machine or pass he still sits in
//   yard.up         everything is up and the Project has not ended yet        yard.told    he has told them; it stays true once the Project is over
//   yard.tellDone() he tells them, any player: true when it counts. On a friend's page it asks the host (H.send)
//   H.step(dt, all, busy)   a few times a second. all: is everything up? busy: somebody is in the middle of something. True: end the Project now. The host's page goes by it
//   H.open          the time to look it over: up, not told        H.still    the clock stands still        H.tell()    the line in the task list and its arrow
//   H.hear(v)       a friend's page: what the host says (H.pack())
//   H.closed        set by play/careerplay.js once the day is over: nothing ends any more behind the day sheet. He tells them tomorrow
//   H.extra()       one more line for the list while it can be told: the machine is still shut in (H.shut, play/yard.js), and what the way out costs (H.crew, play/careerplay.js)
//   H.where, H.words, H.hold      play/folks.js fills them in: where the customer or the door is, what the line says, is the inspector still on the road
// Pages that play by themselves (build.auto, build.rails) and the old game (?vary=0, ?beat=0) tell at once, so they end as they always did.
import { vary } from './groove.js';
import { beatOn } from '../fence/now/grammar.js';
import { faults } from './ray.js';

/** busy: seconds he waits for somebody who is in the middle of a piece. hold: seconds the inspector gets to drive up before the look starts without him. count: seconds between two counts of the bad ones. */
export const HAND = { busy: 12, hold: 26, count: 1 };

export function makeHandover({ fence, build, boss = true, ray = () => null }) {
  let up = false, still = false, told = false, own = false, ended = false, t = 0, asked = 0, bad = 0, countT = 0;
  const old = () => !!build.auto || !!build.rails || !vary.on || !beatOn, R = () => ray() || null;
  const say = () => { told = own = true; t = 0; build.told = 1; };      // build.told: the short look round the fence (play/shots.js)
  const H = {
    /** For the friends' pages, set by duo/game.js. */ send: null, where: null, words: null, hold: null, shut: null, crew: null, closed: false,
    get up() { return up && !build.done; }, /** This page plays by itself, or it is the old game: it ends as it always did. */ get old() { return old(); }, get told() { return told; }, get still() { return still; }, get open() { return up && !told && !build.done && !old() && !H.closed && !(asked > 0); },
    /** Told, and somebody still has a piece in his hands, or the inspector is still on the road. */ get waits() { return told && own && t > 0.3 && !ended && !build.done && !R()?.st; },
    /** How many bad ones there are that can still be done again: ties, rings, clips, nails, screws, and gates that drag. */ get bad() { return bad; },
    tellDone() { if (!H.open) return false; if (boss) say(); else { asked = 2; H.send?.(); } return true; },
    step(dt, all, busy = false) {
      asked = Math.max(0, asked - dt); if (!all) { up = false; if (boss && told && !ended && !R()?.st) { told = own = false; build.told = 0; } return false; }      // something came off again before anybody looked at it: he tells them once more
      up = true; if ((countT -= dt) <= 0 && H.open) { countT = HAND.count; const F = faults(fence, build); bad = F.bad.length + F.gates.length; }
      if (old()) { if (!told) { if (boss) told = true; else if (!asked) { asked = 2; H.send?.(); } } } else still = true; if (told) t += dt; if (!boss || build.done || !told || (H.closed && !old())) return false;      // t counts on every page: a friend's line goes by it too
      const r = R(); if (own && !r?.st) { if (busy && t < HAND.busy) return false; if (r && t < HAND.hold && H.hold?.(t)) return false; }
      if (r && !r.may(dt)) return false; return (ended = true);
    },
    line() { if (!H.open) return ''; const w = H.words?.() || 'Tell the customer you\'re done'; const n = bad === 1 ? '1 bad one' : `${bad} bad ones`; return !bad ? w : fence.live ? `${w}. Unplug the hot wire to do ${n} again` : `${w}. ${n} can still be done again`; },      // a live wire: nobody can work on that fence (duo/work.js)
    extra() { const s = H.open && H.shut?.(); return s ? `${s}${H.crew?.() || ''}` : ''; },
    tell() { if (H.open) { const p = H.where?.(); return { text: H.line(), mark: p ? [p.x, p.y, p.z, p.say] : null }; } return H.waits ? { text: R() ? 'You are done. Inspector Ray is on his way. Start loading up if you like' : 'You are done. Somebody is still finishing a piece' } : null; },
    /** 0 not told, 1 told, 2 it ended by itself. */ pack: () => (told ? (own ? 1 : 2) : 0),
    hear(v) { if (boss || v === undefined) return; if (v > 0 && !told) t = 0; told = v > 0; own = v === 1; build.told = own ? 1 : 0; },
  };
  return H;
}
