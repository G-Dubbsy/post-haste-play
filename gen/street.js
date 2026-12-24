// gen/street.js — the whole neighbourhood from one number. Plain data only.
// Paper coordinates: u along the main street, v across it. Our block is the dozen
// lots west of the cross street at u = 216. The player can go two blocks or more each way,
// up to the last street all round; past that each side of town is closed by something real
// (S.edges), and the far side of it is only scenery.
import { stream, deck } from './rand.js';
import { makeLand } from './land.js';
import { makeHouse, makeShop } from './house.js';
import { makeYard, FENCES } from './yard.js';
import { lotToWorld } from './lot.js';
import { makeRoads, turn, choices, hidden } from './roads.js';
import { fenceTall, sortSolids, solidsAt, gapTo } from './solids.js';
import { fieldLot } from './field.js';
import { planAreas, growRoads, layAreas } from './areas.js';
import { layLocals } from './locals.js';
import { layHills } from './hills.js';
import { laySlope } from './slopelot.js';
export { lotToWorld, turn, choices, hidden, solidsAt, gapTo };

export const DIM = { road: 15, walk0: 21, walk1: 26, depth: 110, pitch: 272, zoneV: 136, cross: 216, gap: 260, bar: 42, shut: 54 };   // gap: last street to the next one across; bar, shut: fence line and road closure, from the last street's middle

/** How many towns are in winter: bare trees, snow on roofs and lawns, and it snows instead of raining (play/weather.js). */
const WINTER = 0.16;
const SEASONS = {
  summer: { leaf: ['#5f8f3a', '#4f7f35', '#6f9a3f', '#48753a', '#7da045'], conifer: ['#33573f', '#3a6145', '#2f5046'], grass: '#6c9a3f', fall: 0 },
  lateSummer: { leaf: ['#7b9a3c', '#6a8b36', '#8fa043', '#567d38', '#a3a045'], conifer: ['#37593c', '#2f5040'], grass: '#8a9d47', fall: 0 },
  fall: { leaf: ['#c8772b', '#b5462a', '#d9a233', '#8f9a3d', '#a83a2c', '#d48a2f', '#7d8f3c'], conifer: ['#38573c', '#2f4f42'], grass: '#849548', fall: 1 },
  winter: { leaf: ['#7d6a56', '#6f5f50', '#8a7560', '#75685a'], conifer: ['#2f4f3a', '#355741', '#2b4a40'], grass: '#8b8659', fall: 0 },
  spring: { leaf: ['#8fb54a', '#7fa945', '#a3bf55', '#74a04a'], conifer: ['#3d6647', '#356048'], grass: '#72a83f', fall: 0, blossom: ['#f3c6d3', '#fbeef0', '#e79ab4'] },
};

/** What a lot's fence line would be, in lot feet: both sides and the back, held in from the hedge so there is room to roll mesh outside it.
 *  `open` is the side of the house with the most room to walk round, and where the fence starts. */
export function lineOf(lot) { if (lot.field) return { cw: lot.w / 2 - 2, front: lot.plan.line, back: lot.plan.back, open: 1, room: 99 }; if (lot.place) return { ...lot.plan.line, open: 1, room: 99 }; const cw = lot.w / 2 - 0.4, H = lot.house, roomL = H.x0 + cw, roomR = cw - H.x1; return { cw, front: H.back - 4, back: -104.4, open: roomR >= roomL ? 1 : -1, room: Math.min(roomL, roomR) }; }
/** The same town with another of its addresses (S.sites) as the customer: for pricing the next Project, not for driving in. */
export const siteOf = (S, lot) => ({ ...S, customer: lot, line: lineOf(lot) });
const SHOP = 118, roomy = (lot) => { const H = lot.house, L = lineOf(lot); return !H.detGarage && L.room >= 8.5 && !(H.deck && Math.max(-H.deck.x0, H.deck.x1) > L.cw - 7) && L.front - L.back >= 34; };

/** at: which address on the street wants a fence this time, such as 'a3' (S.sites lists them). Everything else about the town stays the same.
 *  field: false leaves the farmer's field out (dev/farm-site-check.mjs compares the two). */
