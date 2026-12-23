// gen/yard.js — what people keep in their yards. Items are plain records in lot feet;
// view/yard.js knows how to draw each kind. `solid` is [half width, half depth] or [radius].
import { lotToWorld } from './lot.js';

export const FENCES = ['wood', 'chain', 'picket', 'hedge', 'rail', 'iron', 'wood', 'chain', null];

const BIG = {                                         // the main feature of a yard: size it needs
  pool: [17, 11], roundPool: [10, 10], trampoline: [8, 8], garden: [11, 8], swings: [9, 6], clothesline: [10, 6],
  firepit: [8, 8], workshop: [10, 8], soccer: [9, 6], gazebo: [7.5, 7.5], boat: [5, 11],
};
const FLOWERS = ['#e8506a', '#f2b632', '#ffffff', '#b46be0', '#f07b3a', '#f29ac0', '#6a7be8'];

export function makeYard(R, lot, { mainFeature, season, treeSize, S }) {
  const H = lot.house, hw = lot.w / 2, items = (lot.items ||= []), taken = [];
  const near = lot.near, cust = lot.customer;
  const add = (t, x, z, rot, extra) => { const it = { t, x, z, rot: rot || 0, r: R.next(), ...extra }; items.push(it); return it; };
  const bush = (x, z, s, kind, tint) => { const [wx, wz] = lotToWorld(lot, x, z); S.bushes.push({ x: wx, z: wz, s, kind, tint: tint || R.pick(season.leaf), rot: R.range(0, 6.28) }); };
  const tree = (x, z, kind, s) => { const [wx, wz] = lotToWorld(lot, x, z); S.trees.push({ x: wx, z: wz, kind, s, rot: R.range(0, 6.28), tint: kind === 'spruce' || kind === 'cedar' ? R.pick(season.conifer) : season.blossom && kind === 'small' && R.chance(0.7) ? R.pick(season.blossom) : R.pick(season.leaf), near, yard: true }); };
  // Yard floor from the back wall to the back line.
  const zb = -lot.depth + 3, zf = (H.detGarage ? Math.min(H.rear, H.detGarage.z1 - 4) : H.rear) - 3;
  if (H.detGarage) taken.push([H.detGarage.x, H.detGarage.z1 - H.detGarage.d / 2, 9, 13]);
  const fits = (x, z, a, b) => !taken.some((t) => Math.abs(t[0] - x) < t[2] + a && Math.abs(t[1] - z) < t[3] + b);
  const spot = (a, b, edge) => {                      // a clear place for something a x b (half sizes)
    for (let k = 0; k < 40; k++) {
      let x = R.range(-hw + a + 2, hw - a - 2), z = R.range(zb + b, Math.max(zb + b + 0.1, H.rear - 4 - b));
      if (edge) { if (R.chance(0.6)) z = zb + b; else x = R.pick([-1, 1]) * (hw - a - 2); }
      if (fits(x, z, a, b)) { taken.push([x, z, a + 1.2, b + 1.2]); return [x, z]; }
    }
    return null;
  };

  if (lot.house.layout === 'shop') {                                     // the shop: cars out front, stock along the wall, the rest left clear for the storage yard and the trucks
    const x0 = H.x0, x1 = H.x1, cols = ['#b8bcc0', '#2a2d31', '#f0f0ec', '#7d1f1f', '#24405e'];
    add('pallets', x1 + 3, -43, 0, { solid: [2.2, 2.2] }); add('pallets', x1 + 3, -49.5, 0, { solid: [2.2, 2.2] }); add('drums', x1 + 2.6, -56, 0, { solid: [2] }); add('piperack', x1 + 3, -66, 0, { solid: [1.9, 5.2] });
    add('container', 30, -95, 0, { col: R.pick(['#8c3b2e', '#24405e', '#3f5a48', '#b4552b']), solid: [10, 4] }); add('dumpster', x0 + 12, -93, Math.PI / 2, { solid: [2.2, 3.9] }); add('pallets', x0 + 22, -92, 0, { solid: [2.2, 2.2] });
    add('car', x0 - 0.5, -14, 0, { kind: R.pick(['pickup', 'suv', 'sedan']), col: R.pick(cols), solid: [3.2, 8] }); if (R.chance(0.7)) add('car', x0 + 10.5, -14, 0, { kind: R.pick(['pickup', 'van', 'hatch']), col: R.pick(cols), solid: [3.2, 8] });
    add('flag', x0 - 6.5, -3.5, 0, { solid: [0.3] }); add('ac', H.ac.x, H.ac.z, 0, { solid: [1.5, 1.5] });
    return;
  }
  // Deck off the patio door.
  if (R.chance(near ? 0.85 : 0.5)) {
    const w = R.range(13, 19), d = R.range(10, 13);
    let x0 = Math.max(H.main.x0 + 0.5, H.patio.x - w / 2), x1 = Math.min(hw - 3, x0 + w);
    const z1 = H.main.z0, z0 = z1 - d;
    const low = R.chance(0.25);
    H.deck = { x0, x1, z0, z1, y: low ? 0.25 : H.base - 0.25, kind: low ? 'patio' : 'deck', col: R.pick(['#9a7350', '#7f6a56', '#8f8b84', '#a67c52']), rail: !low && R.chance(0.75), stair: R.range(x0 + 3, x1 - 3) };
    taken.push([(x0 + x1) / 2, (z0 + z1) / 2 - 2, (x1 - x0) / 2 + 0.5, d / 2 + 3.5]);
    if (near) {
      add('bbq', x1 - 2.4, z1 - 2.2, 0, { y: H.deck.y });
      add('table', (x0 + x1) / 2 - 1, z0 + d / 2 - 0.6, R.range(-0.2, 0.2), { y: H.deck.y, umb: R.chance(0.7) ? R.pick(['#c2442f', '#2f6d8c', '#e2c27a', '#3f7a4f', '#e9e4d6']) : null, top: R.pick(['#7a5a3e', '#e8e4da', '#3d4145']) });
    }
  } else taken.push([H.patio.x, H.main.z0 - 3, 4, 4]);

  if (cust) {                                         // our lot: left open, room to work
    const [wx] = [0]; void wx;
    tree(R.pick([-1, 1]) * R.range(7, 12), -lot.depth + R.range(16, 24), 'maple', treeSize * 0.8);
    add('birdbath', R.range(-6, 6), H.rear - 24, 0, { solid: [1] });
  } else if (near) {
    let big = null; for (let k = 0; k < 4 && !big; k++) { const t = mainFeature(), s = BIG[t], p = spot(...s, t === 'workshop' || t === 'boat' || t === 'soccer'); if (p) big = { t, p, s }; }
    if (big) {
      const { t, p, s } = big; let rot = 0;
      if (t === 'soccer') rot = p[0] > 0 ? -0.4 : 0.4;
      const solid = { pool: [s[0] - 1.5, s[1] - 1.5], roundPool: [9], trampoline: [6.6], workshop: [8, 6], gazebo: [6.5], boat: [3.6, 10], firepit: [2], swings: [7.5, 1.2], soccer: [8, 1.6] }[t];
      add(t, p[0], p[1], rot, { solid, col: R.pick(['#8c3b2e', '#4d6a7a', '#d8d2c2', '#5d6f52', '#7a5a3e']) });
      if (t === 'pool') { add('lounger', p[0] - 8, p[1] - 8.6, 0.1); add('lounger', p[0] - 3.5, p[1] - 8.6, -0.1); }
    }
    if ((!big || big.t !== 'workshop') && R.chance(0.6)) { const p = spot(5.6, 4.6, true); if (p) add('shed', p[0], p[1], p[1] < zb + 6 ? 0 : p[0] > 0 ? -Math.PI / 2 : Math.PI / 2, { solid: p[1] < zb + 6 ? [5, 4] : [5, 4], col: R.pick(['#8c3b2e', '#6f7f72', '#e6e0d0', '#7d6a58', '#51606b']), roof: R.pick(['#4b4a4d', '#5d4a3e']) }); }
    const small = R.shuffle(['garden', 'woodpile', 'chairs', 'doghouse', 'planter', 'ball', 'wheelbarrow', 'rainbarrel', 'kidpool', 'composter', 'bike']).slice(0, R.int(3, 5));
    for (const t of small) {
      const s = { garden: [5.5, 4], woodpile: [4, 1.4], chairs: [4, 3], doghouse: [2, 2.4], planter: [2, 2], ball: [0.6, 0.6], wheelbarrow: [2, 3], rainbarrel: [1.2, 1.2], kidpool: [3, 3], composter: [1.6, 1.6], bike: [2.6, 1] }[t];
      const p = spot(s[0], s[1], t === 'garden' || t === 'woodpile' || t === 'composter' || t === 'rainbarrel');
      if (p) add(t === 'garden' ? 'beds' : t, p[0], p[1], t === 'chairs' || t === 'bike' || t === 'wheelbarrow' ? R.range(0, 6.28) : 0, { solid: { woodpile: [4, 1.2], doghouse: [1.6, 2], composter: [1.5], rainbarrel: [1.1], beds: null }[t], col: R.pick(['#c2442f', '#2f6d8c', '#d39a2b', '#3f7a4f', '#e58bb0']) });
    }
  } else {
    if (R.chance(0.5)) { const p = spot(5.6, 4.6, true); if (p) add('shed', p[0], p[1], 0, { col: R.pick(['#8c3b2e', '#6f7f72', '#e6e0d0', '#7d6a58']), roof: '#4b4a4d' }); }
    if (R.chance(0.14)) { const p = spot(17, 11); if (p) add('pool', p[0], p[1], 0, { lite: true }); } else if (R.chance(0.2)) { const p = spot(8, 8); if (p) add('trampoline', p[0], p[1], 0, { lite: true, col: '#24405e' }); }
  }

  // Trees: along the back line mostly, sometimes one out front.
  const nTrees = cust ? 0 : near ? R.int(1, 3) : R.int(1, 3);
  for (let k = 0; k < nTrees; k++) {
    const p = spot(3, 3, true); if (!p) continue;
    const kind = R.pick(['maple', 'oak', 'birch', 'spruce', 'spruce', 'small', 'cedar']);
    tree(p[0], p[1], kind, treeSize * R.range(0.8, 1.2));
    if (near) items.push({ t: 'ring', x: p[0], z: p[1], r: 1.8 + R.next() });
  }
  const d = H.drive, openX = (x) => x < d.x0 - 3 || x > d.x1 + 3;
  if (R.chance(0.55)) for (let k = 0; k < 8; k++) { const x = R.range(-hw + 6, hw - 6), z = R.range(-11, -7); if (openX(x) && Math.abs(x - H.door.x) > 4) { tree(x, z, R.pick(['small', 'small', 'birch', 'spruce', 'maple']), treeSize * R.range(0.6, 0.85)); if (near) items.push({ t: 'ring', x, z, r: 2 }); break; } }

  // Beds along the front wall.
  if (near || lot.detail) {
    lot.beds = [];
    const z1 = H.main.z1, P = H.porch, full = P.kind === 'full' || P.kind === 'half';
    const bz = full ? P.z1 : z1, d0 = 0.2, dep = R.range(3, 4.5);
    for (const [a, b] of [[H.main.x0, H.door.x - 2.8], [H.door.x + 2.8, H.main.x1]]) {
      let x0 = a, x1 = b;
      for (const v of H.vols) if (v !== H.main && v.z1 > bz + 0.5) { if (v.x0 < x1 && v.x1 > x0) { if (v.x0 > x0 + 2) x1 = Math.min(x1, v.x0); else x0 = Math.max(x0, v.x1); } }
      if (x1 - x0 < 3) continue;
      lot.beds.push({ x0, x1, z0: bz + d0, z1: bz + dep, edge: R.chance(0.5) });
      const fl = R.pick(FLOWERS), style = R.int(0, 2);
      for (let x = x0 + 1.4; x < x1 - 0.8; x += near ? R.range(2.2, 3.2) : 4.4) {
        bush(x, bz + dep * 0.4, style === 1 ? R.range(0.75, 1) : R.range(0.9, 1.5), R.pick(['round', 'round', 'loose']));
        if (near && R.chance(0.75)) bush(x + R.range(-0.8, 0.8), bz + dep * 0.8, R.range(0.7, 1), 'flower', R.chance(0.7) ? fl : R.pick(FLOWERS));
      }
    }
    if (near && full && P.kind === 'half' && H.main.x1 - P.x1 > 5) bush(H.main.x1 - 2.4, H.main.z1 + 2, 1.4, 'round');
  }
  if (near) {
    // Out front: mailbox, bins, hoop, garden gnome level clutter.
    add('mailbox', d.x0 > 0 ? d.x0 - 1.6 : d.x1 + 1.6, 1.2, 0, { col: R.pick(['#2b2b2b', '#7d1f1f', '#e9e4d6', '#24405e', '#5d4a3e']), solid: [0.5] });
    if (R.chance(0.4)) add('bins', H.side * (hw - 3), H.main.z1 - 6, 0, { col: '#2d5a3c' });
    if (d.x1 - d.x0 > 12 && R.chance(0.45)) add('hoop', H.side > 0 ? d.x1 + 1.2 : d.x0 - 1.2, H.front + 1.5 + 3, 0, { solid: [0.5] });
    if (R.chance(0.3)) add('flag', H.door.x + (H.door.x > 0 ? -5 : 5), H.porch.z1 + 5, 0, { solid: [0.3] });
    items.push({ t: 'path', x0: H.porch.stair - 1.8, x1: H.porch.stair + 1.8, z0: H.porch.z1 + 2.2, to: d, mat: R.pick(['concrete', 'paver', 'flag']) });
    add('ac', H.ac.x, H.ac.z, 0, { solid: [1.5, 1.5] });
  }
}
