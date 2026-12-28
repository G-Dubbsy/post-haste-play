// fence/now/hands/mesh.js: hands for the mesh and the farm wire (fence/passes/mesh.js, farm.js). They walk the roll out and steer it, tap the come-along up while they look at the bar, and stop. The arc does the rest.
// What they see is `eye` seconds old, and a tap takes a moment to pull all it pulls, so they wait for it near the top, as a person does. K: fence/now/hands.js.
export function meshHands(K) {
  const eye = 0.12, seen = []; let t = 0, aim = null, down = 0, next = 0.3, was = '';
  return (dt, now, out, P, player) => {
    t += dt; out.act = false; const ph = P?.phase || 'pull'; if (ph !== was) { was = ph; seen.length = 0; next = t + 0.3; down = 0; aim = null; }
    if (ph === 'roll') { const o = P.d || 0; out.mx = Math.abs(o) > 0.25 ? -Math.sign(o) * Math.min(1, Math.abs(o)) : 0; if (now.hold === null && P.kind === 'fwire' && P.v > 6.2) out.my = 0; return; }
    if (ph !== 'pull') return; out.my = 0; aim ??= 1 + Math.max(-0.5, Math.min(0.5, K.off() / 1500 + K.bias / 1500));
    seen.push([t, now.shot?.T ?? P?.T ?? 0]); while (seen.length > 1 && seen[1][0] <= t - eye) seen.shift(); const T = seen[0][1];
    if (down > 0) { down -= dt; out.act = down > 0; return; }
    if (t < next) return; const left = aim - T; if (left <= 0.035) return;      // there: hands off
    down = 0.06; out.act = true; next = t + (left < 0.16 ? 0.34 : 0.21) + 0.02 * K.R.next(); void player;
  };
}
