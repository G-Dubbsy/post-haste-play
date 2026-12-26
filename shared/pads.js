// shared/pads.js: which controller he plays with. A browser lists every device that says it is one: a second controller, a wheel, a headset, the made-up one of a controller
// program. The one he uses need not be the first, so it is not taken by its place in the list.
//
//   const g = thePad();      the one in use, or null. Ask as often as you like.
//
// In use: the last one on which a button went down or a stick went a good way. One that lies there with a button stuck, or a stick that is off to one side, says that once and
// is quiet after. Two that do the same at the same moment (the real one and a program's copy of it) stay with the one that was there. Until one is used: the first in the list.
const FAR = 0.35, SAME = 250;
/** Do the two say the same right now? A program's copy of the real one does. */
const alike = (a, b) => ![...a.axes].slice(0, 4).some((v, i) => Math.abs(v - (b.axes[i] || 0)) > FAR) && a.buttons.every((q, i) => !!q?.pressed === !!b.buttons[i]?.pressed);
export function makePads(list = () => navigator.getGamepads?.() || [], clock = () => performance.now()) {
  const seen = new Map(); let mine = -1;
  return () => {
    const now = clock(), L = [...list()].filter((p) => p && p.connected); for (const i of [...seen.keys()]) if (!L.some((p) => p.index === i && p.id === seen.get(i).id)) seen.delete(i);
    if (!L.length) { mine = -1; return null; }
    for (const p of L) {
      const down = p.buttons.map((b) => !!b?.pressed), ax = [...p.axes].slice(0, 4), q = seen.get(p.index); if (!q) { seen.set(p.index, { id: p.id, down, ax, at: down.some(Boolean) ? now : -1e9 }); continue; }
      if (down.some((d, i) => d && !q.down[i]) || ax.some((v, i) => Math.abs(v - (q.ax[i] || 0)) > FAR)) { q.at = now; q.ax = ax; } q.down = down;
    }
    const at = (p) => seen.get(p.index).at, had = L.find((p) => p.index === mine), last = L.reduce((a, p) => (at(p) > at(a) ? p : a)), g = !had ? last : at(last) - at(had) > SAME || (at(last) > at(had) && now - at(last) > SAME && !alike(had, last)) ? last : had; mine = g.index; return g;
  };
}
export const thePad = makePads();
