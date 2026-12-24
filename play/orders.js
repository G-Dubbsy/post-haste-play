// play/orders.js: the list of what you can ask a hired man to do (play/gang.js), on the screen while you point at him. First the step, then the side.
//
//   const O = makeOrders(tap);      tap(n): a finger on row n
//   O.show(menu, touch)             once a frame. menu: { name, i, rows: [{ say, more }] }, or null
// Keys: Q and R go through it, Space takes it. A controller: L1 and R1 or the d-pad, and Cross. A phone: touch the row.
import { dress } from './keys.js';

const CSS = `.orders{position:fixed;left:50%;top:50%;transform:translate(clamp(70px,14vw,230px),-50%);z-index:21;display:grid;gap:4px;padding:8px;border-radius:12px;background:rgba(16,20,24,.8);color:#fff;font:700 16px "Segoe UI",system-ui,sans-serif;box-shadow:0 3px 14px rgba(0,0,0,.35);pointer-events:none;user-select:none;-webkit-user-select:none}
.orders[hidden]{display:none} .orders p{margin:0 4px 2px;font-size:13px;font-weight:600;opacity:.8;grid-column:1/-1} .orders div{padding:4px 12px;border-radius:7px;border:2px solid transparent;white-space:nowrap} .orders div.on{background:rgba(255,160,40,.9);color:#1a2024}
.orders.touch{pointer-events:auto;touch-action:none;left:47%;transform:translate(-50%,-50%);grid-template-columns:repeat(2,auto)} .orders.touch div{padding:9px 14px;border-color:rgba(255,255,255,.35);background:rgba(255,255,255,.08)} .orders.touch div.on{color:#fff;border-color:#ffa028}
@media (max-height:480px){.orders{font-size:14px;gap:3px} .orders.touch{grid-template-columns:repeat(3,auto)} .orders.touch div{padding:7px 11px}} @media (max-width:480px){.orders.touch{left:50%;font-size:14px}}`;

export function makeOrders(tap) {
  const css = document.createElement('style'), box = document.createElement('div'); css.textContent = CSS; document.head.append(css); box.className = 'orders'; box.hidden = true; document.body.append(box); let was = '';
  box.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); const d = e.target.closest?.('div[data-n]'); if (d) tap(+d.dataset.n); });
  return {
    show(m, touch) {
      const key = m ? `${touch}|${m.name}|${m.i}|${m.rows.map((r) => r.say).join('|')}` : ''; if (key === was) return; was = key; box.hidden = !m; if (!m) return; box.className = touch ? 'orders touch' : 'orders'; box.textContent = '';
      const head = document.createElement('p'); head.textContent = `${m.name}${m.title ? `: ${m.title}` : ''}${touch ? '' : '. Q and R choose'}`; box.append(head);
      m.rows.forEach((r, n) => { const d = document.createElement('div'); d.dataset.n = n; if (n === m.i && !touch) d.className = 'on'; d.textContent = r.say + (r.more ? ' \u203a' : ''); box.append(d); }); dress(box);
    },
  };
}
