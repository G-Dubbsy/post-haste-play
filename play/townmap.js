// play/townmap.js: Career K5, the map of his work: the town from above, with every fence he built and its stars, the ones under way, today's calls, the shop, the truck, and
// what went to the other company. A picture made of text (SVG), so it needs no 3D and dev/map-check.mjs can read it.
//
//   pinsOf({ S, co, calls })                      [{ at, x, z, side, k, num, t, say }]   k: 'his' | 'long' | 'call' | 'theirs' | 'shop' | 'open'
//   mapHtml({ S, co, calls, truck, cash })        the map, the counts and the line under it      wireMap(el)   a tap on a pin says what it is
// Nearly every address lies along the one main street, so the pins stand in a row above and below it, each with a line to its own lot. The farm is far out of
// town: the road to it is drawn short.
import { reviewOf } from './stars.js';
import { RIVAL } from './prices.js';
import { lotToWorld } from '../gen/lot.js';

const W = 700, H = 372, MID = 186, FAR = 44, IN = 104, { max, min, round } = Math;
export const LOOKS = { his: ['#2f7d4f', '#fff', 'Yours'], long: ['#2d6a8e', '#fff', 'Under way'], out: ['#8a5a1e', '#fff', 'Your crew'], call: ['#e8641c', '#fff', "Today's calls"], theirs: ['#7a4a8c', '#fff', RIVAL.name], shop: ['#23303a', '#fff', 'The shop'] };
const AREA = { park: 'Park', school: 'School', diamond: 'Ball diamond' };

/** Who has which address. calls: today's, whoever's turn it is. */
export function pinsOf({ S, co, calls }) {
  const by = new Map(calls.map((c) => [c.at, c]));
  return S.sites.map((l) => {
    const c = by.get(l.key), done = co.done[l.key] !== undefined, r = reviewOf(co, l.key), s = co.sites?.[l.key], no = co.bids?.[l.key] === 'no', p = { at: l.key, x: l.x, z: l.z, side: l.side, num: l.num, k: 'open', t: '', say: '', s: 0 };
    if (l.shop) return { ...p, k: 'shop', t: 'Shop', say: 'The shop' };
    if (co.theirs?.[l.key]) return { ...p, k: 'theirs', t: RIVAL.name, say: co.theirs[l.key].k === 'left' ? `you left it half done, ${RIVAL.name} finished it` : co.theirs[l.key].k === 'late' ? `you gave no price, ${RIVAL.name} did` : `${RIVAL.name} was cheaper` };
    if (done) return { ...p, k: 'his', s: r?.s || 0, t: r ? '★'.repeat(r.s) : 'Built', say: r ? `your fence, ${r.s} of 5 stars. "${r.w}"` : 'your fence' };
    if (s) return { ...p, k: 'long', t: `${max(1, round(s.p * 100))}%`, say: `you are at it: ${max(1, round(s.p * 100))}% done` };
    if (co.out?.some((o) => o.at === l.key)) return { ...p, k: 'out', t: 'Crew', say: 'your crew is at work there' };
    if (c && !no) return { ...p, k: 'call', t: '', c, say: `${c.kind}, ${c.feet} ft` };
    return { ...p, say: 'no fence of yours here yet' };
  });
}
/** Side by side, none on top of another: each as near to its own x as it gets. */
export function spread(L, gap, lo, hi) { const a = [...L].sort((p, q) => p.px - q.px); a.forEach((p, i) => { p.at1 = max(i ? a[i - 1].at1 + gap : lo, min(hi, p.px)); }); for (let i = a.length - 1; i >= 0; i--) a[i].at1 = min(a[i].at1, i === a.length - 1 ? hi : a[i + 1].at1 - gap); return L; }

