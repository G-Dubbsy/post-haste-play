// duo/tearsync.js — TEAR OUT AND REPLACE for two players: keeps both copies of the old fence and its scrap the same.
// The old fence itself goes through duo/fencesync.js like the new one. The scrap is a list that grows on both computers:
// each numbers its own pieces (fence/old.js addScrap), and when both grab the same piece the host keeps it. No three.js.
//   const T = makeTearSync(fence, { boss })   T.take() / T.all() / T.put(m) / T.step(dt), like makeFenceSync
import { makeFenceSync } from './fencesync.js';
import { diff, clone } from './tree.js';

const KEYS = ['k', 'side', 'x', 'z', 'h', 'len', 'r', 'ball', 'term', 'br', 'st', 'by', 'slot', 'q', 'th', 'messy'];
const r3 = (v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : typeof v === 'boolean' ? (v ? 1 : 0) : v);

/** who: the number of who plays here. from: whose changes come in through this one (the host has one for each friend; like: his first). */
export function makeTearSync(fence, { boss, who = boss ? 0 : 1, from = 1, like = null }) {
  const O = fence.old; if (!O) return null; O.who = who;
  const F = makeFenceSync(O, { boss, like: like?.F }), pick = (p) => { const o = {}; for (const k of KEYS) if (p[k] !== undefined && p[k] !== null) o[k] = r3(p[k]); return o; };
  const tree = () => Object.fromEntries(O.scrap.map((p) => [p.id, pick(p)]));
  let known = tree(); const bare = {};
  function put(d) {
    for (const id in d) {
      const v = d[id]; let p = O.scrap.find((q) => String(q.id) === id);
      if (!p) { if (v === null) continue; p = { id: Number(id), st: 'lie', by: -1, slot: -1, q: 0, r: 0.2, ball: false, h: 0, len: 1 }; O.scrap.push(p); }
      if (v === null) continue;
      const mineHeld = p.st === 'held' && p.by === O.who, had = p.st === 'held' && p.by !== from;
      for (const k in v) {
        if (boss && mineHeld && (k === 'st' || k === 'by') && v.by !== O.who) continue;      // both grabbed it: the host keeps it
        if (boss && had && p.by > 0 && p.by !== from && (k === 'st' || k === 'by')) continue;      // another friend had it first
        if (!boss && mineHeld && k === 'by' && v[k] !== O.who && (v.st ?? 'held') === 'held') { p.by = v[k]; continue; }        // the host had it first: let go
        p[k] = k === 'ball' || k === 'term' || k === 'messy' ? !!v[k] && v[k] !== 0 : v[k];
      }
      (known[id] ||= {}); Object.assign(known[id], v);
    }
  }
  return {
    F, take() { const f = F.take(), d = diff(known, tree()); return f || d ? { f, d } : undefined; },
    all() { known = tree(); return { f: F.all(), d: diff(clone(bare), clone(known)) }; },
    put(m) { let back = false; if (m.f) back = F.put(m.f); if (m.d) put(m.d); return back; },
    step(dt) { F.step(dt); }, settle() { F.settle(); },
  };
}
