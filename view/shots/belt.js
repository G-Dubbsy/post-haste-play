// view/shots/belt.js: the work going by while he walks, for the close-ups of the walking jobs (ties.js, rings.js). No three.js in it.
//
//   const belt = makeBelt({ gap, rate })     gap: feet from one piece to the next in the picture (much closer than on the fence, so he sees the next one coming). rate: feet a second when nothing says otherwise
//   belt.open(a)                             the window opens; a: seconds until the first piece
//   belt.step(dt, a, b, run, now)            every picture. a, b: seconds to the next piece and the one after (b left out or not a number: there is none).
//                                            run: 0..1, how far the work on the piece he pressed has come (spin, shut). It says which piece that is
//   belt.slots                               the pieces, up to 5: { k, x, on, post, live, done, off, tail, w, age, since } in feet from the tool's place, x > 0 still to come
//   belt.aim  belt.hot                       the piece that comes next; the piece he is working on, or null
//   belt.gone                                feet the fence has gone by, 0 when the first piece stands at the tool: for the mesh
//
// Where a piece is follows from its seconds, so the picture is the timing: a piece stands at the tool exactly when its time is 0. When the pass goes on to the next piece the fence does not jump: the speed is chosen anew.
const { abs, max, min, exp } = Math, N = 5, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), num = (v) => typeof v === 'number' && v > -9 && v < 60;

export function makeBelt({ gap, rate, from = 0.16 }) {
  const slots = Array.from({ length: N }, () => ({ k: -99, x: 0, on: false, post: false, live: false, done: false, off: false, tail: 0, w: 0, age: 9, since: 9 }));
  let aim = 0, v = rate, fix = 0, was = NaN, wasRun = 0, wasI = null, ended = false, X = 0, hot = null;
  const at = (k) => slots[((k % N) + N) % N], fresh = (k, on, age = 9) => { const s = at(k); s.k = k; s.on = on; s.post = s.live = s.done = s.off = false; s.tail = s.w = 0; s.age = age; s.since = 9; return s; };
  const B = {
    slots, get aim() { return at(aim); }, get hot() { return hot; }, get gone() { return aim * gap - X; }, get speed() { return v; }, get X() { return X; },
    open(a, b) { aim = 0; v = rate; fix = 0; was = NaN; wasRun = 0; wasI = null; ended = false; hot = null; X = num(a) ? a * v : gap; for (let k = -3; k <= 1; k++) fresh(k, k === 0 || (k === 1 && num(b))); place(); },
    step(dt, a, b, run = 0, now = null) {
      const i = Number.isInteger(now?.i) ? now.i : null, more = num(b); let on = 0; if (num(a)) {
        if (was === was) { on = i !== null && wasI !== null ? clamp(i - wasI, 0, 3) : now?.state !== 'start' && a > was + 0.12 ? 1 : 0; }
        for (let n = 0; n < on; n++) { const s = at(aim); if (!s.live && !s.done) s.off = true; aim++; X += gap; at(aim).on = true; fresh(aim + 1, false, 0); }
        if (on) { v = a > 0.05 ? clamp(X / a, rate * 0.55, rate * 1.8) : rate; fix = X - a * v; } else if (was === was && a > was + 0.12) fix = X - a * v;      // the count-in goes round again: back to where it was, quickly, not in one picture
        const n = at(aim + 1); if (more && !n.on) { n.on = true; n.age = min(n.age, was === was ? 0 : 9); } else if (!more) n.on = false;
        was = a; ended = false; fix *= exp(-dt * 14); X = a * v + fix;
      } else { if (!ended) { ended = true; const s = at(aim); if (!s.live && !s.done && !(run > 0 && run < 1)) s.off = true; } X -= v * dt; }      // nothing more comes: it runs out
      if (i !== null) wasI = i; for (const s of slots) { s.age += dt; s.since += dt; } place();
      if (run > 0 && (wasRun === 0 || run < wasRun - 0.05)) {      // a press: the piece nearest the tool that is still open
        let best = null; for (const s of slots) if (s.k <= aim && !s.done && !s.live && (s.on || s.k === aim - 1) && (!best || abs(s.x) < abs(best.x))) best = s;
        if (hot) { hot.live = false; hot.done = true; hot.w = 1; } hot = best; if (hot) { hot.on = hot.live = true; hot.off = false; hot.since = 0; }
      }
      wasRun = run; if (hot) { hot.w = run > 0 ? run : 1; if (run >= 1 || run <= 0) { if (hot.live) hot.since = 0; hot.live = false; hot.done = true; hot = null; } } return on;
    },
  };
  /** A piece that has only just come into the row comes in from outside the picture. */
  function place() { for (const s of slots) { const e = max(0, 1 - s.age / 0.16); s.x = X + (s.k - aim) * gap + from * e * e; } }
  return B;
}
