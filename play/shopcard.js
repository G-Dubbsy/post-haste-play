// play/shopcard.js: Career K2 on the page: the list of what the company owns and what is for sale or for rent, the day sheet, and the keys for Career's cards.
// It draws and it asks; what may be bought and what it costs is play/spend.js, the numbers are play/prices.js.
//   const shop = makeShop({ co, card, cash, head, tools, again, change })
//     card(html, more)   puts a card up, gives back its element        tools: { row(), wire(el, again) }   the hand tools' tiles (play/careerplay.js)
//     change(id, how)    'buy' | 'rent' | 'use': it is done and paid, tell the game and save        back()   where Close goes
//   shop.open(tab, note, back)      daySheet({ ... })  the html of the day sheet
import { TRUCKS, TRAILERS, RIGS, EXTRAS } from './prices.js';
import { buy, rent, useIt, inUse, owns, has, short, locked, without, goodOf, sums, canAfford, KINDS } from './spend.js';

import { starRow } from './stars.js';
import { candidates, hire, letGo, seats, words } from './hire.js';
import { RANKS } from './prices.js';

const TABS = [['trucks', 'Trucks and trailers'], ['machines', 'Machines'], ['tools', 'Hand tools'], ['extras', 'Extras'], ['crew', 'Crew']];
const LOOK = `<style>.shop{width:min(700px,92vw);box-sizing:border-box}.shop .tabs{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.shop .tabs button{flex:1 1 auto;padding:10px 12px;font-size:15px}
.goods{display:grid;grid-template-columns:repeat(auto-fit,minmax(262px,1fr));gap:8px;text-align:left}.goods h3{grid-column:1/-1;margin:6px 0 0;font-size:15px}.good{background:#efe7d3;border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:5px;font-size:14px;line-height:1.35}.good.his{background:#dfe9d8}.good.no{background:#dcdad3;color:#6b7278}.good .lock{color:#4a5158;font-weight:700}
.good .top{display:flex;justify-content:space-between;gap:10px;font-size:16px;font-weight:800}.good .top span{white-space:nowrap}.good .his{color:#3d6b2c}.good i{color:#55626c}.good .btns{display:flex;gap:6px;margin-top:auto;padding-top:3px}.sheet .good button{flex:1;padding:11px 8px;font-size:15px}.sheet .good button.buy{background:#e8641c;color:#fff}.sheet button:disabled{opacity:.72;cursor:default}
.sheet .day2{width:100%;margin:8px 0;border-spacing:0 3px;font-size:16px;text-align:left}.sheet .day2 td{padding:2px 0;font-weight:500}.sheet .day2 td:last-child{white-space:nowrap;padding-left:14px}.sheet .day2 th{padding:9px 0 1px;font-size:14px;color:#55626c;font-weight:700}.sheet .day2 .sum td{border-top:2px solid #d9ceb2;font-weight:800;padding-top:5px}.sheet .day2 .all td{font-size:19px;font-weight:800}
@media(max-width:560px){.sheet.day,.sheet.day.shop{padding:14px;width:94vw;max-width:94vw;box-sizing:border-box}.sheet.day h1{font-size:28px}.shop .tabs button{flex:1 1 44%}}</style>`;

/** The keys on Career's cards, in this one place. Q and R (or the arrows) go along the buttons, E presses the one that is lit, Enter and Space do too.
 *  Mouse and touch work as always. When the walking game gets input.choose (-1, 0, 1), this is where it goes in: choose(dir) and take(). */
