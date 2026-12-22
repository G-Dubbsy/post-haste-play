// shared/rust.js: what level each of the company's big tools is (Career, play/toolrules.js LEVELS), for whoever draws them or makes their noise.
//   setLooks({ winch: 0, nailer: 3 })      0 rusty ... 5 gold. A tool that is not in it has its ordinary look (Quick Build, or not bought)
//   lookOf('winch')     its level, or null: the ordinary one      RUST.has('winch')     is it a rusty one?
//   onRust(fn)          fn() when any of that changes; hands back a way to stop. What each level looks and sounds like: shared/skins.js. No three.js.
export const RUST = new Set(); const told = new Set(), LEVEL = new Map();
export const lookOf = (id) => LEVEL.get(id) ?? null;
export function setLooks(by) {
  const now = Object.entries(by || {}).filter(([, v]) => Number.isInteger(v) && v >= 0); if (now.length === LEVEL.size && now.every(([k, v]) => LEVEL.get(k) === v)) return;
  LEVEL.clear(); RUST.clear(); for (const [k, v] of now) { LEVEL.set(k, v); if (!v) RUST.add(k); } for (const fn of [...told]) fn();
}
export const setRust = (list) => setLooks(Object.fromEntries(list.map((k) => [k, 0])));
export function onRust(fn) { told.add(fn); return () => told.delete(fn); }
