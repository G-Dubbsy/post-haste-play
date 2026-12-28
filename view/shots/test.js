// view/shots/test.js: the bench the round close-up was built on. A length of galvanised pipe, chain link under it, a gloved hand on it. Only the viewer shows it (dev/closeup.html).
// It is also the smallest whole stage there is: copy it to start a new one.
//   shot: { grip: 0..1, pull: 0..1, droop: feet, sparks: how many a second, turn: degrees the camera stands round, black, kit: a kit model held under the pipe in a second hand, lv: its finish, hold: how thick its grip is }
import * as THREE from 'three';

export function make({ parts, mats }) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20), od = 0.1383, R = od / 2;
  const rail = parts.pipe({ od, len: 2.6 }), mesh = parts.meshPatch({ cols: 6 }), dark = parts.spot(0.46, 0.30, 0.75, { round: R + 0.0008 }), hand = parts.glove({ hold: R, wrist: [-0.2, 0.25] }), hot = parts.sparks(60, { size: 2 });
  mesh.obj.position.set(0, 0.03, -R - 0.012); hand.obj.position.set(0.1, 0, 0); dark.position.x = 0.1; dark.rotation.x = 0.35;
  // the bar in the fist runs along the pipe, the forearm goes up and away: he stands behind the fence
  const z = new THREE.Vector3(0, 0.62, -0.78).normalize(), y = new THREE.Vector3(1, 0, 0), x = new THREE.Vector3().crossVectors(y, z); hand.obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  scene.add(parts.light(), rail, mesh.obj, dark, hand.obj, hot.obj); let s = {}, held = null;
  return {
    scene, cam, fov: 30, w: 1, h: 1,
    set(shot) { s = shot; const m = shot.black ? mats.black : mats.steel; rail.getObjectByName('outer').material = m; const a = (shot.turn ?? -14) * Math.PI / 180, d = 1.87; cam.position.set(Math.sin(a) * d, 0.62, Math.cos(a) * d); cam.lookAt(0, -0.09, 0);
      if (held) { parts.drop(held); held = null; } const tool = s.kit && parts.kit(s.kit, { lv: s.lv || 0 }); if (tool) { held = new THREE.Group(); held.add(tool, parts.glove({ hold: s.hold ?? 0.045, wrist: [0.1, -0.3] }).obj); held.position.set(-0.24, -0.36, 0.12); held.rotation.set(0.25, 0.5, -0.25); scene.add(held); } },
    step(dt, now) { s = now.shot || s; hand.grip(s.grip ?? 1); dark.visible = (s.grip ?? 1) > 0.6; mesh.set(s.pull || 0, s.droop || 0); if (s.sparks) hot.emit(-0.22, 0, R, s.sparks * dt, [-0.7, 0.5, 0.2]); hot.step(dt); },
    rim: (now) => now.shot?.rim || null,
    dispose() { parts.drop(scene); },
  };
}