export function cardKeys() {
  const up = () => { const c = document.getElementById('card'); return c && !c.classList.contains('gone') && !document.getElementById('levelup') ? c : null; }, list = (c) => [...c.querySelectorAll('button')].filter((b) => !b.disabled && b.offsetParent);
  const choose = (dir) => { const c = up(); if (!c) return; const L = list(c), i = L.indexOf(document.activeElement); const b = L[i < 0 ? 0 : (i + dir + L.length) % L.length]; b?.focus({ focusVisible: true }); b?.scrollIntoView({ block: 'nearest' }); }, take = () => { const c = up(), b = document.activeElement; if (c && b?.tagName === 'BUTTON' && c.contains(b) && !b.disabled) b.click(); };
  const DIR = { KeyQ: -1, ArrowLeft: -1, ArrowUp: -1, KeyR: 1, ArrowRight: 1, ArrowDown: 1 };
  const on = (e) => { if (!up() || e.ctrlKey || e.metaKey || e.altKey) return; const d = DIR[e.code]; if (!d && e.code !== 'KeyE') return; e.preventDefault(); e.stopImmediatePropagation(); if (d) choose(d); else if (!e.repeat) take(); };
  addEventListener('keydown', on, true); return { choose, take, off: () => removeEventListener('keydown', on, true) };
}

