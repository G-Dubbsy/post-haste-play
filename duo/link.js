// duo/link.js — the link as the two-player page uses it: shared/net.js plus a count of what goes over it, a place to wait
// while the game is still loading, and a pretend slow line for checking (?lag=120&late=8: 120 ms each way, 8 in 100 later still).
import { first } from '../shared/net.js';

/** net: one of shared/net.js makePeer(). Without it the page's first one, the only one there is in a game of two. */
export function makeLink({ lag = 0, late = 0, net = first } = {}) {
  const queue = [], waiting = []; let game = null, shell = null, due = 0, timer = 0;
  const L = {
    sent: 0, got: 0, sends: 0, gets: 0, since: performance.now(), heard: performance.now(),
    get role() { return net.netRole(); }, get open() { return net.isOpen(); }, get state() { return net.netState(); }, get slow() { return net.backlog() > 60000 || queue.length > 60; },
    invite: net.hostInvite, accept: net.hostAccept, join: net.guestJoin, close: net.close, found: net.netFound, onState: net.onStateChange,
    /** Anything plain. m.t says what it is; anything that starts with a capital letter is for the page round the game. */
    send(m) { if (!net.isOpen()) return false; L.sends++; L.sent += JSON.stringify(m).length; if (!lag) return net.send(m); const now = performance.now(); due = Math.max(due, now + lag + Math.random() * 12 + (Math.random() * 100 < late ? 80 + Math.random() * 170 : 0)); queue.push([due, m]); pump(); return true; },
    /** The game takes its messages from here. What came before it was ready comes first. */
    attach(fn) { game = fn; for (const m of waiting.splice(0)) fn(m); }, detach() { game = null; waiting.length = 0; }, onShell(fn) { shell = fn; },
    /** Bytes a second each way since the last time this was asked. */
    rate() { const s = (performance.now() - L.since) / 1000, r = { out: Math.round(L.sent / s), in: Math.round(L.got / s), packets: +(L.sends / s).toFixed(1) }; L.since = performance.now(); L.sent = L.got = L.sends = L.gets = 0; return r; },
  };
  function pump() { clearTimeout(timer); const now = performance.now(); while (queue.length && queue[0][0] <= now) net.send(queue.shift()[1]); if (queue.length) timer = setTimeout(pump, Math.max(1, queue[0][0] - now)); }
  net.onMessage((m) => { L.heard = performance.now(); L.gets++; L.got += JSON.stringify(m).length; if (/^[A-Z]/.test(m.t)) shell?.(m); else if (game) game(m); else if (waiting.length < 4000) waiting.push(m); });
  return L;
}
