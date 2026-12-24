// play/outplay.js: the crew on its own, on the page (Career): the card that sends them, their fence going up where it stands, and what whoever draws the men needs. Rules: play/out.js, the work: play/outsim.js.
//
//   const O = makeOuts({ X, co, calls, S, his, guest, calm, sundown, card, cash, head, askRow, deal, board, tell, save, say })
//     O.step(dt)       every frame. The host books what is done; the friends' pages work out the same fence from the same numbers
//     O.lots           [{ at, lot, k, there, done, fix, truck, men }]      for whoever draws them: k 0 to 1 how far, there: they have arrived, truck: which one (TRUCKS id),
//                      men: [{ id, name, x, z, heading, speed, pose, carry, st, work }] in the street's own feet, st: a state like a player's (play/person). On the way there and back: there is false
//     O.button()       for the board: '' or the button        O.wire(el)       O.lines()    how they stand, for the board and the shop
//     O.close()        the end of the day
import { OUT, ASK } from './prices.js';
import { backs, cantSend, menFree, menOf, namesOf, outAt, sendOut, trucksFree, tripsFor, guess } from './out.js';
import { cantBuild, closeOut, closeOuts, outingFor } from './outsim.js';
import { leftToday, clockWords, DAY } from './career.js';
import { words } from './hire.js';

