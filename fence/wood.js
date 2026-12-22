// fence/wood.js — the wood fence as plain data: styles, real lumber sizes, how many boards a bay takes. No three.js.
//
// Real sizes (nominal vs actual): 4x4 post = 3 1/2 x 3 1/2 in., 2x4 stringer = 1 1/2 x 3 1/2 in., 1x6 board = 3/4 x 5 1/2 in.,
// 1x4 picket = 3/4 x 3 1/2 in. 8 ft bays (post centres). Three stringers over 5 ft, two under. Board counts use the ACTUAL face.
//   privacy        6 ft, 1x6 boards tight to each other
//   picket         4 ft, 1x4 pickets with a 2 1/2 in. gap, pointed tops
//   boardonboard   6 ft, 1x6 in two layers: the back layer 3 1/2 in. apart, the front layer over the gaps, 1 in. overlap each side
// Cedar left natural, or stained brown. Posts are cut to the line and capped.
export const IN = 1 / 12;
export const STYLES = {
  privacy: { height: 6, face: 5.5, gap: 0, layers: 1, top: 'dog', words: 'privacy fence' },
  picket: { height: 4, face: 3.5, gap: 2.5, layers: 1, top: 'point', words: 'picket fence' },
  boardonboard: { height: 6, face: 5.5, gap: 3.5, layers: 2, top: 'dog', words: 'board-on-board privacy fence' },
};
export const STAINS = { cedar: { words: 'cedar', board: '#c99a6b', post: '#b98a5c' }, brown: { words: 'brown-stained', board: '#7b4c2e', post: '#6c4127' } };
export const POST = 3.5 * IN, STRINGER = { t: 1.5 * IN, h: 3.5 * IN }, BOARD_T = 0.75 * IN, FOOT = 2 * IN;      // ground clearance under the boards

/** The spec for a wood fence. style: privacy, picket, boardonboard. stain: cedar, brown. */
export function woodSpec({ height, style = 'privacy', stain = 'cedar' } = {}) {
  const W = STYLES[style] ? style : 'privacy', S = STYLES[W], h = height || S.height, rows = h > 5 ? 3 : 2;
  return { height: h, colour: STAINS[stain] ? stain : 'cedar', weight: 'light', wood: true, style: W, bay: 8, rows,
    depth: { line: h > 5 ? 3 : 2.5, term: h > 5 ? 3.5 : 3 }, hole: { line: 10 / 24, term: 12 / 24 },      // 10 in. auger for line posts, 12 in. at ends, corners and gates
    od: { line: POST, term: POST, rail: STRINGER.h }, wire: 0.05 };
}
/** How high each stringer sits, bottom to top. */
export const rowsAt = (spec) => (spec.rows === 3 ? [0.75, spec.height / 2, spec.height - 0.75] : [0.55, spec.height - 0.55]);
/** Where the boards go across one bay of `len` feet: [{ s: middle along the bay, layer, w: face width }]. The last ones close up so
 *  the bay ends tight. */
export function boardsIn(spec, len) {
  const S = STYLES[spec.style] || STYLES.privacy, w = S.face * IN, out = [];
  if (S.layers === 2) {                                          // back layer, then the front layer over the gaps; nailed in turn, back, front, back ...
    const pitch = (S.face + S.gap) * IN, n = Math.max(1, Math.round(len / pitch)), p = len / n;
    for (let k = 0; k < n; k++) { out.push({ s: p * (k + 0.5), layer: 0, w }); if (k < n - 1) out.push({ s: p * (k + 1), layer: 1, w }); }
    return out;
  }
  const pitch = (S.face + S.gap) * IN, n = Math.max(1, Math.round(len / pitch)), p = len / n;
  for (let k = 0; k < n; k++) out.push({ s: p * (k + 0.5), layer: 0, w });
  return out;
}
/** Where the top of the boards should be (the string line). */
export const lineTop = (spec) => spec.height;
/** The height a post is cut to: a hair over the boards, under a cap. */
export const cutAt = (spec) => spec.height + (spec.style === 'picket' ? 3 : 1.5) * IN;
/** A post as it comes off the truck stands this far up out of the ground. */
export const rawTop = (spec) => spec.height + 1.1;
/** Plain words for the Project card. */
export const woodWords = (spec) => `${spec.height} ft ${STAINS[spec.colour].words} ${STYLES[spec.style].words}`;
/** What one bay of a run wants off the truck: a 2x4 for every stringer, one bundle of boards. */
export const bayNeeds = (spec) => ({ pipe: spec.rows, panel: 1 });
