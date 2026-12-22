// gen/house.js — one house from parts, as plain data in lot feet: x across the lot
// (0 = middle), z = 0 at the front lot line and negative going back, y up.
// A house is boxes ("vols") with roofs, plus the things stuck to them.

const SIDINGS = [
  ['siding', '#e9e4d6'], ['siding', '#cfd8d6'], ['siding', '#8fa3ad'], ['siding', '#b9c4a8'], ['siding', '#d9c49a'],
  ['siding', '#7f8f7c'], ['siding', '#f1efe8'], ['siding', '#a8563f'], ['siding', '#55707f'], ['siding', '#c7a98b'],
  ['siding', '#ddb9a0'], ['siding', '#6f7478'], ['batten', '#f0ede4'], ['batten', '#4f5a5c'], ['batten', '#8a9a86'],
  ['brick', '#a4553c'], ['brick', '#8a4333'], ['brick', '#b98a63'], ['brick', '#c9ab86'], ['brick', '#94705a'],
  ['stucco', '#e6d9bf'], ['stucco', '#d8cdb8'],
];
const BRICKS = [['brick', '#a4553c'], ['brick', '#8d4a38'], ['brick', '#b58e6b'], ['stone', '#a79d8c'], ['stone', '#8f8a82'], ['brick', '#7d5646']];
const ROOFS = ['#4b4a4d', '#5d4a3e', '#3d4449', '#6b5646', '#58606a', '#70483c', '#4a5347'];
const TRIMS = ['#f7f5ef', '#f7f5ef', '#f7f5ef', '#ece2cc', '#3b3a38', '#54423a'];
const DOORS = ['#9c2b24', '#22415e', '#2e5a43', '#d39a2b', '#5c3a26', '#23262a', '#3f7c85', '#7b2f4a', '#f0ece2'];
const SHUTTERS = ['#23313c', '#2d4636', '#5a2c26', '#2b2b2b', '#6d7d88'];
const LAYOUTS = ['frontGarage', 'frontGarage', 'sideGarage', 'detached', 'detached', 'bungalow', 'storeyHalf', 'doubleGable'];

const inside = (v, x, y, z) => x > v.x0 - 0.1 && x < v.x1 + 0.1 && z > v.z0 - 0.1 && z < v.z1 + 0.1 && y > v.y - 0.1 && y < v.y + v.h + (v.roof?.pitch || 0) * 4;