export function makeStreet(seed, at = null, { field = true } = {}) {
  const R = stream(seed, 'street');
  let seasonName = R.pick(['summer', 'summer', 'lateSummer', 'fall', 'spring']); if (stream(seed, 'winter').chance(WINTER)) seasonName = 'winter';
  const season = SEASONS[seasonName];
  const age = R.pick(['old', 'mid', 'new']);                  // big trees and brick, or young trees and garages
  const taste = { layouts: age === 'old' ? ['detached', 'detached', 'storeyHalf', 'bungalow', 'doubleGable', 'sideGarage', 'detached'] : age === 'new' ? ['frontGarage', 'frontGarage', 'sideGarage', 'doubleGable', 'frontGarage', 'sideGarage', 'bungalow'] : undefined };
  const S = {
    seed, DIMcross: DIM.cross, season, seasonName, age, streets: [], crosses: [], blocks: [], lots: [], sites: [], trees: [], bushes: [],
    poles: [], cars: [], signs: [], solids: [], stakes: [],
  };
  const treeSize = age === 'old' ? 1.15 : age === 'mid' ? 0.92 : 0.62;

  // ── Streets and blocks ────────────────────────────────────────────────
  const old = [DIM.cross]; let u = DIM.cross;
  while (u < 1250) { u += R.range(430, 620); old.push(u); }
  u = DIM.cross - R.range(860, 980); old.unshift(u);
  while (u > -1250) { u -= R.range(430, 620); old.unshift(u); }
  const c0 = old.indexOf(DIM.cross), XR = stream(seed, 'crosses'), far = () => XR.range(430, 560);
  const xs = [old[c0 - 3] ?? old[c0 - 2] - far(), old[c0 - 2], old[c0 - 1], DIM.cross, old[c0 + 1], old[c0 + 2]], P = DIM.pitch, zs = [-2 * P, -P, 0, P, 2 * P];
  const uL = xs[0], uR = xs[5], vT = zs[0], vB = zs[4], G = DIM.gap;
  S.crosses = [uL - G - far(), uL - G, ...xs, uR + G, uR + G + far()]; S.streets = [vT - G - P, vT - G, ...zs, vB + G, vB + G + P];
  S.inner = { u0: uL, u1: uR, v0: vT, v1: vB, xs, zs };      // the last streets the player can drive
  const areas = planAreas(seed, S);                           // the country starts at uL and runs on west (gen/areas.js)
  const land = S.land = makeLand(seed, { x0: areas.u0 - G - 60, x1: uR + G + 60, z0: vT - G - P - 100, z1: vB + G + P + 100 });
  const coreCol = c0 - 1;                                     // column of blocks our dozen sit in

  // ── Lots ──────────────────────────────────────────────────────────────
  const mainFeature = deck(R, ['pool', 'trampoline', 'garden', 'swings', 'clothesline', 'firepit', 'roundPool', 'workshop', 'soccer', 'gazebo', 'boat']);
  const custSide = R.pick([-1, 1]), custIndex = R.int(2, 3);
  for (let j = 0; j < S.streets.length - 1; j++) {
    for (let i = 0; i < S.crosses.length - 1; i++) {
      const rim = [i === 0 || i === 8, j === 0 || j === 7]; if (i === 1 || i === 7 || j === 1 || j === 6 || (rim[0] && rim[1])) continue;   // the gaps, and the far corners
      const row = j - 1, col = i - 5 + coreCol + 1, inner = !rim[0] && !rim[1];
      const v0 = S.streets[j], v1 = S.streets[j + 1], c0 = S.crosses[i], c1 = S.crosses[i + 1];
      const block = { row, col, inner, u0: c0 + DIM.road, u1: c1 - DIM.road, v0: v0 + DIM.road, v1: v1 - DIM.road, spans: { a: [], b: [] }, lots: [] };
      S.blocks.push(block);
      for (const side of [1, -1]) {                           // +1: faces the street at v0; -1: faces v1
        const front = side > 0 ? v0 + DIM.walk1 : v1 - DIM.walk1;
        const onMain = (side > 0 ? v0 : v1) === 0;
        const dirEnd = onMain && col > coreCol ? 1 : -1;      // count outward from the corner
        const L0 = c0 + DIM.walk1, L1 = c1 - DIM.walk1;
        const BR = stream(seed, `lots/${row}/${col}/${side}`);
        const widths = []; let left = L1 - L0;
        while (left > 0) {
          let w = Math.round(BR.range(57, 69)); if (!widths.length) w += 6;
          if (left - w < 50) w = left; if (w > 90) { w = left / 2; }
          if (onMain && col === coreCol + 1 && side === custSide && widths.length === 1 && left > 190) w = SHOP;      // the shop, across the side street
          widths.push(w); left -= w; if (left < 1) break;
        }
        let at = dirEnd < 0 ? L1 : L0, prev = null;
        widths.forEach((w, i) => {
          const lu = dirEnd < 0 ? at - w / 2 : at + w / 2; at += dirEnd * w;
          const core = onMain && col === coreCol && i < 6;
          const next = onMain && ((col === coreCol && i === 6) || (col === coreCol + 1 && i === 0));
          const HR = stream(seed, `house/${row}/${col}/${side}/${i}`);
          const lot = { u: lu, v: front, w, depth: DIM.depth, side, row, col, i, core, first: core || next, inner, near: inner, onMain, corner: i === 0 };
          lot.shop = w === SHOP; lot.house = lot.shop ? makeShop(HR, w) : makeHouse(HR, i === 0 ? w - 6 : w, [prev, block.lots.find((o) => o.side !== side && Math.abs(o.u - lu) < 40)?.house, onMain && S.lots.find((o) => o.onMain && Math.abs(o.u - lu) < 40 && o.side !== side)?.house], taste);
          // every second lot of our dozen wants a fence sooner or later: no house there that a machine can't get round
          const wants = core && (side === custSide ? i > 0 && (i - custIndex) % 2 === 0 : i % 2 === 1);
          if (wants) for (let t = 0; t < 24 && !roomy(lot); t++) lot.house = makeHouse(stream(seed, `house/${row}/${col}/${side}/${i}/${t}`), w, [prev], taste);
          prev = lot.house;
          lot.detail = inner ? 2 : 0;
          const p = land.place(lu, front);
          lot.x = p.x; lot.z = p.z; lot.y = p.y;
          lot.rot = p.rot + (side > 0 ? Math.PI : 0);
          if (lot.shop) { lot.customer = true; lot.key = `${side > 0 ? 'a' : 'b'}9`; S.sites.push(lot); }
          if (wants) { lot.customer = true; lot.key = `${side > 0 ? 'a' : 'b'}${i}`; S.sites.push(lot); if (side === custSide && i === custIndex) S.first = lot; }
          lot.num = 10 + (seed % 89) * 2 + (col > coreCol ? 28 + i * 4 : (6 - i) * 4) + (side > 0 ? 1 : 0);
          const tint = HR.range(-0.06, 0.06);
          lot.lawn = { tint, dry: HR.next(), stripes: HR.chance(0.55) ? HR.pick([0, Math.PI / 2, Math.PI / 4]) : -1 };
          const d = lot.house.drive, s = side > 0 ? -1 : 1;
          const a = lu + s * d.x0, b = lu + s * d.x1;
          block.spans[side > 0 ? 'a' : 'b'].push([Math.min(a, b), Math.max(a, b), d.mat]);
          block.lots.push(lot); S.lots.push(lot);
        });
      }
    }
  }

  // The farmer's field at the far end of the main street (gen/field.js): always the last of the sites, so every other address keeps its number.
  const farm = field ? fieldLot(S, seed, DIM) : null; if (farm) S.sites.push(farm);
  S.customer = S.sites.find((l) => l.key === at) || S.first; S.at = S.customer.key;
  // ── The first stretch: our dozen and the next lot past them each way ──
  const mainLots = S.lots.filter((l) => l.onMain);
  const zone = { left: {}, right: {}, v: DIM.zoneV };
  for (const side of [1, -1]) {
    const L = mainLots.find((l) => l.side === side && l.col === coreCol && l.i === 6), RR = mainLots.find((l) => l.side === side && l.col === coreCol + 1 && l.i === 0);
    zone.left[side] = L.u - L.w / 2; zone.right[side] = RR.u + RR.w / 2;
  }
  zone.roadL = Math.max(zone.left[1], zone.left[-1]) + 4; zone.roadR = Math.min(zone.right[1], zone.right[-1]) - 4;

  // ── Fences between back yards ─────────────────────────────────────────
  const fenceDeck = deck(R, FENCES), MR = stream(seed, 'more'), moreFences = deck(MR, FENCES);
  const addFence = (lot, f) => { (lot.fences ||= []).push(f); };
  for (const lot of S.lots) {
    const FR = stream(seed, `fence/${lot.row}/${lot.col}/${lot.side}/${lot.i}`);
    const hw = lot.w / 2, back = -lot.depth, start = Math.min(lot.house.back + FR.range(2, 12), -48);
    if (lot.first) {
      const nb = (dx) => mainLots.find((o) => o.side === lot.side && Math.abs(o.u - (lot.u + dx)) < 3 + o.w / 2 && o !== lot);
      const R1 = nb(hw + 1), L1 = nb(-hw - 1);                // neighbour toward +u / -u
      const s = lot.side > 0 ? -1 : 1;                        // +u is this way in lot feet
      lot.fenceKind = lot.customer ? null : fenceDeck();
      // Each lot owns the line on its +u side; nobody has one beside the customer.
      if (!lot.customer && !(R1 && R1.customer) && R1 && R1.first && lot.fenceKind) addFence(lot, { kind: lot.fenceKind, a: [s * hw, start], b: [s * hw, back], age: FR.next() });
      if (!R1 || !R1.first || lot.corner) { if (lot.col === coreCol) addFence(lot, { kind: FR.pick(['wood', 'iron', 'picket']), a: [s * hw, start], b: [s * hw, back], age: FR.next() }); }
      if (lot.fenceKind && (lot.fenceKind === 'wood' || lot.fenceKind === 'chain') && !lot.customer && !(R1 && R1.customer)) {
        const hx = s > 0 ? lot.house.x1 : lot.house.x0;       // short return to the house with the gate standing open
        if (Math.abs(s * hw - hx) > 8 && lot.house.side !== s) addFence(lot, { kind: lot.fenceKind, a: [s * hw, start], b: [hx + s * 4.6, start], age: 0.4, gate: [hx + s * 0.6, start, s] });
      }
      // Rear line: always something solid, set back behind the customer's line.
      const rear = lot.customer ? 'hedge' : FR.pick(['wood', 'wood', 'hedge', 'chain', 'iron', 'wood']);
      addFence(lot, { kind: rear, a: [-hw, back - (lot.customer ? 1.6 : 0)], b: [hw, back - (lot.customer ? 1.6 : 0)], age: FR.next(), rear: true });
      if (R1 && !R1.first && !R1.customer && lot.col !== coreCol) addFence(lot, { kind: moreFences(), a: [s * hw, start], b: [s * hw, back], age: 0.5 });
    } else if (lot.shop) addFence(lot, { kind: 'wood', a: [-hw, back - 1.6], b: [hw, back - 1.6], age: 0.6, rear: true }); else if (lot.inner) {
      const mine = S.blocks.find((b) => b.row === lot.row && b.col === lot.col).lots.filter((o) => o.side === lot.side && o !== lot), s = lot.side > 0 ? -1 : 1;
      const up = mine.find((o) => Math.abs(o.u - lot.u - hw - o.w / 2) < 2), down = mine.some((o) => Math.abs(lot.u - hw - o.u - o.w / 2) < 2);
      const k = lot.fenceKind = moreFences() ?? (FR.chance(0.5) ? 'wood' : null), end = () => FR.pick(['wood', 'iron', 'picket', 'hedge']);
      if (!up) addFence(lot, { kind: end(), a: [s * hw, start], b: [s * hw, back], age: FR.next() }); else if (k && !up.customer) addFence(lot, { kind: k, a: [s * hw, start], b: [s * hw, back], age: FR.next() });
      if (!down) addFence(lot, { kind: end(), a: [-s * hw, start], b: [-s * hw, back], age: FR.next() });
      const hx = s > 0 ? lot.house.x1 : lot.house.x0;
      if (up && !up.customer && (k === 'wood' || k === 'chain') && Math.abs(s * hw - hx) > 8 && lot.house.side !== s) addFence(lot, { kind: k, a: [s * hw, start], b: [hx + s * 4.6, start], age: 0.4, gate: [hx + s * 0.6, start, s] });
      if (lot.onMain || (lot.side > 0 && lot.row !== 2)) addFence(lot, { kind: FR.pick(['wood', 'wood', 'hedge', 'chain', 'iron', 'wood']), a: [-hw, back], b: [hw, back], age: FR.next(), rear: true });
    } else {
      const k = FR.pick(['wood', 'wood', 'wood', 'hedge', 'chain', 'picket']);
      if (FR.chance(0.75)) addFence(lot, { kind: k, a: [hw, start], b: [hw, back], age: FR.next() });
      if (lot.side > 0 && FR.chance(0.8)) addFence(lot, { kind: k, a: [-hw, back], b: [hw, back], age: FR.next() });
    }
  }
  for (let k = 0; k < 4; k++) R.range(8, 10.5);                // keeps old street numbers looking the same

  // ── Back yards, cars, trees ───────────────────────────────────────────
  const moreFeature = deck(MR, ['pool', 'trampoline', 'garden', 'swings', 'clothesline', 'firepit', 'roundPool', 'workshop', 'soccer', 'gazebo', 'boat', 'garden', 'swings']);
  const cars = ['sedan', 'suv', 'pickup', 'van', 'hatch'];
  const carCols = ['#b8bcc0', '#2a2d31', '#f0f0ec', '#7d1f1f', '#24405e', '#5c6166', '#3f5a48', '#b4552b', '#8d8f7d', '#1d4d6b'];
  for (const lot of S.lots) {
    const YR = stream(seed, `yard/${lot.row}/${lot.col}/${lot.side}/${lot.i}`);
    makeYard(YR, lot, { mainFeature: lot.first ? mainFeature : moreFeature, season, treeSize, S });
    const d = lot.house.drive;
    if (!lot.shop && YR.chance(lot.first ? 0.72 : lot.inner ? 0.6 : 0.4) && d.x1 - d.x0 > 7) {
      const wide = d.x1 - d.x0 > 15, n = wide && YR.chance(0.4) ? 2 : 1;
      const room = -d.z0, top = Math.max(d.z0, lot.house.front - 1);
      for (let k = 0; k < n; k++) if (room > 15) lot.items.push({ t: 'car', kind: YR.pick(cars), col: YR.pick(carCols), x: wide ? d.x0 + (k + 0.5) * (d.x1 - d.x0) / 2 : (d.x0 + d.x1) / 2, z: Math.min(-9, top + 10.5 + (wide ? 0 : YR.range(0, Math.max(0, -top - 20)))), rot: YR.chance(0.75) ? Math.PI : 0, solid: [3.2, 8] });
    }
  }
  // Parked at the curb, clear of driveways and the corner.
  const clearOfDrives = (cu, side, r) => !S.blocks.some((b) => { const sp = side > 0 ? (b.v0 === DIM.road ? b.spans.a : null) : (b.v1 === -DIM.road ? b.spans.b : null); return sp && sp.some(([a, c]) => cu > a - r && cu < c + r); });
  for (const side of [1, -1]) {
    for (let cu = -700; cu < 800; cu += R.range(34, 90)) {
      if (Math.abs(cu - DIM.cross) < 48 || Math.abs(cu - zone.roadL) < 30 || Math.abs(cu - zone.roadR) < 30 || !clearOfDrives(cu, side, 11)) continue;
      S.cars.push({ kind: R.pick(cars), col: R.pick(carCols), u: cu, v: side * (DIM.road - 3.7), rot: side > 0 ? -Math.PI / 2 : Math.PI / 2 });
    }
  }

  S.cars = S.cars.filter((c) => !xs.some((x) => Math.abs(x - c.u) < 50));
  for (const st of zs) for (const side of [1, -1]) {           // and along every other street you can drive
    const PR = stream(seed, `park/${st}/${side}`), bl = S.blocks.filter((b) => b.inner && (side > 0 ? b.v0 === st + DIM.road : b.v1 === st - DIM.road));
    for (let cu = uL + 60; cu < uR - 60; cu += PR.range(60, 190)) {
      if ((st === 0 && cu > -700 && cu < 800) || xs.some((x) => Math.abs(x - cu) < 50) || !bl.length || bl.some((b) => (side > 0 ? b.spans.a : b.spans.b).some(([a, c]) => cu > a - 11 && cu < c + 11))) continue;
      S.cars.push({ kind: PR.pick(cars), col: PR.pick(carCols), u: cu, v: st + side * (DIM.road - 3.7), rot: side > 0 ? -Math.PI / 2 : Math.PI / 2 });
    }
  }

  // ── Boulevard trees, hydro poles ──────────────────────────────────────
  const poleSide = R.pick([1, -1]); S.poleSide = poleSide;
  const kinds = R.shuffle(['maple', 'oak', 'birch']).slice(0, 2);
  for (let pu = DIM.cross - 34; pu > uL + 24; pu -= 112) S.poles.push({ u: pu, v: poleSide * 18.2, line: 0 });
  S.poles.reverse();
  for (let pu = DIM.cross + 44; pu < uR - 24; pu += 112) S.poles.push({ u: pu, v: poleSide * 18.2, line: 0 });
  for (const p of S.poles) for (const x of xs) if (Math.abs(p.u - x) < 32) p.u = x + (p.u < x ? -32 : 32);   // never in a corner
  S.poles.forEach((p, i) => { p.lamp = i % 2 === 0; p.can = i % 3 === 1; });
  const plant = (tu, tv, o) => { const p = land.place(tu, tv); S.trees.push({ x: p.x, z: p.z, ...o }); };
  for (const st of S.streets) for (const side of [1, -1]) {
    const main = st === 0;
    const inStreet = zs.includes(st);
    for (const [from, to, TR] of [[-1500, 1600, stream(seed, `blvd/${st}/${side}`)], [S.crosses[0], -1500, stream(seed, `blvd2/${st}/${side}`)], [1600, S.crosses[9], stream(seed, `blvd3/${st}/${side}`)]]) for (let tu = from; tu < to; tu += TR.range(34, 60)) {
      if (S.crosses.some((c) => Math.abs(tu - c) < 36)) continue;
      if (inStreet && st === (side > 0 ? vB : vT) && tu > uL && tu < uR && Math.abs(tu - DIM.cross) > 46) { plant(tu, st + side * 18.1, { kind: TR.pick(['maple', 'oak', 'birch']), s: treeSize * TR.range(0.8, 1.1), rot: TR.range(0, 6.28), tint: TR.pick(season.leaf), near: true, trunk: true }); continue; }
      const bl = S.blocks.find((b) => tu > b.u0 && tu < b.u1 && (side > 0 ? b.v0 === st + DIM.road : b.v1 === st - DIM.road));
      if (!bl || (side > 0 ? bl.spans.a : bl.spans.b).some(([a, c]) => tu > a - 3.5 && tu < c + 3.5)) continue;
      if (main && side === poleSide && S.poles.some((p) => Math.abs(p.u - tu) < 12)) continue;
      const small = main && side === poleSide;
      plant(tu, st + side * 18.1, { kind: TR.chance(0.75) ? kinds[side > 0 ? 0 : 1] : TR.pick(['maple', 'oak', 'birch', 'small']), s: treeSize * TR.range(0.85, 1.15) * (small ? 0.72 : 1), rot: TR.range(0, 6.28), tint: TR.pick(season.leaf), near: inStreet && tu > uL && tu < uR, trunk: true });
    }
  }
  for (const c of S.crosses) for (const side of [1, -1]) {
    const TR = stream(seed, `cross/${c}/${side}`);
    for (let tv = -1000; tv < 1000; tv += TR.range(38, 66)) {
      const isIn = xs.includes(c), inRow = tv > vT && tv < vB; if (S.streets.some((s) => Math.abs(tv - s) < 36) || (!inRow && (!isIn || Math.abs(tv) < vB + G || c + side * 18 < uL || c + side * 18 > uR))) continue;
      if (inRow && !isIn && (side > 0) === (c === uL - G)) continue;   // no trees in the gap
      if (isIn && (c + side < uL || c + side > uR) && Math.abs(tv) < 46) continue;
      plant(c + side * 18.1, tv, { kind: TR.pick(['maple', 'oak', 'birch']), s: treeSize * TR.range(0.8, 1.1), rot: TR.range(0, 6.28), tint: TR.pick(season.leaf), near: isIn && inRow, trunk: true });
    }
  }

  // ── What closes each side of town. Origin: the through road at the last street's middle;
  // z runs outward, x along it. lotToWorld(edge, x, z) gives ground feet. ──
  const ER = stream(seed, 'edges'), kinds4 = ER.shuffle(['river', 'canal', 'rail', 'works']), B = DIM.bar, side4 = [
    ['W', uL, 0, -Math.PI / 2, vT, vB, 1], ['E', uR, 0, Math.PI / 2, vT, vB, -1], ['N', DIM.cross, vT, Math.PI, uL - DIM.cross, uR - DIM.cross, -1], ['S', DIM.cross, vB, 0, uL - DIM.cross, uR - DIM.cross, 1]];
  S.edges = side4.map(([side, x, z, rot, lo, hi, dir], i) => {
    const span = (a, b) => (dir > 0 ? [a, b] : [-b, -a]), we = i < 2, R2 = ER.next();
    return { side, kind: kinds4[i], x, z, rot, curb: span(lo - DIM.road, hi + DIM.road), bar: span(lo - B, hi + B), verge: we ? span(lo - B, hi + B) : span(lo - DIM.road, hi + DIM.road), run: we ? [-(vB + G + P + 60), vB + G + P + 60] : span(lo - B, hi + B), flip: R2 < 0.5 ? -1 : 1, seed: Math.floor(ER.next() * 1e6) };
  });
  // A water tower and a church stand in two of the far corners of town.
  const LR = stream(seed, 'landmarks'), q4 = LR.shuffle([[-1, -1], [-1, 1], [1, -1], [1, 1]]);
  S.marks = ['tower', 'church'].map((kind, i) => ({ kind, u: (q4[i][0] < 0 ? uL : uR) + q4[i][0] * LR.range(440, 480), v: q4[i][1] * (vB + LR.range(90, 170)) }));
  const names = ['Maple', 'Birchwood', 'Orchard', 'Vine', 'Lakeview', 'Queen', 'Ridge', 'Elmwood', 'Canal', 'Glen'], ends = ['St', 'Ave', 'Cres', 'Dr', 'Rd'];
  S.name = `${R.pick(names)} ${R.pick(ends)}`;
  const NR = stream(seed, 'names'), more = NR.shuffle([...names, 'Church', 'Willow', 'Station', 'Victoria', 'Forks', 'Steele', 'Clarence', 'Fares', 'Elm'].filter((n) => !S.name.startsWith(n)));
  let nk = 0; const nm = () => `${more[nk++]} ${NR.pick(ends)}`;
  S.roads = makeRoads(S, xs, zs, { x: zs.map((z) => (z === 0 ? S.name : nm())), z: xs.map(nm) });
  growRoads(S, areas, DIM);
  for (const e of S.edges) { const [ex, ez] = lotToWorld(e, 0, DIM.shut), n = S.roads.nodes.find((q) => q.x === e.x && q.z === e.z); S.roads.stubs.push({ node: n.id, x: ex, z: ez, side: e.side, kind: e.kind }); }
  for (const n of S.roads.nodes) {
    for (const h of n.stops) S.signs.push({ u: n.x + Math.sin(h) * 19 + Math.cos(h) * 18.5, v: n.z + Math.cos(h) * 19 - Math.sin(h) * 18.5, kind: 'stop', rot: h });
    const e = S.roads.edges.filter((q) => q.a === n.id || q.b === n.id), sx = n.col === 0 || n.col === -2 ? 1 : -1, sz = n.row === 0 ? 1 : n.row === 4 ? -1 : n.stops.some((h) => Math.abs(Math.sin(h)) > 0.5) ? -1 : 1;
    S.signs.push({ u: n.x + sx * 22.8, v: n.z + sz * 17.4, kind: 'name', rot: 0, names: [e.find((q) => q.axis === 'x').name, e.find((q) => q.axis === 'z').name] });
  }
  S.signs.push({ u: 60, v: -poleSide * 16.6, kind: 'speed', rot: Math.PI / 2 });

  layAreas(S, areas, farm, DIM); laySlope(S, DIM); layHills(S);      // all of the town is made: now the industry, the country, and the field out in it
  if (at && S.at !== at) { S.customer = S.sites.find((l) => l.key === at) || S.first; S.at = S.customer.key; }      // the yard in the industrial blocks and the places (gen/places.js) are only there now

  const C = S.customer, H = C.house; S.line = lineOf(C); const { cw } = S.line; S.num = C.num;
  // Nothing bushy to the ground hangs over the line: you couldn't see the work through it.
  for (const C of S.sites) { const L = lineOf(C), cw = L.cw, c = Math.cos(C.rot), s = Math.sin(C.rot), low = (t) => { const dx = t.x - C.x, dz = t.z - C.z, x = dx * c - dz * s, z = dx * s + dz * c; return Math.abs(x) < cw + 17 && z < L.front + 22 && z > L.back - 17; }; const beside = (t) => { const dx = t.x - C.x, dz = t.z - C.z, x = dx * c - dz * s, z = dx * s + dz * c; return Math.min(Math.abs(Math.abs(x) - cw), Math.abs(z - L.back)) < 14; };
    S.trees = S.trees.filter((t) => !(low(t) && (t.kind === 'spruce' || t.kind === 'cedar' || (t.kind === 'small' && beside(t))))); }
  // Where your truck is parked: at the curb in front of the house, clear of the driveway. Nobody else parks there.
  { const s = C.side > 0 ? -1 : 1, dm = (H.drive.x0 + H.drive.x1) / 2, tx = C.curb !== undefined ? C.curb : dm > 0 ? -cw + 13 : cw - 13, u = C.u + s * tx; S.truck = { x: u, z: C.side * 10.9, heading: C.side > 0 ? -Math.PI / 2 : Math.PI / 2 };
    S.cars = S.cars.filter((c) => Math.sign(c.v) !== C.side || Math.abs(c.v) > 15 || Math.abs(c.u - C.u) > C.w / 2 + 26); }

  // Nothing of the neighbours' leaning on a line that wants a fence: no composter or woodpile to roll mesh past
  for (const C of S.sites) { const L = lineOf(C), c = Math.cos(C.rot), s = Math.sin(C.rot);
    for (const l of mainLots) if (l !== C && Math.abs(l.u - C.u) < 100 && l.side === C.side) l.items = l.items.filter((it) => { if (!it.solid) return true; const [wx, wz] = lotToWorld(l, it.x, it.z), dx = wx - C.x, dz = wz - C.z, x = dx * c - dz * s, z = dx * s + dz * c, r = Math.max(...it.solid) + 3.5; return !(Math.abs(Math.abs(x) - L.cw) < r && z < L.front + r && z > L.back - r); }); }

  finishSolids(S); layLocals(S);
  // Start on the sidewalk across from the customer, looking along the street.
  const back = -C.side;
  const inTheWay = (o, x, z) => (o.tag === 'car' && Math.abs(o.z) < 15 && Math.abs(o.z - z) < 10 ? o.x < x + 12 && o.x > x - 26 : gapTo(o, x, z) < 2);   // and no parked car filling the view
  let sx = C.curb !== undefined ? S.truck.x + 70 : Math.min(C.u + 96, 170); for (let k = 0; k < 60 && S.solids.some((o) => inTheWay(o, sx, back * 3)); k++) sx -= 3;
  S.spawn = { x: sx, z: back * 3, yaw: Math.PI / 2 - back * 0.13, pitch: 0.0 };
  return S;
}

