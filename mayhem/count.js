// mayhem/count.js — who did what to whom. Plain numbers, ready for the awards at the end of a Project.
export function makeCount() {
  const t = { knocks: 0, by: {}, downs: {}, how: {}, gnomes: 0, gnomesBy: {}, smashed: 0, cans: 0, chairs: 0, trips: 0, ducks: 0, dodges: 0, clangs: 0, rolls: 0, stops: 0, juggles: 0, holes: 0, holesBy: {}, rescues: 0, rescuesBy: {}, spills: 0, spillsBy: {}, tips: 0, tipsBy: {}, groundhogs: 0, taps: 0, gloves: 0, gooseHits: 0, gooseHitsBy: {}, troublesBy: {}, fastest: 0, longest: { ft: 0, who: null, by: null } };
  return {
    data: t, add(k, n = 1) { t[k] = (t[k] || 0) + n; },
    down(p, by, how, speed) { if (how === 'dive') return; t.knocks++; t.how[how] = (t.how[how] || 0) + 1; t.downs[p.id] = (t.downs[p.id] || 0) + 1; if (by && by !== p.id) t.by[by] = (t.by[by] || 0) + 1; if (how === 'trip') t.trips++; if (speed > t.fastest) t.fastest = Math.round(speed); },
    flight(p, ft) { if (p.how !== 'dive' && ft > t.longest.ft) t.longest = { ft: +ft.toFixed(1), who: p.id, by: p.by }; },
    hit(thing, by) { const k = { gnome: 'gnomes', can: 'cans', chair: 'chairs' }[thing.kind]; if (!k || thing.data.counted) return; thing.data.counted = true; t[k]++; if (k === 'gnomes' && by) t.gnomesBy[by] = (t.gnomesBy[by] || 0) + 1; },
    hole(p) { t.holes++; t.holesBy[p.id] = (t.holesBy[p.id] || 0) + 1; },
    rescue(by) { t.rescues++; if (by) t.rescuesBy[by] = (t.rescuesBy[by] || 0) + 1; },
    spill(by) { t.spills++; if (by) t.spillsBy[by] = (t.spillsBy[by] || 0) + 1; },
    tip(a, b) { t.tips++; for (const id of [a, b]) if (id) t.tipsBy[id] = (t.tipsBy[id] || 0) + 1; },
    trouble(kind, by) {
      if (kind === 'goose') { t.gooseHits++; if (by) t.gooseHitsBy[by] = (t.gooseHitsBy[by] || 0) + 1; return; }
      const map = { groundhog: 'groundhogs', sprinkler: 'taps', dog: 'gloves' };
      const k = map[kind]; if (k) t[k]++;
      if (by) t.troublesBy[by] = (t.troublesBy[by] || 0) + 1;
    },
  };
}