export function makeHouse(R, lotW, avoid, taste) {
  // Roll until it differs from every neighbour it can be compared with.
  let sid, layout, roofCol, tries = 0;
  do {
    sid = R.pick(SIDINGS); layout = R.pick(taste.layouts || LAYOUTS); roofCol = R.pick(ROOFS); tries++;
  } while (tries < 60 && avoid.some((a) => a && (a.sid[1] === sid[1] || a.layout === layout || (a.roofCol === roofCol && tries < 30))));

  const trim = sid[1] === '#f1efe8' || sid[1] === '#f0ede4' ? R.pick(['#3b3a38', '#f7f5ef', '#54423a']) : R.pick(TRIMS);
  const accent = R.chance(0.5) ? R.pick(BRICKS) : null;
  const gableSkin = R.pick([null, ['shake', sid[1]], ['batten', trim === '#3b3a38' ? '#f0ede4' : trim], ['shake', R.pick(SIDINGS)[1]]]);
  const H = { layout, sid, roofCol, trim, accent, gableSkin, door: null, vols: [], windows: [], gdoors: [], dormers: [], steps: [], lamps: [] };
  H.doorCol = R.pick(DOORS.filter((d) => d !== trim));
  H.shutter = R.chance(0.45) ? R.pick(SHUTTERS) : null;
  H.garageCol = R.pick([trim, '#f3f1ea', '#e0dccf', '#6a4a35', '#4a4d4f']);
  const g = R.pick([-1, 1]);                       // garage / driveway side
  H.side = g;
  const set = -R.range(21, 30);                    // front wall behind the lot line
  const base = R.range(1.0, 2.0);                  // foundation showing
  H.base = base;
  const maxW = lotW - 11;
  const roofK = R.pick(['gableX', 'gableX', 'hip', 'gableZ']);
  const vol = (x0, x1, zf, depth, h, roof, skin, y = base) => { const v = { x0, x1, z1: zf, z0: zf - depth, y, h, roof, skin: skin || sid }; H.vols.push(v); return v; };
  let main, garage = null, bump = null;

  const addGarage = (x0, x1, zf, depth, roof) => {
    garage = vol(x0, x1, zf, depth, 9.6, roof, sid, 0.2); garage.garage = true;
    const w = x1 - x0;
    if (w > 17) { if (R.chance(0.45)) { const k = w / 4; H.gdoors.push({ x: x0 + k + 0.2, w: 8.4, z: zf }, { x: x1 - k - 0.2, w: 8.4, z: zf }); } else H.gdoors.push({ x: (x0 + x1) / 2, w: 16, z: zf }); } else H.gdoors.push({ x: (x0 + x1) / 2, w: 9, z: zf });
    H.lamps.push({ x: x0 + 1.1, y: 8, z: zf }, { x: x1 - 1.1, y: 8, z: zf });
  };
  const pitch = R.pick([0.42, 0.5, 0.58, 0.67]);

  if (layout === 'frontGarage') {
    const gw = maxW > 52 ? 21 : 13.5, mw = Math.min(maxW - gw + (gw > 15 ? 6 : 0), R.range(28, 34));
    const tot = mw + gw - (gw > 15 ? 6 : 0), l = -tot / 2;
    const two = R.chance(0.8), depth = R.range(30, 36);
    const mx0 = g > 0 ? l : l + tot - mw, gx0 = g > 0 ? l + tot - gw : l;
    main = vol(mx0, mx0 + mw, set - 7, depth, two ? 18.6 : 9.6, { type: roofK === 'gableZ' ? 'hip' : roofK, pitch });
    addGarage(gx0, gx0 + gw, set, 21 + 7, { type: 'gableZ', pitch: Math.min(pitch, 0.55) });
  } else if (layout === 'sideGarage') {
    const gw = maxW > 50 ? 20 : 13, mw = Math.min(maxW - gw, R.range(29, 35)), l = -(mw + gw) / 2;
    main = vol(g > 0 ? l : l + gw, g > 0 ? l + mw : l + gw + mw, set, R.range(28, 34), 18.6, { type: roofK, pitch });
    addGarage(g > 0 ? l + mw : l, g > 0 ? l + mw + gw : l + gw, set - R.range(3, 7), 22, { type: R.pick(['gableX', 'hip']), pitch: Math.min(pitch, 0.5) });
  } else if (layout === 'bungalow') {
    const gw = R.chance(0.55) ? 13 : 0, mw = Math.min(maxW - gw, R.range(38, 44)), l = -(mw + gw) / 2;
    const mx0 = g > 0 ? l : l + gw;
    main = vol(mx0, mx0 + mw, set, R.range(26, 30), 9.8, { type: R.pick(['gableX', 'hip', 'hip']), pitch: R.pick([0.33, 0.42, 0.5]) });
    if (gw) addGarage(g > 0 ? l + mw : l, g > 0 ? l + mw + gw : l + gw, set - 2, 22, { type: 'gableX', pitch: 0.36 });
    const bw = R.range(13, 16), bx = g > 0 ? mx0 + 1.5 : mx0 + mw - 1.5 - bw;
    bump = vol(bx, bx + bw, set + R.range(3, 5), 12, 9.8, { type: 'gableZ', pitch: 0.5 }, accent || sid); bump.bump = true;
  } else if (layout === 'storeyHalf') {
    const mw = R.range(30, 36), l = -mw / 2 - g * 4;
    main = vol(l, l + mw, set, R.range(27, 30), 10.2, { type: 'gableX', pitch: 0.86 });
    const n = R.int(2, 3); for (let i = 0; i < n; i++) H.dormers.push({ x: l + mw * (i + 0.5) / n, z: set - 5.2, y: base + 10.2 + 0.86 * 3, w: 5, h: 5 });
  } else if (layout === 'doubleGable') {
    const mw = Math.min(maxW, R.range(36, 42)), l = -mw / 2;
    main = vol(l, l + mw, set - 3, R.range(26, 30), 18.6, { type: 'gableX', pitch });
    const bw = R.range(14, 17), bx = g > 0 ? l : l + mw - bw;
    bump = vol(bx, bx + bw, set, 12, 18.6, { type: 'gableZ', pitch: R.range(0.7, 0.95) }, accent || sid); bump.bump = true;
    if (R.chance(0.6)) { const ox = g > 0 ? l + mw - 9 : l + 2; H.dormers.push({ x: ox + 3.5, z: set - 8, y: base + 18.6 + pitch * 3, w: 4.6, h: 4.2 }); }
  } else {                                         // detached garage at the back, older house
    const mw = Math.min(maxW - 10, R.range(25, 31)), l = -mw / 2 - g * 5;
    main = vol(l, l + mw, set, R.range(30, 38), R.chance(0.75) ? 18.6 : 10, { type: R.pick(['gableZ', 'gableZ', 'hip']), pitch: R.range(0.6, 0.85) });
  }
  H.main = main;
  if (accent && !bump && main.h > 12 && R.chance(0.7)) main.lower = accent;      // brick below, siding above
  if (garage) garage.skin = main.lower || sid;

  // Room to drive past the house to the back? If not, park out front.
  const past = (g > 0 ? lotW / 2 - main.x1 : main.x0 + lotW / 2) > 13.4;
  if (!garage) {
    H.detGarage = null;
    if (past && (layout === 'detached' || R.chance(0.35))) H.detGarage = { w: 14, d: 22, x: g * (lotW / 2 - 10.5), z1: main.z0 - R.range(10, 16), skin: R.chance(0.6) ? sid : ['siding', '#e9e4d6'] };
  }

  // Front door: on the main box, clear of the garage and the bump.
  const lo = Math.max(main.x0, -99) + 3.4, hi = main.x1 - 3.4;
  const blocked = (x) => H.vols.some((v) => v !== main && x > v.x0 - 2.6 && x < v.x1 + 2.6 && v.z1 > main.z1 + 0.2);
  let dx = null; const want = R.chance(0.5) ? (lo + hi) / 2 : g > 0 ? lo + (hi - lo) * 0.28 : hi - (hi - lo) * 0.28;
  for (let k = 0; k < 40 && dx === null; k++) { const t = want + (k % 2 ? 1 : -1) * k * 0.5; if (t >= lo && t <= hi && !blocked(t)) dx = t; }
  if (dx === null) dx = want;
  H.door = { x: dx, z: main.z1, y: base, light: R.chance(0.5) };
  H.lamps.push({ x: dx + 2.6, y: base + 6.6, z: main.z1 });

  // Porch.
  const pk = R.pick(['stoop', 'hood', 'half', 'full', 'full', 'half']);
  let px0 = dx - 3.6, px1 = dx + 3.6, pd = 4.5;
  if (pk === 'full' || pk === 'half') {
    pd = R.range(6, 8); px0 = main.x0 + 0.3; px1 = main.x1 - 0.3;
    for (const v of H.vols) if (v !== main && v.z1 > main.z1 + 0.3) { if (v.x0 > dx) px1 = Math.min(px1, v.x0); else px0 = Math.max(px0, v.x1); }
    if (pk === 'half') { const c = 8; px0 = Math.max(px0, dx - c); px1 = Math.min(px1, dx + c); }
  }
  H.porch = { kind: pk, x0: px0, x1: px1, z0: main.z1, z1: main.z1 + pd, y: base, roofH: 8.9, rail: R.chance(0.65), posts: R.pick(['square', 'round', 'tapered']), gable: R.chance(0.4) && px1 - px0 < 18, stair: dx, floor: R.pick(['#8c8a86', '#a58a6c', '#7a6552']) };

  // Windows. Skip any spot another box or the porch roof covers.
  const grid = R.chance(0.55);
  const free = (x, y, z) => !H.vols.some((v) => inside(v, x, y, z));
  const win = (face, v, along, y, w, h, extra) => {
    const pos = face === 'f' ? [along, y, v.z1 + 0.6] : face === 'b' ? [along, y, v.z0 - 0.6] : face === 'l' ? [v.x0 - 0.6, y, along] : [v.x1 + 0.6, y, along];
    for (const d of [-w / 2, 0, w / 2]) if (!free(pos[0] + (face === 'f' || face === 'b' ? d : 0), y, pos[2] + (face === 'l' || face === 'r' ? d : 0))) return;
    if (face === 'f' && v === main && y < base + 9 && Math.abs(along - dx) < w / 2 + 2.5) return;
    H.windows.push({ face, x: face === 'l' ? v.x0 : face === 'r' ? v.x1 : along, z: face === 'f' ? v.z1 : face === 'b' ? v.z0 : along, y, w, h, grid, lit: R.next(), shut: !!H.shutter && face === 'f' && w < 5, ...extra });
  };
  for (const v of H.vols) {
    const w = v.x1 - v.x0, d = v.z1 - v.z0, floors = v.h > 14 ? 2 : 1;
    for (let f = 0; f < floors; f++) {
      const y = v.y + 5.3 + f * 9;
      if (!v.garage) {
        const n = v.bump ? 1 : Math.max(2, Math.round(w / 11)), big = R.chance(0.5) && f === 0;
        for (let i = 0; i < n; i++) win('f', v, v.x0 + w * (i + 0.5) / n, y, v.bump ? 7 : big ? 6 : 3.4, v.bump ? 4.8 : 4.6, v.bump ? { triple: true } : null);
        const nb = Math.max(2, Math.round(w / 12));
        for (let i = 0; i < nb; i++) if (!(f === 0 && i === 0)) win('b', v, v.x0 + w * (i + 0.5) / nb, y, R.pick([3.4, 5]), 4.2);
      }
      const ns = v.garage ? 1 : 2;
      for (const s of ['l', 'r']) for (let i = 0; i < ns; i++) if (R.chance(0.75)) win(s, v, v.z0 + d * (i + 0.5) / ns, y + (v.garage ? 0.5 : 0), R.pick([2.4, 3.2]), v.garage ? 2.4 : 4);
    }
  }
  // Patio door at the back; the deck goes here.
  const nb = Math.max(2, Math.round((main.x1 - main.x0) / 12));
  H.patio = { x: main.x0 + (main.x1 - main.x0) * 0.5 / nb, z: main.z0 };
  if (H.patio.x - main.x0 < 4.2) H.patio.x = main.x0 + 4.2;
  H.windows.push({ face: 'b', x: H.patio.x, z: main.z0, y: base + 3.5, w: 6, h: 6.8, patio: true, lit: R.next() });

  if (R.chance(0.7)) {
    const out = R.chance(0.55), s = -g;
    H.chimney = out ? { x: s > 0 ? main.x1 + 0.9 : main.x0 - 0.9, z: main.z1 - (main.z1 - main.z0) * R.range(0.35, 0.65), w: 1.8, d: 4.4, y0: 0, skin: accent || R.pick(BRICKS) } : { x: main.x0 + (main.x1 - main.x0) * R.range(0.3, 0.7), z: (main.z0 + main.z1) / 2 + R.range(-3, 3), w: 2.2, d: 2.8, y0: main.y + main.h, skin: R.pick(BRICKS) };
    const half = main.roof.type === 'gableX' || main.roof.type === 'hip' ? (main.z1 - main.z0) / 2 : (main.x1 - main.x0) / 2;
    H.chimney.top = main.y + main.h + main.roof.pitch * half + 2.6;
  }
  H.x0 = Math.min(...H.vols.map((v) => v.x0)); H.x1 = Math.max(...H.vols.map((v) => v.x1));
  H.front = Math.max(...H.vols.map((v) => v.z1)); H.back = main.z0;
  H.rear = Math.min(...H.vols.map((v) => v.z0));
  H.ac = { x: main.x0 + 3 + (H.patio.x - main.x0 < 12 ? (main.x1 - main.x0) - 6 : 0), z: main.z0 - 2 };

  // Driveway: to the garage doors, or past the house to the back garage.
  if (garage) { const pad = 0.6; H.drive = { x0: garage.x0 + pad, x1: garage.x1 - pad, z0: garage.z1 }; } else {
    const c = g * (lotW / 2 - 8.6) ; H.drive = { x0: c - 4.6, x1: c + 4.6, z0: H.detGarage ? H.detGarage.z1 : past ? main.z0 + 8 : Math.max(...H.vols.map((v) => v.z1)) + 3 };
    if (H.detGarage) H.detGarage.x = g * (lotW / 2 - 10.2);
  }
  H.drive.mat = R.pick(['asphalt', 'asphalt', 'concrete', 'paver', 'concrete']);
  return H;
}

