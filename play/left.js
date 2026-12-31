// play/left.js — what is left of the fence, at a glance: a small plan of it seen from above with you on it, and under that a line for every
// side with a box for every step. It says what is done and what can be done now. It never says what to do next.
//
//   const left = makeLeft({ yard, me, duo }); parent.append(left.el); left.update(dt) every frame.   left.retarget(yard): Career, the next fence
// Reads build.bd (duo/order.js board), which the yard works out four times a second.
const CSS = `#left{margin-top:9px;padding:8px 10px 8px;border-radius:12px;background:rgba(18,22,26,.74);width:max-content;font-size:12px;font-weight:700;text-shadow:none;transition:opacity .3s}
#left canvas{display:block;margin:0 auto 5px} #left table{border-spacing:3px 3px;margin:0 -3px} #left th{font-weight:600;font-size:11px;padding:0 1px;opacity:.9;text-align:center} #left td{padding:0} #left td:first-child{padding-right:6px;white-space:nowrap}
#left tr.me td:first-child{color:#ffd23a} #left i{display:block;position:relative;width:32px;height:13px;border-radius:4px;background:rgba(255,255,255,.17);overflow:hidden;box-sizing:border-box} #left i.now{background:rgba(255,255,255,.2);box-shadow:inset 0 0 0 2px #ffd23a} #left i.at{box-shadow:inset 0 0 0 2px #fff}
#left i u{position:absolute;left:0;top:0;bottom:0;background:#e0a92e} #left i.done{background:#35a853} #left i.done:after{content:'';position:absolute;left:12px;top:1px;width:4px;height:7px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(42deg)} #left p{margin:5px 0 0;font-weight:600;font-size:11px} #left p b{color:#ffd23a} #left table.lots i{width:19px} #left table.lots i.done:after{left:6px} #left table.lots th{writing-mode:vertical-rl;transform:rotate(180deg);text-align:left;vertical-align:middle;line-height:15px;padding:2px 0;white-space:nowrap}
@media (max-width:700px),(max-height:520px){#left table,#left p{display:none}}`, W = 170, H = 104;      // lots: a yard with many steps (a slide gate has thirteen) gets thin boxes and the words on end, or the list covers half his screen. A colour for each of the others, on the plan and round the box they are at