/** The day sheet: what came in by Project, what went out, what is left, and what that could buy tomorrow. d: what endDay gives back (play/career.js). tools: [{ name, price }], the next step of each hand tool. */
export function daySheet({ d, co, cash, tools = [] }) {
  const S = sums(d.today), A = canAfford(co, tools), tr = (t, m, c = '') => `<tr class="${c}"><td>${t}</td><td>${cash(m)}</td></tr>`, low = (s) => s[0].toLowerCase() + s.slice(1), R = (co.stars?.last || []).filter((r) => r.d === d.day), said = R.length ? `<table class="day2" id="said"><tr><th colspan="2">What the customers said</th></tr>${R.map((r) => `<tr><td>${r.t}<br><small>"${r.w}"</small></td><td>${starRow(r.s, 18)}</td></tr>`).join('')}</table>` : '', costs = Object.keys(KINDS).filter((k) => !['in', 'tip', 'buy'].includes(k)).flatMap((k) => S.by[k]);
  const esc = (s) => String(s).replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`), W = Array.isArray(d.today.did) ? d.today.did : [], row = (t, f) => `<tr><td>${t}</td>${W.map((p) => `<td style="text-align:right">${f(p)}</td>`).join('')}</tr>`, n = (v) => Math.round(v) || 0,
    who = W.length ? `<table class="day2" id="who"><tr><th>Who did what</th>${W.map((p) => `<th style="text-align:right">${esc(p.name)}</th>`).join('')}</tr>${row('Earned', (p) => cash(n(p.money)))}${W.some((p) => n(p.tip)) ? row('Of that, tips', (p) => cash(n(p.tip))) : ''}${row('Posts set', (p) => n(p.posts))}${row('Holes dug', (p) => n(p.holes))}${row('Got flattened', (p) => n(p.downs))}</table>` : '', say = A.yes.length ? `<p id="afford"><b>You could buy tomorrow:</b> ${A.yes.slice(0, 4).map((g) => `${low(g.name)} (${cash(g.price)})`).join(', ')}${A.yes.length > 4 ? ` and ${A.yes.length - 4} more` : ''}.</p>` : '<p id="afford">Nothing in the shop you can afford yet.</p>', next = A.next ? `<p id="next"><b>Next up:</b> ${low(A.next.name)}, ${cash(A.next.price - co.money)} to go.</p>` : '';
  return `${LOOK}<h2>Day ${d.day} is done</h2><table class="day2"><tr><th colspan="2">The price of each Project</th></tr>${S.by.in.map((l) => tr(l.t, l.m)).join('') || '<tr><td>No Project finished today</td><td>$0</td></tr>'}<tr><th colspan="2">What it cost</th></tr>${costs.map((l) => tr(l.k === 'rent' ? `Rent: ${low(l.t)}` : l.t, l.m)).join('')}${S.tips ? `<tr><th colspan="2">On top</th></tr>${tr('Tips', S.tips)}` : ''}${tr(S.left < 0 ? 'The day lost' : 'The day made', S.left, 'sum')}${S.by.buy.length ? `<tr><th colspan="2">Bought today</th></tr>${S.by.buy.map((l) => tr(l.t, l.m)).join('')}` : ''}${tr('In the company', d.money, 'sum all')}</table>${said}${who}${(d.open || []).map((o) => `<p class="open"><b>${esc(o.t)}</b> ${o.gone ? `stood there too long: ${esc(o.w)}.` : `stays as it is: ${esc(o.w)}. It is on tomorrow's board.`}</p>`).join('')}${d.late ? '<p>Worked late to finish the last one.</p>' : ''}${d.money < 0 ? '<p><b>The company owes money.</b> The next Project pays that back first.</p>' : ''}${say}${next}<p>The company is saved.</p><div class="row"><button class="go">Next morning</button></div>`;
}

export function makeShop({ co, card, cash, head, tools, change }) {
  let tab = 'trucks', back = null;
  const buyBtn = (g) => { const s = short(co, g.price); return s ? `<button disabled>${cash(s)} short</button>` : `<button class="buy" data-buy="${g.id}">Buy, ${cash(g.price)}</button>`; }, rentBtn = (g) => { const s = short(co, g.rent); return s ? `<button disabled>Rent: ${cash(s)} short</button>` : `<button data-rent="${g.id}">Rent today, ${cash(g.rent)}</button>`; };
  const carries = (g) => (g.both !== undefined ? `Material for ${g.load} ft of fence, or ${g.both ? `a machine and ${g.both} ft` : 'a machine and none'}. ` : g.load ? `Carries ${g.load} ft of fence a trip. ` : '');
  function good(g) {
    const no = locked(co, g.id), wants = without(co, g.id), his = owns(co, g.id), day = !his && has(co, g.id), some = his && (g.load && !inUse(co, g.id)), say = his ? (inUse(co, g.id) ? 'Yours, in use' : 'Yours') : day ? 'Rented today' : `${cash(g.price)}${g.rent ? ` or ${cash(g.rent)} a day` : ''}`;
    const btns = wants && !day ? '' : his ? (some ? `<button data-use="${g.id}">Take this one</button>` : '') : `${g.rent && !day ? rentBtn(g) : ''}${no ? '<button disabled>Locked</button>' : buyBtn(g)}`, all = along(g) + btns;
    return `<div class="good${his || day ? ' his' : ''}${no || (wants && !day) ? ' no' : ''}" data-good="${g.id}"><div class="top"><b>${g.name}</b><span class="${his || day ? 'his' : ''}">${say}</span></div><div>${carries(g)}${g.does}</div>${g.later ? `<i>Later: ${g.later}.</i>` : ''}${no ? `<div class="lock">The dealer wants to see a real fence company first: own the ${goodOf(no.own).name.toLowerCase()}, or finish ${no.built} Projects (${no.has} so far).</div>` : wants && !day ? `<div class="lock">Buy or rent the ${wants.name.toLowerCase()} first: it goes on the front of it.</div>` : ''}${all ? `<div class="btns">${all}</div>` : ''}</div>`;
  }
  /** The post pounder machine goes along, or stays home, for the day. */
  const along = (g) => (g.id === 'pounder' && has(co, g.id) ? `<button data-${co.today.driven ? 'leave' : 'along'}="${g.id}">${co.today.driven ? 'Along today. Leave it' : 'Take it along today'}</button>` : '');
  const part = (t, L) => `<h3>${t}</h3>${L.map(good).join('')}`;
  // ── the crew: his own men, and who stands at the shop looking for work (play/hire.js) ──
  const bar = (t, v) => `<span style="display:flex;align-items:center;gap:8px"><i style="width:64px">${t}</i><span style="flex:1;height:9px;border-radius:5px;overflow:hidden;background:rgba(60,60,60,.16)"><b style="display:block;height:100%;width:${Math.round(v * 100)}%;background:${v >= 0.7 ? '#4d8a35' : v >= 0.4 ? '#d28d0c' : '#b0492c'}"></b></span></span>`;
  const man = (m, btn, his) => `<div class="good${his ? ' his' : ''}" data-man="${m.id}"><div class="top"><b>${m.name}</b><span>${cash(m.wage)} a day</span></div>${bar('Speed', m.speed)}${bar('Accuracy', m.accuracy)}${bar('Care', m.care)}<div>${words(m)}</div><div class="btns">${btn}</div></div>`;
  function crewRow() {
    const n = seats(co), C = co.crew, full = C.length >= n, next = RANKS.findIndex((r) => r.crew - 1 > C.length), L = candidates(co);
    return `<p><b>Your crew: ${C.length} of ${n}.</b> ${full && next > (co.top | 0) ? `Room for one more as a ${RANKS[next].name.toLowerCase()} company. ` : ''}Their wages go out at the end of every day you begin some work.</p><div class="goods">${C.map((m) => man(m, `<button data-letgo="${m.id}">Let go</button>`, true)).join('')}${L.length ? `<h3>Looking for work</h3>${L.map((m) => man(m, full ? `<button disabled>${n ? 'Your crew is full' : 'Not yet: you work alone'}</button>` : `<button class="buy" data-hire="${m.id}">Hire, ${cash(m.wage)} a day</button>`)).join('')}` : ''}</div>`;
  }
  function draw(note = '') {
    const body = tab === 'trucks' ? `<div class="goods">${part('Trucks', TRUCKS)}${part('Trailers', TRAILERS)}</div>` : tab === 'machines' ? `<div class="goods">${RIGS.map(good).join('')}</div>` : tab === 'extras' ? `<div class="goods">${EXTRAS.map(good).join('')}</div>` : tab === 'crew' ? crewRow() : tools.row();
    const el = card(`${LOOK}<h2>Buy, rent and hire</h2>${head()}${note ? `<p id="note"><b>${note}</b></p>` : ''}<div class="tabs">${TABS.map(([k, n]) => `<button class="${k === tab ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</div>${body}<div class="row"><button class="stay">Back</button></div>`, ' day shop');
    const each = (k, fn) => { for (const b of el.querySelectorAll(`[data-${k}]`)) b.onclick = () => fn(b.dataset[k]); }, name = (id) => [...TRUCKS, ...TRAILERS, ...RIGS, ...EXTRAS].find((g) => g.id === id).name;
    each('tab', (t) => { tab = t; draw(); el.querySelector('.sheet')?.scrollTo(0, 0); $tab(); }); each('buy', (id) => { const r = buy(co, id); if (r) change(id, 'buy'); draw(r ? `${name(id)}: bought, it is yours` : 'Not enough money for that'); }); each('rent', (id) => { const r = rent(co, id); if (r) change(id, 'rent'); draw(r ? `${name(id)}: yours for today` : 'Not enough money for that'); }); each('use', (id) => { if (useIt(co, id)) change(id, 'use'); draw(`You take the ${name(id)[0].toLowerCase()}${name(id).slice(1)}`); });
    each('along', (id) => { change(id, 'along'); draw('Along today: from the next call you take, every post that can be driven is'); }); each('leave', (id) => { change(id, 'leave'); draw('It stays at the shop: posts go in holes, with concrete'); });
    each('hire', (id) => { const m = candidates(co).find((q) => q.id === id), r = m && hire(co, id); if (r) change(m.name, 'hire'); draw(r ? `${m.name} is on your crew` : 'No room for another one'); }); each('letgo', (id) => { const m = co.crew.find((q) => q.id === id), r = m && letGo(co, id); if (r) change(m.name, 'letgo'); draw(r ? `${m.name} is off your crew` : ''); });
    if (tab === 'tools') tools.wire(el, draw); el.querySelector('.stay').onclick = () => back?.(); return el;
  }
  const $tab = () => document.querySelector(`#card [data-tab="${tab}"]`)?.focus();
  return { /** which tab, what to say, where Back goes. */ open(t, note = '', b = back) { tab = TABS.some(([k]) => k === t) ? t : tab; back = b; draw(note); $tab(); }, get up() { return !!document.querySelector('#card:not(.gone) .shop'); } };
}