/** A shop on a wide lot: one steel building, a paved front to park on, a wide drive beside it down to where the storage yard goes.
 *  Same fields as a house, plus pads (more paving), sign (the name on the wall) and dock (the line a delivery truck drives, lot feet). */
const SHOPS = [['Northside', 'Lakeview', 'Canal City', 'Escarpment', 'Harbourfront', 'Twelve Mile', 'Old Mill', 'Railside'], ['Supply', 'Rentals', 'Steel', 'Machine', 'Pipe & Valve', 'Truck Repair', 'Welding', 'Millwork']];
export function makeShop(R, lotW) {
  const H = makeHouse(R, 60, [], { layouts: ['bungalow'] }), cw = lotW / 2 - 0.4, x0 = -cw + 10, x1 = x0 + 40, z1 = -24, z0 = -86, dm = x1 + 17, sid = ['batten', R.pick(['#8fa3ad', '#b9b3a4', '#6f8790', '#a9b3a0'])], trim = R.pick(['#2c3a44', '#7d2a23', '#24405e']);
  const main = { x0, x1, z0, z1, y: 0.4, h: 17, roof: { type: 'gableX', pitch: 0.1 }, skin: sid }, w = (face, x, z, y, ww, h) => ({ face, x, z, y, w: ww, h, grid: false, lit: R.next(), shut: false }), name = `${R.pick(SHOPS[0])} ${R.pick(SHOPS[1])}`.toUpperCase();
  return Object.assign(H, { layout: 'shop', name, sid, trim, roofCol: '#c9cdd0', garageCol: '#e8e6df', shutter: null, gableSkin: null, side: 1, base: 0.4, vols: [main], main, dormers: [], chimney: null, deck: null, detGarage: null,
    gdoors: [{ x: x0 + 18, w: 11, h: 12, z: z1 }, { x: x0 + 32, w: 11, h: 12, z: z1 }], door: { x: x0 + 4.5, z: z1, y: 0.4, light: true }, lamps: [{ x: x0 + 7.4, y: 8, z: z1 }, { x: x0 + 25, y: 13.4, z: z1 }, { x: x1 - 0.6, y: 13.4, z: z1 }],
    porch: { ...H.porch, kind: 'stoop', x0: x0 + 1.4, x1: x0 + 7.6, z0: z1, z1: z1 + 4.5, y: 0.4, stair: x0 + 4.5, gable: false }, windows: [w('f', x0 + 10.2, z1, 5.4, 4, 4), ...[0.2, 0.5, 0.8].map((k) => w('b', x0 + 40 * k, z0, 11, 5, 2.4)), ...[0.25, 0.75].map((k) => w('l', x0, z1 + (z0 - z1) * k, 11, 5, 2.4))],
    patio: { x: x0 + 8, z: z0 }, ac: { x: x0 + 20, z: z0 - 2 }, x0, x1, front: z1, back: z0, rear: z0, drive: { x0: dm - 9, x1: dm + 9, z0: -76, mat: 'asphalt' },
    pads: [{ x0: x0 - 5, x1: dm - 9, z0: z1, z1: 0, mat: 'asphalt' }, { x0: x1 + 3.4, x1: cw - 3, z0: -77, z1: -32, mat: 'gravel' }], sign: { x: x0 + 20, y: 15.25, z: z1 + 0.34, w: 17.6, h: 2.2, text: name }, dock: { x: dm, hw: 4.2, front: -29, back: -80 } });
}
