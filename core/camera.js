// core/camera.js — walk about at eye height, or look from above. Keys, mouse and touch.
import * as THREE from 'three';
import { solidsAt } from '../gen/solids.js';

const EYE = 5.6, RADIUS = 1.3;

const onAnyRoad = (S, x, z) => { const I = S.inner; return (x > I.u0 - 15 && x < I.u1 + 15 && I.zs.some((v) => Math.abs(z - v) < 15)) || (z > I.v0 - 15 && z < I.v1 + 15 && I.xs.some((u) => Math.abs(x - u) < 15)) || Math.abs(z) < 15 || Math.abs(x - 216) < 15; };

export class Camera {
  constructor(el) {
    this.cam = new THREE.PerspectiveCamera(62, 1, 0.5, 16000);
    this.pos = new THREE.Vector3(0, EYE, 0); this.vel = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.high = false; this.height = 70; this.lift = 0; this.keys = new Set(); this.stick = null; this.look = null; this.S = null; this.bob = 0; this.fixed = false;
    addEventListener('keydown', (e) => { if (e.target.matches?.('input')) return; this.keys.add(e.code); if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
    el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.42 && !this.stick) this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; else this.look = { id: e.pointerId, x: e.clientX, y: e.clientY }; this.onStick?.(this.stick); });
    el.addEventListener('pointermove', (e) => {
      if (this.stick?.id === e.pointerId) { const m = 56, dx = e.clientX - this.stick.x, dy = e.clientY - this.stick.y, l = Math.hypot(dx, dy) || 1, k = Math.min(1, l / m); this.stick.dx = dx / l * k; this.stick.dy = dy / l * k; this.onStick?.(this.stick); } else if (this.look?.id === e.pointerId) { const k = e.pointerType === 'touch' ? 0.0052 : 0.0036; this.yaw += (e.clientX - this.look.x) * k; this.pitch = Math.max(-1.35, Math.min(1.2, this.pitch + (e.clientY - this.look.y) * k)); this.look.x = e.clientX; this.look.y = e.clientY; }
    });
    const up = (e) => { if (this.stick?.id === e.pointerId) { this.stick = null; this.onStick?.(null); } if (this.look?.id === e.pointerId) this.look = null; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => { if (this.high) this.height = Math.max(22, Math.min(190, this.height * Math.exp(e.deltaY * 0.0011))); e.preventDefault(); }, { passive: false });
  }
  enter(S) { this.S = S; const p = S.spawn; this.pos.set(p.x, EYE, p.z); this.yaw = p.yaw; this.pitch = p.pitch; this.vel.set(0, 0, 0); this.lift = this.high ? 1 : 0; }
  setHigh(on) { if (on === this.high) return; this.high = on; if (on) this.pitch = Math.min(this.pitch, -0.42); else this.pitch = -0.02; }
  /** Slide along anything solid. */
  push(p) {
    const S = this.S, b = S.bounds;
    for (let pass = 0; pass < 3; pass++) for (const n of solidsAt(S, p.x, p.z)) { const o = S.solids[n];
      if (o.r !== undefined && o.hx === undefined) { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = o.r + RADIUS; if (d < m && d > 1e-4) { p.x = o.x + dx / d * m; p.z = o.z + dz / d * m; } continue; }
      const dx = p.x - o.x, dz = p.z - o.z; 
      const c = Math.cos(o.rot), s = Math.sin(o.rot), lx = dx * c - dz * s, lz = dx * s + dz * c, nx = Math.max(-o.hx, Math.min(o.hx, lx)), nz = Math.max(-o.hz, Math.min(o.hz, lz)); let ex = lx - nx, ez = lz - nz; const d = Math.hypot(ex, ez);
      if (d >= RADIUS) continue; let qx, qz;
      if (d > 1e-5) { qx = nx + ex / d * RADIUS; qz = nz + ez / d * RADIUS; } else if (o.hx - Math.abs(lx) < o.hz - Math.abs(lz)) { qx = Math.sign(lx || 1) * (o.hx + RADIUS); qz = lz; } else { qx = lx; qz = Math.sign(lz || 1) * (o.hz + RADIUS); }
      p.x = o.x + qx * c + qz * s; p.z = o.z - qx * s + qz * c;
    }
    p.x = Math.max(b.x0 + 1, Math.min(b.x1 - 1, p.x)); p.z = Math.max(b.z0 + 1, Math.min(b.z1 - 1, p.z));
  }
  update(dt) {
    const K = this.keys, f = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0) - (this.stick?.dy || 0), r = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0) + (this.stick?.dx || 0);
    if (K.has('KeyQ')) this.yaw += dt * 1.6; if (K.has('KeyE')) this.yaw -= dt * 1.6;
    const len = Math.hypot(f, r), run = K.has('ShiftLeft') || K.has('ShiftRight'), sp = this.high ? 26 + this.height * 0.65 : run ? 19 : 9.5, k = len > 1 ? 1 / len : 1;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), tx = (-sy * f + cy * r) * k * sp, tz = (-cy * f - sy * r) * k * sp, e = 1 - Math.exp(-dt * 9);
    this.vel.x += (tx - this.vel.x) * e; this.vel.z += (tz - this.vel.z) * e;
    if (!this.fixed) {
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
      this.lift += ((this.high ? 1 : 0) - this.lift) * (1 - Math.exp(-dt * 4.5)); if (Math.abs(this.lift - (this.high ? 1 : 0)) < 0.002) this.lift = this.high ? 1 : 0;
      if (this.lift < 0.25) this.push(this.pos); else { const b = this.S.bounds; this.pos.x = Math.max(b.x0, Math.min(b.x1, this.pos.x)); this.pos.z = Math.max(b.z0, Math.min(b.z1, this.pos.z)); }
      const onRoad = this.lift < 0.25 && onAnyRoad(this.S, this.pos.x, this.pos.z), v = Math.hypot(this.vel.x, this.vel.z); this.bob += v * dt * 0.62;
      const y = EYE + (onRoad ? -0.45 : 0) + Math.sin(this.bob * 2) * 0.07 * Math.min(1, v / 9); this.ground = this.ground === undefined ? y : this.ground + (y - this.ground) * (1 - Math.exp(-dt * 12)); this.pos.y = this.ground + this.lift * (this.height - EYE);
    }
    this.cam.position.copy(this.pos); this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ'); this.cam.updateMatrixWorld();
  }
  size(w, h) { this.cam.aspect = w / h; this.cam.fov = w < h ? 74 : 62; this.cam.updateProjectionMatrix(); }
}