export function makeLeft({ yard, me, duo = null }) {
  if (!document.getElementById('leftcss')) { const s = document.createElement('style'); s.id = 'leftcss'; s.textContent = CSS; document.head.append(s); }
  const el = document.createElement('div'), cv = document.createElement('canvas'), body = document.createElement('div'); el.id = 'left'; el.append(cv, body); const R = Math.min(2, window.devicePixelRatio || 1); cv.width = W * R; cv.height = H * R; cv.style.cssText = `width:${W}px;height:${H}px`; const g = cv.getContext('2d');
  let t = 0, t2 = 0, html = '', fit = null, near = -1, drawn = '';
  /** The plan fills its box, turned the way the lot lies on the map: north is up. */
  function plan() {
    const P = yard.fence.points, xs = P.map((p) => p[0]), zs = P.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), k = Math.min((W - 44) / Math.max(1, x1 - x0), (H - 40) / Math.max(1, z1 - z0)); fit = { k, x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
  }
  const at = (x, z) => [W / 2 + (x - fit.x) * fit.k, H / 2 + (z - fit.z) * fit.k];
  function map(B) {
    if (!fit) plan(); g.setTransform(R, 0, 0, R, 0, 0); g.clearRect(0, 0, W, H); g.lineCap = 'round'; const f = yard.fence;
    const tags = [], put = [];
    for (const s of f.sides) {
      const v = B.rows[s.i]?.v ?? 0, a = at(s.ax, s.az), e = at(s.ax + s.ux * s.len, s.az + s.uz * s.len), line = (k, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(...a); g.lineTo(a[0] + (e[0] - a[0]) * k, a[1] + (e[1] - a[1]) * k); g.stroke(); };
      line(1, s.i === near ? 'rgba(255,210,58,.75)' : 'rgba(255,255,255,.38)', 5); if (v > 0.01) line(v, v >= 1 ? '#35c45c' : '#e0a92e', 5);
      const o = s.len * fit.k < 26 ? 11 : 10; tags[s.i === near ? 'unshift' : 'push']([s.i, (a[0] + e[0]) / 2 - s.nx * o, (a[1] + e[1]) / 2 - s.nz * o]);
    }
    // the numbers: his own side first, and none on top of another (the little sides of a step in the line)
    g.font = '700 12px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [i, x, y] of tags) { if (put.some((q) => Math.hypot(q[0] - x, q[1] - y) < 10)) continue; put.push([x, y]); g.fillStyle = i === near ? '#ffd23a' : '#fff'; g.fillText(String(i + 1), x, y); }
    const dot = (q, c) => { let [x, y] = at(q.x, q.z); const out = x < 5 || y < 5 || x > W - 5 || y > H - 5; x = Math.max(5, Math.min(W - 5, x)); y = Math.max(5, Math.min(H - 5, y)); g.fillStyle = c; g.strokeStyle = '#14181c'; g.lineWidth = 1.5; if (out) { g.globalAlpha = 0.7; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); g.globalAlpha = 1; return; } g.save(); g.translate(x, y); g.rotate(-q.heading); g.beginPath(); g.moveTo(0, -6.5); g.lineTo(4.5, 4.5); g.lineTo(0, 2.4); g.lineTo(-4.5, 4.5); g.closePath(); g.fill(); g.stroke(); g.restore(); };
    for (const m of duo?.mates || []) dot(m.state, duo.colour(m.n)); dot(me.state, '#fff');
  }
  /** The side you are at, or -1. */
  function mine() { const q = me.state, P = yard.build.pass; if (P?.side && P.kind !== 'scrap') return P.side.i; let b = -1, bd = 14; for (const s of yard.fence.sides) { const k = Math.max(0, Math.min(s.len, (q.x - s.ax) * s.ux + (q.z - s.az) * s.uz)), d = Math.hypot(s.ax + s.ux * k - q.x, s.az + s.uz * k - q.z) + (s.i === near ? -1 : 0); if (d < bd) { bd = d; b = s.i; } } return b; }
  return {
    el, retarget(Y) { yard = Y; fit = null; html = ''; near = -1; },
    update(dt, COL) {
      if ((t -= dt) <= 0) { t = 0.1; const B = yard.build.bd; if (B) { near = mine(); const spot = (q) => `${(q.x * 2) | 0},${(q.z * 2) | 0},${(q.heading * 8) | 0}`, k = `${near} ${spot(me.state)} ${(duo?.mates || []).map((m) => spot(m.state))} ${B.rows.map((r) => (r.v * 100) | 0)}`; if (k !== drawn || !fit) { drawn = k; map(B); } } }      // only when something on it moved
      if ((t2 -= dt) > 0) return; t2 = 0.25; const B = yard.build.bd; if (!B) return; const P = yard.build.pass, at = P && P.kind !== 'scrap' ? COL[P.kind === 'handdig' ? 'dig' : P.kind] : '';
      const h = `<table${B.cols.length > 9 ? ' class="lots"' : ''}><tr><th></th>${B.cols.map((c) => `<th>${c}</th>`).join('')}</tr>${B.rows.map((r) => `<tr${r.i === near ? ' class="me"' : ''}><td>Side ${r.i + 1}</td>${B.cols.map((c) => { const q = r.cells[c]; const own = at === c && P.side.i === r.i, who = q?.who && !own ? ` style="box-shadow:${q.who.map((n, k) => `inset 0 0 0 ${2 * (k + 1)}px ${duo?.colour(n) || '#6fb7ff'}`).join(',')}"` : ''; return `<td>${q ? `<i class="${q.s}${own ? ' at' : ''}"${who}>${q.s !== 'done' && q.v > 0.01 ? `<u style="width:${Math.round(q.v * 100)}%"></u>` : ''}</i>` : ''}</td>`; }).join('')}</tr>`).join('')}</table>${B.scrap ? `<p>Scrap on the grass: ${B.scrap} to load</p>` : ''}${yard.build.done || (yard.up && !B.rows.some((r) => Object.values(r.cells).some((q) => q?.s === 'now'))) ? '<p>All of it is up</p>' : '<p><b>Yellow</b> can be done now. Any side, any order</p>'}`;
      if (h !== html) body.innerHTML = html = h;
    },
  };
}