export function mapHtml({ S, co, calls, truck = null, cash = (v) => `$${v}` }) {
  const near = S.sites.filter((l) => !l.field), west = min(...near.map((l) => l.x)) - 160, east = max(...near.map((l) => l.x)) + 160, k = (W - IN - 24) / (east - west), kz = min(k, 0.2);
  const X = (x) => (x >= west ? IN + (x - west) * k : FAR + max(0, (x - west + 4000) / 4000) * (IN - FAR) * 0.7), Z = (z) => MID + max(-128, min(128, z * kz)), f1 = (v) => v.toFixed(1), farm = S.sites.find((l) => l.field);
  const roads = S.roads.edges.map((e) => [S.roads.nodes[e.a], S.roads.nodes[e.b]]).filter(([a, b]) => max(a.x, b.x) >= west).map(([a, b]) => `M${f1(X(max(a.x, west)))} ${f1(Z(a.z))}L${f1(X(min(b.x, east)))} ${f1(Z(b.z))}`).join('');
  const homes = S.lots.filter((l) => !l.field && !l.place && l.x > west && l.x < east && Math.abs(l.z) < 560).map((l) => { const [x, z] = lotToWorld(l, 0, -45); return `M${f1(X(x) - 3)} ${f1(Z(z) - 3)}h6v6h-6z`; }).join('');
  const P = pinsOf({ S, co, calls }); for (const p of P) { p.px = X(p.x); p.pz = Z(p.z + p.side * 45); } const shown = P.filter((p) => p.k !== 'open'); for (const s of [-1, 1]) spread(shown.filter((p) => p.side === s), 74, 38, W - 38);
  const areas = Object.entries(AREA).map(([id, n]) => { const L = S.sites.filter((l) => l.place === id); return L.length ? `<text x="${f1(X(L.reduce((a, l) => a + l.x, 0) / L.length))}" y="${L[0].side > 0 ? MID + 62 : MID - 54}" class="area">${n}</text>` : ''; }).join('') + (farm ? `<text x="${FAR}" y="${MID - 14}" class="area">Farm</text>` : '');
  const pin = (p) => { const [bg, ink] = LOOKS[p.k], up = p.side < 0, y = up ? 22 : H - 58, two = p.k === 'call' ? cash(p.c.pays) : p.t, wide = 68; return `<g class="pin" data-pin="${p.at}" tabindex="0" role="button" aria-label="${p.num}: ${p.say.replace(/"/g, '')}"><path d="M${f1(p.at1)} ${up ? y + 36 : y}L${f1(p.px)} ${f1(p.pz)}" stroke="${bg}" stroke-width="2" fill="none"/><circle cx="${f1(p.px)}" cy="${f1(p.pz)}" r="4.5" fill="${bg}" stroke="#fff" stroke-width="1.5"/><rect x="${f1(p.at1 - wide / 2)}" y="${y}" width="${wide}" height="36" rx="8" fill="${bg}"/><text x="${f1(p.at1)}" y="${y + 15}" fill="${ink}" class="num">${p.k === 'shop' ? 'Shop' : p.num}</text><text x="${f1(p.at1)}" y="${y + 29}" fill="${p.k === 'his' && p.s ? '#ffd23c' : ink}" class="two">${p.k === 'shop' ? p.num : two}</text></g>`; };
  const n = (v) => P.filter((p) => p.k === v).length, T = truck ? `<g transform="translate(${f1(X(truck.x))} ${f1(Z(truck.z))})"><circle r="7" fill="#fff" stroke="#c62f24" stroke-width="3"/><circle r="2.5" fill="#c62f24"/></g>` : '';
  const key = Object.entries(LOOKS).filter(([v]) => n(v)).map(([v, [bg, , t]]) => `<span><i style="background:${bg}"></i>${t}${v === 'shop' ? '' : `: ${n(v)}`}</span>`).join('') + (truck ? '<span><i style="background:#fff;border:3px solid #c62f24;box-sizing:border-box"></i>The truck</span>' : '');
  return `<style>.tmap{overflow-x:auto;border-radius:12px;background:#cfe0b8}.tmap svg{display:block;width:100%;min-width:620px;height:auto}.tmap text{text-anchor:middle;font-family:inherit;pointer-events:none}.tmap .num{font-size:14px;font-weight:800}.tmap .two{font-size:12px;font-weight:700}.tmap .area{font-size:13px;font-weight:800;fill:#3d5232;paint-order:stroke;stroke:#cfe0b8;stroke-width:5px;stroke-linejoin:round}.tmap .street{font-size:11px;font-weight:700;fill:#5b6066;text-anchor:start}.tmap .pin{cursor:pointer}.tmap .pin:focus{outline:none}.tmap .pin:focus rect,.tmap .pin.on rect{stroke:#fff;stroke-width:3}.mapkey{display:flex;flex-wrap:wrap;gap:4px 14px;justify-content:center;margin:8px 0;font-size:14px;font-weight:700}.mapkey i{display:inline-block;width:13px;height:13px;border-radius:7px;margin-right:5px;vertical-align:-2px}</style>
<div class="tmap"><svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg"><path d="${roads}" stroke="#9aa0a4" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M${IN} ${MID}H${W - 24}" stroke="#7f868b" stroke-width="9"/>${farm ? `<path d="M${FAR} ${MID}H${IN}" stroke="#7f868b" stroke-width="7" stroke-dasharray="9 6"/>` : ''}<path d="${homes}" fill="#b98f6c"/>${areas}<text x="${IN + 6}" y="${MID + 4}" class="street" style="fill:#fff">${S.name}</text>${shown.map(pin).join('')}${T}</svg></div>
<div class="mapkey">${key}</div><p id="pinsay">${n('open') ? `${n('open')} ${n('open') === 1 ? 'address' : 'addresses'} in this part of town still to come.` : ''} Tap a pin to see what it is.</p>`;
}
/** A tap on a pin, or Enter on it. With a controller it is enough to go to it (play/padcard.js). pins: pinsOf of the same town. */
export function wireMap(el, { S, co, calls }) {
  const P = new Map(pinsOf({ S, co, calls }).map((p) => [p.at, p])), esc = (s) => String(s).replace(/[<>&]/g, (c) => `&#${c.charCodeAt(0)};`);
  for (const g of el.querySelectorAll('[data-pin]')) { const go = () => { for (const o of el.querySelectorAll('.pin.on')) o.classList.remove('on'); g.classList.add('on'); const p = P.get(g.dataset.pin); el.querySelector('#pinsay').innerHTML = p.k === 'shop' ? '<b>The shop</b>' : `<b>${p.num} ${S.name}</b>: ${esc(p.say)}`; }; g.addEventListener('click', go); g.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.stopPropagation(); go(); } }); }
}
