// play/tempload.js — temp fence panels in round H (play/load.js): the same six kinds go down the link, they just mean other things.
//   posts -> bases (the galvanized feet)    concrete -> sandbags    pipe -> braces (one at each corner)
//   mesh  -> a bucket of clamps (one a side) gate -> the gate panel   panel -> the rented panels
// dressLoad(tables, on) puts the words, armfuls and bundles for temp fence into play/load.js's tables (and back again).
import * as THREE from 'three';
import { glue } from '../fence/steel.js';
import { sandbagGeo } from '../actors/props.js';

const { PI, min } = Math;
const SAVED = new WeakMap();
const ARM = { posts: [4, 8], concrete: [2, 4], pipe: [1, 2], mesh: [1, 1], gate: [1, 1], panel: [1, 2] };
const STEP = { posts: 2, concrete: 1, pipe: 1, mesh: 1, gate: 1, panel: 1 };
const CARRY = { posts: 'tfeet', concrete: 'tbag', pipe: 'tbrace', mesh: 'tbucket', gate: 'gate', panel: 'gate' };      // drawn in actors/props.js, the gate and the panels in fence/tempview.js
const WORD = { posts: 'bases', concrete: 'sandbags', pipe: 'braces', mesh: 'clamps', gate: 'the gate', panel: 'panels' };
const FORKN = { posts: 24, concrete: 16, pipe: 4, mesh: 2, gate: 1, panel: 10 };
const BACK = { tfeet: 'posts', tbag: 'concrete', tbrace: 'pipe', tbucket: 'mesh', gate: 'panel' };
const FLUNG = { posts: 0, pipe: 0, mesh: 0, concrete: 0 };
/** Trailer counts for play/temp.js: what is still on the truck. */
export const TRUCK = { panel: 0, posts: 0, concrete: 0, pipe: 0, mesh: 0, gate: 0 };

export function count(k, n) { return k === 'gate' ? 'The gate' : k === 'panel' ? `${n} ${n === 1 ? 'panel' : 'panels'}` : k === 'mesh' ? `${n} ${n === 1 ? 'bucket' : 'buckets'} of clamps` : k === 'concrete' ? `${n} ${n === 1 ? 'sandbag' : 'sandbags'}` : k === 'pipe' ? `${n} ${n === 1 ? 'brace' : 'braces'}` : `${n} ${n === 1 ? 'base' : 'bases'}`; }
/** The armful he carries from the truck, for play/armful.js. */
export const arm = (k) => (k === 'panel' ? 'gate' : k);

