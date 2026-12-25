// play/ray.js: Career K5, Inspector Ray. On a commercial Project (barbed wire, the park, the school, the ball diamond) and round a pool he looks the fence over before anybody is
// paid. What he finds has to be put right first: the fence is not finished until then, so the price, the stars and the card wait. No three.js, no page.
//
//   inspects(J)                       does he come to this one?
//   const ray = makeRay({ fence, build, say, boss })        on the yard (yard.ray), only where he comes
//   ray.may(dt)                       host, a few times a second while everything is up: true when he has passed it (play/yard.js, duo/game.js)
//   ray.st   '' | 'look' | 'fail' | 'pass'      ray.k   0..1, how far round he is while he looks      ray.spot()   [x, z] on the line there, for whoever draws him
//   ray.list()  what is still to be put right: [{ id, x, y, z, say }]      ray.tell(from)   the line of help, with the arrow to the nearest of them
//   ray.pack() / ray.hear(p)          between the pages: everybody sees the same list
//
// He never asks for what cannot be done: a gate that drags is hung again (play/gates.js), a bad tie, ring, clip, nail or screw is done again (fence/passes/fix.js). A post in concrete
// stays as it is, so that he only writes down.
import { badOnes, isBad } from '../fence/bad.js';
import { drags } from './gates.js';

/** few: so many small things he lets go, and one more for every so many feet (per) of a long fence. most: he names no more than the worst so many. walk, again: seconds he needs, the first time and to look at what was put right. wait: never longer than this, also while he is still on his way (play/rayman.js). */
export const RAY = { few: 3, per: 40, most: 8, walk: 7, again: 3, wait: 30 };
const PUBLIC = new Set(['pool', 'park', 'playground', 'school', 'backstop', 'tallstop', 'outfield']);
export const inspects = (J) => !!J && !J.spec?.temp && !J.spec?.farm && (PUBLIC.has(J.shape) || !!J.spec?.barb);

const gateId = (r) => `gate${r.id}`;
export function faults(fence, build) {
  const gates = build.auto ? [] : fence.runs.filter((r) => r.gate && r.leaf && drags(r.leaf)).map((r) => { const s = fence.sides[r.side], k = r.s0 + r.len / 2; return { id: gateId(r), x: s.ax + s.ux * k, y: 5, z: s.az + s.uz * k, q: 0, say: r.leaf.slide ? 'This gate binds. Level it again' : 'This gate drags. Hang it again', redo: r.leaf.redo || 0 }; });
  const bad = build.foot ? fence.sides.flatMap((sd) => badOnes(fence, sd)).sort((a, b) => a.q - b.q) : [];      // only where he can point at one and do it again
  return { gates, bad, posts: fence.posts.filter((p) => p.state === 'set' && isBad(p.setQ)).length };
}

export function makeRay({ fence, build, say = () => {}, boss = true }) {
  let want = [], t = 0, posts = 0, tries = 0, live = [], stale = 0;
  const words = () => (R.st === 'look' ? (tries ? 'Inspector Ray is looking at it again' : 'Inspector Ray is here. He checks the fence before you get paid') : R.st === 'fail' ? `Inspector Ray: ${want.length} ${want.length === 1 ? 'thing' : 'things'} to put right first. No pay until then` : `Inspector Ray: passed${tries < 2 ? ' the first time' : ''}${posts ? `. ${posts} ${posts === 1 ? 'post stands' : 'posts stand'} crooked or at the wrong height, he wrote that down` : ''}`);
  const go = (st) => { if (R.st === st) return; R.st = st; t = 0; if (st) say(words(), st === 'look' ? 3.5 : 5); };
  /** Of what he named, what still stands as it was. A gate that has been off its latch since is good enough. */
  const few = () => Math.max(RAY.few, Math.round(fence.sides.reduce((a, s) => a + s.len, 0) / RAY.per));
  const open = () => { const F = faults(fence, build), by = new Map([...F.gates, ...F.bad].map((o) => [o.id, o])); return want.filter((w) => { const o = by.get(w.id); return o && !(o.redo > w.redo); }).map((w) => by.get(w.id)); };
  const R = {
    st: '', /** Set by play/rayman.js: the man himself is still walking the line. */ busy: null, get k() { return Math.min(1, t / (tries ? RAY.again : RAY.walk)); }, get tries() { return tries; }, get posts() { return posts; }, get words() { return R.st ? words() : ''; },
    may(dt) {
      if (!boss) return false; if (R.st === 'pass') return true; if (R.st === '') { go('look'); return false; }
      if (R.st === 'fail') { if (!open().length) go('look'); return false; }
      if ((t += dt) < (tries ? RAY.again : RAY.walk) || (t < RAY.wait && R.busy?.())) return false; const F = faults(fence, build); posts = F.posts;
      const left = tries ? open() : F.gates.length || F.bad.length > few() ? [...F.gates, ...F.bad].slice(0, RAY.most) : []; tries++; want = left.map((o) => ({ id: o.id, redo: o.redo || 0 })); go(want.length ? 'fail' : 'pass'); return R.st === 'pass';
    },
    list() { if (R.st !== 'fail') return []; const now = fence.t || 0; if (!(Math.abs(now - stale) < 0.25)) { stale = now; live = open(); } return live; },
    spot() { const L = fence.sides, all = L.reduce((a, s) => a + s.len, 0); let d = R.k * all; for (const s of L) { if (d <= s.len) return [s.ax + s.ux * d, s.az + s.uz * d]; d -= s.len; } const s = L[L.length - 1]; return [s.ax + s.ux * s.len, s.az + s.uz * s.len]; },
    tell(st) {
      if (R.st === 'look') return { text: words() }; const L = R.list(); if (!L.length) return null; const o = [...L].sort((a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z))[0];
      return { text: `Inspector Ray: ${L.length} to put right before you get paid. ${o.say}`, loud: true, mark: [o.x, o.y, o.z, o.say] };
    },
    pack: () => (R.st ? { st: R.st, w: want, p: posts, n: tries } : null),
    hear(p) { if (boss) return; if (!p || !['look', 'fail', 'pass'].includes(p.st)) { R.st = ''; return; } want = (Array.isArray(p.w) ? p.w : []).filter((w) => w && typeof w.id === 'string').slice(0, RAY.most).map((w) => ({ id: w.id, redo: +w.redo || 0 })); posts = +p.p | 0; tries = +p.n | 0; stale = -9; go(p.st); },
    /** For the friend's page: his walk goes on between two messages. */ tick(dt) { if (!boss && R.st === 'look') t += dt; },
  };
  return R;
}
