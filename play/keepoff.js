// play/keepoff.js — the label on a thing never lies over the table of sides or the list of what is next, wherever on the screen those stand.
//
//   const keepOff = makeKeepOff();   const [x, y] = keepOff(x, y, w, h);      x: the middle of the label, y: its top, w and h: its size, all in px
// It goes sideways, toward the middle of the screen, as far as it takes. Where there is no room for that (a phone): under it, or over it.
// Something new on the screen that no label may cover: add it to OFF.
const OFF = ['left', 'todo'], GAP = 10, EDGE = 12;

export function makeKeepOff(ids = OFF) {
  let boxes = [], next = 0;
  /** Where they are now, four times a second: they grow, they come and go, and the window changes. */
  function look() {
    const t = performance.now(); if (t < next) return boxes; next = t + 250;
    boxes = ids.map((id) => document.getElementById(id)).filter((el) => el && !el.closest('.off')).map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0); return boxes;
  }
  return (x, y, w, h) => {
    const W = innerWidth, H = innerHeight, L = look(), at = (u, v) => L.find((r) => u + w / 2 > r.left - GAP + 1 && u - w / 2 < r.right + GAP - 1 && v + h > r.top - GAP + 1 && v < r.bottom + GAP - 1), fits = (u) => u - w / 2 >= EDGE && u + w / 2 <= W - EDGE;
    for (let i = 0; i < 4; i++) {
      const r = at(x, y); if (!r) break; const side = (r.left + r.right) / 2 < W / 2 ? r.right + GAP + w / 2 : r.left - GAP - w / 2;
      if (fits(side) && !at(side, y)) x = side; else if (r.bottom + GAP + h <= H * 0.86) y = r.bottom + GAP; else if (r.top - GAP - h >= EDGE) y = r.top - GAP - h; else break;      // beside it, unless that is on the next one
    }
    return [x, y];
  };
}