/** A brace, 7 ft, along x, its middle at zero: a pipe with a flat foot at one end and the clamp for the corner at the other. */
export const braceGeo = () => glue([new THREE.CylinderGeometry(0.06, 0.06, 6.7, 8).rotateZ(PI / 2), new THREE.BoxGeometry(0.62, 0.05, 0.3).translate(-3.19, -0.03, 0), new THREE.CylinderGeometry(0.11, 0.11, 0.26, 10).translate(3.38, 0, 0), new THREE.BoxGeometry(0.16, 0.12, 0.28).translate(3.2, 0, 0)]);
/** The mesh of a temp panel: 2 x 4 in. welded wire on a galvanized frame, drawn once. */
export function meshTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'); g.strokeStyle = '#d8dee1'; g.lineWidth = 2;
  for (let x = 1; x < 64; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); } for (let y = 1; y < 128; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(64, y); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function icon(kind, size = 96) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), s = size / 96; g.scale(s, s); g.lineCap = 'round'; g.lineJoin = 'round';
  const steel = '#c8ced1', dark = '#3a4246';
  if (kind === 'posts') { for (let i = 0; i < 3; i++) { const y = 30 + i * 18; g.fillStyle = i === 1 ? '#dfe4e6' : steel; g.strokeStyle = dark; g.lineWidth = 3; g.fillRect(12, y, 72, 10); g.strokeRect(12, y, 72, 10); g.fillStyle = dark; g.fillRect(36, y - 8, 5, 8); g.fillRect(54, y - 8, 5, 8); } }
  else if (kind === 'concrete') { g.fillStyle = '#c9b27a'; g.strokeStyle = '#6b5a3a'; g.lineWidth = 3; g.beginPath(); g.moveTo(16, 40); g.quadraticCurveTo(48, 26, 80, 40); g.lineTo(84, 72); g.quadraticCurveTo(48, 86, 12, 72); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.font = 'bold 12px Arial'; g.textAlign = 'center'; g.fillText('SAND', 48, 62); }
  else if (kind === 'pipe') { g.strokeStyle = steel; g.lineWidth = 8; g.beginPath(); g.moveTo(20, 14); g.lineTo(20, 84); g.moveTo(20, 30); g.lineTo(80, 84); g.stroke(); g.strokeStyle = dark; g.lineWidth = 3; g.strokeRect(12, 80, 76, 6); }
  else if (kind === 'mesh') { g.fillStyle = '#e06a1c'; g.strokeStyle = '#6a2e08'; g.lineWidth = 3; g.beginPath(); g.moveTo(22, 30); g.lineTo(74, 30); g.lineTo(68, 84); g.lineTo(28, 84); g.closePath(); g.fill(); g.stroke(); g.strokeStyle = dark; g.beginPath(); g.arc(48, 30, 26, PI, 0); g.stroke(); g.fillStyle = steel; for (const x of [36, 50, 62]) g.fillRect(x - 4, 20, 8, 12); }
  else if (kind === 'panel') { g.strokeStyle = steel; g.lineWidth = 5; g.strokeRect(10, 20, 76, 56); g.strokeStyle = '#9aa4a9'; g.lineWidth = 1.5; for (let x = 16; x < 86; x += 7) { g.beginPath(); g.moveTo(x, 20); g.lineTo(x, 76); g.stroke(); } for (let y = 26; y < 76; y += 7) { g.beginPath(); g.moveTo(10, y); g.lineTo(86, y); g.stroke(); } g.fillStyle = dark; g.fillRect(14, 76, 6, 10); g.fillRect(76, 76, 6, 10); }
  else { g.strokeStyle = steel; g.lineWidth = 5; g.strokeRect(14, 16, 64, 58); g.strokeStyle = '#9aa4a9'; g.lineWidth = 1.5; for (let x = 20; x < 78; x += 7) { g.beginPath(); g.moveTo(x, 16); g.lineTo(x, 74); g.stroke(); } g.fillStyle = dark; g.beginPath(); g.arc(70, 82, 8, 0, PI * 2); g.fill(); g.fillStyle = '#d9822b'; g.fillRect(76, 40, 10, 12); }
  return c;
}
/** The piles in the boxes and on the grass: what they look like. Geometry sits where play/load.js puts each kind. */
function look(pile, mat) {
  const galv = new THREE.MeshLambertMaterial({ color: '#c3cace' });
  pile.posts = new THREE.BoxGeometry(2.5, 0.12, 0.34); mat.posts = galv;
  pile.concrete = sandbagGeo(); mat.concrete = new THREE.MeshLambertMaterial({ color: '#c2a96f' });
  pile.pipe = braceGeo(); mat.pipe = galv;
  pile.mesh = new THREE.CylinderGeometry(0.55, 0.45, 1.2, 14).translate(0, -1.9, 0); mat.mesh = new THREE.MeshLambertMaterial({ color: '#e06a1c' });
  pile.gate = new THREE.BoxGeometry(12, 6, 0.14).translate(0, 0.95, 0); mat.gate = new THREE.MeshLambertMaterial({ color: '#c3cace', transparent: true, opacity: 0.8 });
  pile.panel = new THREE.BoxGeometry(12, 0.14, 6); const t = meshTex(); t.repeat.set(12 * 3, 6 * 3); mat.panel = new THREE.MeshLambertMaterial({ color: '#cfd6d9', map: t, transparent: true, opacity: 0.92 });
}
/** Temp fence: the load tables say bases, sandbags, braces, clamps. Anything else: put back what they said before. Returns the temp pieces, or null. */
export function dressLoad(tables, on) {
  const keys = { ARM, STEP, CARRY, WORD, FORKN, BACK, FLUNG };
  for (const [name, o] of Object.entries(tables)) { if (!SAVED.has(o)) SAVED.set(o, { ...o }); const was = SAVED.get(o); for (const k of Object.keys(o)) delete o[k]; Object.assign(o, was, on ? keys[name] : {}); }
  return on ? { icon, count, arm, look, name: (k) => ({ posts: 'Bases', concrete: 'Sandbags', pipe: 'Braces', mesh: 'Clamps', gate: 'The gate', panel: 'Panels' })[k], truck: (t) => { Object.assign(TRUCK, t); return { rolls: 0, gate: 0 }; } } : null;
}
void min;