const { min, max, round } = Math, KEEP = 45;
export function makeOuts({ X, co, calls, S, his, guest, calm, sundown, card, cash, head, askRow, deal, board, tell, save, say }) {
  const sims = new Map(), told = new Set(); let picked = null;
  const callAt = (at) => calls.find((c) => c.at === at), secsLeft = () => (calm() ? Infinity : max(0, DAY.end - co.today.hour) / (DAY.end - DAY.start) * DAY.mins * 60);
  const show = (at, W, live) => { try { X.standing?.drop(at); X.standing?.half(W.fence, at, live); } catch (e) { console.warn('The crew\'s fence could not be shown:', e); } };
  function open(o) { const c = callAt(o.at); if (!c || !menOf(co, o).length) return null; const W = outingFor(co, o, S, c); sims.set(o.at, W); show(o.at, W, true); return W; }
  const done1 = (o, r) => {
    const w = o.fix ? `${r.names} put it right at ${r.t}` : `${r.names} finished ${r.t}: ${'★'.repeat(r.s)}`; tell(w); say(`${w}${r.broke ? `. ${r.broke}` : ''}${r.back ? `. ${r.back}: they have to go back tomorrow` : ''}`, 7); save();
  };
  function step(dt) {
    for (const o of [...(co.out || [])]) {
      o.s += dt; if (o.fix) { if (!guest && o.s >= OUT.start + OUT.fix) done1(o, closeOut(co, o, null, null, { late: sundown(), calm: calm() })); continue; }
      const W = sims.get(o.at) || open(o); if (!W) continue; W.to(o.s, 5); if (W.there && !told.has(o.at)) { told.add(o.at); }
      if (W.done && !guest) { show(o.at, W, false); done1(o, closeOut(co, o, callAt(o.at), W, { late: sundown(), calm: calm() })); }
    }
    for (const [at, W] of sims) if (!W.shut && !outAt(co, at)) { if (!W.done) W.to(OUT.most, 6); if (W.done) { W.shut = true; if (guest) show(at, W, false); } }      // the host says they are done: this page catches up
  }
  const how = (o) => { const W = sims.get(o.at); return o.fix ? 'putting it right' : !W || !W.there ? 'on the way' : `${round(W.k * 100)}% done`; };
  const lines = () => (co.out || []).map((o) => { const c = callAt(o.at), b = co.back?.find((q) => q.at === o.at); return `<p class="out1"><b>${namesOf(menOf(co, o))}</b> at ${c ? `${c.num} ${c.street}` : b?.t || o.at}: ${how(o)}.</p>`; }).join('');
  const backLines = () => backs(co).map((b) => `<p class="gone1"><b>${b.t} called.</b> ${b.say}. Your crew built that yesterday. Send somebody back today and the star comes back too.</p>`).join('');
  const button = () => { if (guest || !co.crew.length) return ''; const fix = backs(co).length > 0, w = sundown() ? 'The sun is down' : fix ? cantSend(co, his, true) : cantSend(co, his); return `<button class="pick" ${w ? 'disabled style="opacity:.5"' : 'id="send"'}>Send the crew out<small>${w || (fix ? 'On a call without you, or back to put something right' : 'On a call without you, with your other truck')}</small></button>`; };
  const until = (s) => (calm() ? `about ${round(s / 60)} minutes` : s > secsLeft() ? `about ${round(s / 60)} minutes: <b style="color:#b0492c">not before dark</b>, that is half a day's wages more` : `done about ${clockWords(co.today.hour + s / 60 / DAY.mins * (DAY.end - DAY.start))}`);
  /** Which call. */
  function sendCard(note = '') {
    const free = !cantSend(co, his), at = X.build && !X.build.done ? S.at : '', L = leftToday(co, calls).filter((c) => c.at !== at), why = (c) => (co.sites[c.at] ? 'You began that one' : cantBuild(c.J0 || c.J) || (free ? '' : cantSend(co, his)));
    const el = card(`<h2>Send the crew out</h2>${head()}${note ? `<p><b>${note}</b></p>` : ''}<p>They take your other truck and build it without you. They are as quick and as good as they are, and what goes wrong is yours to pay for.</p>${lines()}<div class="row">${backs(co).map((b) => `<button class="pick" data-fix="${b.at}">Back to ${b.t}<small>${b.say}. One man will do. ${cash(OUT.gas)} gas, no pay, and the star comes back</small></button>`).join('')}${L.map((c) => { const w = why(c); return `<button class="pick" ${w ? 'disabled style="opacity:.5"' : `data-out="${c.at}"`}>${c.num} ${c.street}<small>${c.kind}, ${c.feet} ft, ${cash(c.pays)}, material ${cash(c.mat)}${w ? `<br>${w}` : ''}</small></button>`; }).join('')}</div><div class="row"><button class="stay">Back to the board</button></div>`, ' day');
    for (const b of el.querySelectorAll('[data-out]')) b.onclick = () => { picked = null; whoCard(b.dataset.out); }; for (const b of el.querySelectorAll('[data-fix]')) b.onclick = () => { const o = sendOut(co, b.dataset.fix, [slowest().id], his, true); if (o) gone(o); else board(); }; el.querySelector('.stay').onclick = () => board();
  }
  const slowest = () => [...menFree(co)].sort((a, b) => a.wage - b.wage)[0];
  /** Who goes, and at what price. */
  function whoCard(at) {
    const c = callAt(at), M = menFree(co), T = trucksFree(co, his)[0]; if (!c || !T || M.length < OUT.men) { board(); return; } picked ||= new Set(M.slice(0, OUT.men).map((m) => m.id)); const men = M.filter((m) => picked.has(m.id)), few = men.length < OUT.men, trips = tripsFor({ truck: T.id }, c.J), s = guess(c.J, men, trips), bid = co.bids[at];
    const el = card(`<h2>${c.num} ${c.street}</h2><p>${c.kind}, ${c.feet} ft, material ${cash(c.mat)}. The ${T.name.toLowerCase()} takes it in ${trips} ${trips === 1 ? 'load' : 'loads'}.</p><p><b>Who goes?</b> ${few ? `At least ${OUT.men}.` : 'Whoever goes is not in your yard.'}</p><div class="row">${M.map((m) => `<button class="pick${picked.has(m.id) ? ' on' : ''}" data-man="${m.id}">${m.name}<small>${words(m)}<br>${picked.has(m.id) ? 'Goes along' : 'Stays with you'}</small></button>`).join('')}</div><p>${few ? '&nbsp;' : `Gas ${cash(OUT.gas)}, and ${cash(men.reduce((a, m) => a + m.wage, 0))} in wages at the end of the day, like every day. ${until(s)[0].toUpperCase()}${until(s).slice(1)}.`}</p>${few ? '' : bid && ASK[bid] ? `<div class="row"><button class="go" id="goes">Send them, ${cash(c.pays)}</button></div>` : `<p><b>Your price:</b></p>${askRow(c, 'fair')}`}<div class="row"><button class="stay">Back</button></div>`, ' day');
    for (const b of el.querySelectorAll('[data-man]')) b.onclick = () => { const id = b.dataset.man; if (picked.has(id)) picked.delete(id); else picked.add(id); whoCard(at); }; const go = () => { const o = sendOut(co, at, [...picked], his); if (o) gone(o); else board(); };
    for (const b of el.querySelectorAll('[data-ask]')) b.onclick = () => { const no = deal(c, b.dataset.ask); if (no) board(no); else go(); }; const g = el.querySelector('#goes'); if (g) g.onclick = go; el.querySelector('.stay').onclick = () => sendCard();
  }
  function gone(o) { const c = callAt(o.at), b = co.back?.find((q) => q.at === o.at), w = `${namesOf(menOf(co, o))} ${o.men.length === 1 ? 'goes' : 'go'} ${o.fix ? 'back ' : ''}to ${c ? `${c.num} ${c.street}` : b?.t || o.at}`; tell(`sent the crew out: ${w}`); save(); board(w); }
  return {
    step, button, lines, backLines, sendCard, wire(el) { const b = el.querySelector('#send'); if (b) b.onclick = () => sendCard(); }, sims,
    get lots() { return (co.out || []).map((o) => { const W = sims.get(o.at); return { at: o.at, lot: S.sites.find((l) => l.key === o.at) || null, k: o.fix ? min(1, max(0, (o.s - OUT.start) / OUT.fix)) : W?.k || 0, there: o.fix ? o.s >= OUT.start : !!W?.there, done: !!W?.done, fix: !!o.fix, truck: o.truck, men: W ? W.men : menOf(co, o).map((m) => ({ id: m.id, name: m.name })) }; }); },
    how: (at) => { const o = outAt(co, at); return o ? how(o) : ''; },
    /** Over the link: the seconds only now and then, so the books are not sent again for them. */ pack: () => (co.out || []).map((o) => ({ ...o, s: round(o.s / 30) * 30 })),
    /** The friend's page: what the host says, and its own seconds when they are near enough. */ hear(was) { for (const o of co.out || []) { const w = was?.find((q) => q.at === o.at); if (w && Math.abs(w.s - o.s) < KEEP) o.s = w.s; } },
    close() { const L = closeOuts(co, calls, S, { hour: co.today.hour, calm: calm(), sims }); for (const r of L) { const W = sims.get(r.at); if (W) { W.shut = true; show(r.at, W, false); } } return L; },
  };
}