/** Can a machine get round this customer's yard? Detached garages and tight side yards can't be fenced yet. */
export function fits(S) {
  const C = S.customer, H = C.house, L = S.line; if (H.detGarage || L.room < 8.5) return false;
  if (H.deck && Math.max(-H.deck.x0, H.deck.x1) > L.cw - 7) return false;
  if (L.front - L.back < 34) return false;
  // room for a man and a roll of mesh outside the line, and the machine inside it
  const pts = [[L.cw, L.front, L.cw, L.back], [L.cw, L.back, -L.cw, L.back], [-L.cw, L.back, -L.cw, L.front]], clear = (x, z, r) => { const [wx, wz] = lotToWorld(C, x, z); return !solidsAt(S, wx, wz).some((n) => S.solids[n].tag !== 'fence' && gapTo(S.solids[n], wx, wz) < r); };
  for (const [ax, az, bx, bz] of pts) { const n = 20, ox = az === bz ? 0 : Math.sign(ax), oz = az === bz ? -1 : 0; for (let i = 0; i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; if (!clear(x + ox * 2.3, z + oz * 2.3, 1) || !clear(x - ox * 4.5, z - oz * 4.5, 1.7)) return false; } }
  return true;
}

// Everything you can bump into, as turned boxes {x, z, hx, hz, rot, top} and circles
// {x, z, r}. Only built for the area the player can reach.
function finishSolids(S) {
  const box = (x, z, hx, hz, rot, top, tag) => S.solids.push({ x, z, hx, hz, rot, top, tag }), is = (of, lot) => Object.assign(S.solids[S.solids.length - 1], { of, lot });   // the thing itself, so it can be knocked loose (mayhem/crash.js)
  const lotBox = (lot, x0, x1, z0, z1, top, tag) => { const [x, z] = lotToWorld(lot, (x0 + x1) / 2, (z0 + z1) / 2); box(x, z, Math.abs(x1 - x0) / 2, Math.abs(z1 - z0) / 2, lot.rot, top, tag); };
  for (const lot of S.lots) {
    if (!lot.near) continue;
    const H = lot.house;
    for (const v of H.vols) lotBox(lot, v.x0, v.x1, v.z0, v.z1, v.y + v.h + 8, 'house');
    if (H.detGarage) lotBox(lot, H.detGarage.x - H.detGarage.w / 2, H.detGarage.x + H.detGarage.w / 2, H.detGarage.z1 - H.detGarage.d, H.detGarage.z1, 14, 'garage');
    const P = H.porch; if (!lot.field) lotBox(lot, P.x0, P.x1, P.z0, P.z1, P.y + 9, 'porch');
    if (H.deck && H.deck.y > 0.6) lotBox(lot, H.deck.x0, H.deck.x1, H.deck.z0, H.deck.z1, H.deck.y, 'deck');
    for (const it of lot.items) if (it.solid) {
      const [x, z] = lotToWorld(lot, it.x, it.z);
      if (it.solid.length === 1) S.solids.push({ x, z, r: it.solid[0], top: 8, tag: it.t }); else box(x, z, it.solid[0], it.solid[1], lot.rot + (it.rot || 0), lot.field ? 4.5 : 9, it.t); if (!lot.field) is(it, lot);      // a bale or a trough does not get knocked down the street
    }
    for (const f of lot.fences || []) {
      const [ax, az] = lotToWorld(lot, ...f.a), [bx, bz] = lotToWorld(lot, ...f.b);
      wall(S, ax, az, bx, bz, f.kind === 'hedge' ? 1.5 : 0.25, lot.field ? 4 : 7, 'fence'); S.solids.at(-1).tall = fenceTall(f);
    }
  }
  for (const q of S.plots) {                                   // what stands in the fields: old fences, bales, troughs
    for (const it of q.items) if (it.solid) box(q.x + it.x, q.z + it.z, it.solid[0], it.solid[1], it.rot || 0, 4.5, it.t);
    for (const f of q.fences) wall(S, q.x + f.a[0], q.z + f.a[1], q.x + f.b[0], q.z + f.b[1], 0.25, 4, 'fence');
  }
  for (const q of S.lookout?.solids || []) S.solids.push(q);
  for (const c of S.cars) { box(c.u, c.v, 3.2, 8, c.rot, 5.5, 'car'); is(c); }
  for (const t of S.trees) if (t.near) S.solids.push({ x: t.x, z: t.z, r: 0.9 * t.s, top: 30, tag: 'tree' });
  for (const p of S.poles) S.solids.push({ x: p.u, z: p.v, r: 0.7, top: 35, tag: 'pole' });
  S.poles.filter((p) => !p.out).forEach((p, i) => { if (i % 4 !== 2 || S.signs.some((s) => Math.hypot(s.u - p.u - 2.3, s.v - p.v) < 2)) return; p.hydrant = [p.u + 2.3, p.v]; S.solids.push({ x: p.u + 2.3, z: p.v, r: 0.7, top: 2.6, tag: 'hydrant' }); });      // a fire hydrant right beside every fourth pole, where nothing drives or parks anyway
  for (const s of S.signs) { S.solids.push({ x: s.u, z: s.v, r: 0.3, top: 9, tag: 'sign' }); is(s); }
  // The four sides of town: a fence or guardrail all along, stepping out to meet the road closure.
  for (const e of S.edges) {
    const w = DIM.road + 5, line = (x0, z0, x1, z1) => { const [ax, az] = lotToWorld(e, x0, z0), [bx, bz] = lotToWorld(e, x1, z1); wall(S, ax, az, bx, bz, 0.6, 8, 'edge'); };
    line(e.bar[0], DIM.bar, -w, DIM.bar); line(w, DIM.bar, e.bar[1], DIM.bar); for (const x of [-w, w]) line(x, DIM.bar, x, DIM.shut + 1); line(-w, DIM.shut, w, DIM.shut);
  }
  S.bounds = { x0: S.inner.u0 - 60, x1: S.inner.u1 + 60, z0: S.inner.v0 - 60, z1: S.inner.v1 + 60 };   // only a backstop, behind all of that
  sortSolids(S);
}
function wall(S, ax, az, bx, bz, half, top, tag) {
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
  S.solids.push({ x: (ax + bx) / 2, z: (az + bz) / 2, hx: L / 2, hz: half, rot: -Math.atan2(dz, dx), top, tag });
}
