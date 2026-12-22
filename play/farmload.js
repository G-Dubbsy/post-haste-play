// play/farmload.js: farm fence in round H (play/load.js): the same six kinds go down the link, they just mean other things.
//   posts -> the big round posts and the brace posts   pipe -> the line posts that get driven   panel -> brace rails with their wire
//   mesh  -> rolls of page wire (one a run)            gate -> the tube gate                    concrete -> none: these posts are tamped in
// dressFarm(tables) puts the words, armfuls and bundles for farm fence over play/load.js's tables. They are put back the way temp fence's are:
// load.js puts its own back at the start of every Project (skin, and dressLoad(..., false)).
import * as THREE from 'three';

const { PI } = Math;
const ARM = { posts: [2, 3], concrete: [1, 1], pipe: [5, 10], mesh: [1, 1], gate: [1, 1], panel: [2, 3] };
const STEP = { posts: 1, concrete: 1, pipe: 1, mesh: 1, gate: 1, panel: 1 };
const CARRY = { posts: 'fposts', concrete: 'bag', pipe: 'tposts', mesh: 'fmesh', gate: 'gate', panel: 'frails' };      // drawn in actors/props.js
const WORD = { posts: 'wood posts', concrete: 'bags', pipe: 'line posts', mesh: 'page wire', gate: 'the gate', panel: 'brace rails' };
const FORKN = { posts: 12, concrete: 1, pipe: 40, mesh: 4, gate: 1, panel: 12 };
/** Knocked out of his arms: which kind it goes back on the grass as. */
const BACK = { fposts: 'posts', tposts: 'pipe', fmesh: 'mesh', frails: 'panel' };

export function count(k, n) { return k === 'gate' ? 'The gate' : k === 'panel' ? `${n} ${n === 1 ? 'brace rail' : 'brace rails'}` : k === 'mesh' ? `${n} ${n === 1 ? 'roll' : 'rolls'} of page wire` : k === 'concrete' ? `${n} bags` : k === 'pipe' ? `${n} line ${n === 1 ? 'post' : 'posts'}` : `${n} wood ${n === 1 ? 'post' : 'posts'}`; }
/** The armful he carries from the truck (play/armful.js): the nearest picture it has until the kit is in. */
export const arm = (k) => k;

export function icon(kind, size = 96) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), s = size / 96; g.scale(s, s); g.lineCap = 'round'; g.lineJoin = 'round';
  const wood = '#a9875a', bark = '#5b4326', steel = '#c8ced1', dark = '#3a4246';
  if (kind === 'posts') { for (let i = 0; i < 3; i++) { const x = 18 + i * 21; g.fillStyle = i === 1 ? '#b99766' : wood; g.strokeStyle = bark; g.lineWidth = 3; g.fillRect(x, 16, 17, 66); g.strokeRect(x, 16, 17, 66); g.beginPath(); g.ellipse(x + 8.5, 16, 8.5, 4, 0, 0, PI * 2); g.fillStyle = '#d8bd90'; g.fill(); g.stroke(); } }
  else if (kind === 'pipe') { for (let i = 0; i < 3; i++) { const x = 26 + i * 21; g.strokeStyle = '#2f5a3c'; g.lineWidth = 7; g.beginPath(); g.moveTo(x, 24); g.lineTo(x, 84); g.stroke(); g.strokeStyle = '#f2f2ee'; g.beginPath(); g.moveTo(x, 12); g.lineTo(x, 24); g.stroke(); g.strokeStyle = '#8fae97'; g.lineWidth = 2; for (let y = 32; y < 70; y += 8) { g.beginPath(); g.moveTo(x - 6, y); g.lineTo(x + 6, y); g.stroke(); } } }
  else if (kind === 'panel') { for (let i = 0; i < 2; i++) { const y = 26 + i * 18; g.fillStyle = wood; g.strokeStyle = bark; g.lineWidth = 3; g.fillRect(8, y, 80, 12); g.strokeRect(8, y, 80, 12); } g.strokeStyle = steel; g.lineWidth = 4; g.beginPath(); g.arc(48, 74, 11, 0, PI * 2); g.stroke(); g.beginPath(); g.arc(48, 74, 6, 0, PI * 2); g.stroke(); }
  else if (kind === 'mesh') { g.strokeStyle = dark; g.lineWidth = 3; g.fillStyle = '#b9c1c5'; g.fillRect(22, 18, 52, 60); g.strokeRect(22, 18, 52, 60); g.strokeStyle = '#6d777c'; g.lineWidth = 2; for (let y = 24; y < 78; y += 8) { g.beginPath(); g.moveTo(22, y); g.lineTo(74, y); g.stroke(); } for (let x = 30; x < 74; x += 9) { g.beginPath(); g.moveTo(x, 18); g.lineTo(x, 78); g.stroke(); } g.strokeStyle = '#d9822b'; g.lineWidth = 4; g.beginPath(); g.moveTo(20, 48); g.lineTo(76, 48); g.stroke(); }
  else if (kind === 'gate') { g.strokeStyle = steel; g.lineWidth = 5; g.strokeRect(8, 26, 80, 46); g.lineWidth = 4; for (const y of [38, 49, 60]) { g.beginPath(); g.moveTo(8, y); g.lineTo(88, y); g.stroke(); } for (const x of [34, 62]) { g.beginPath(); g.moveTo(x, 26); g.lineTo(x, 72); g.stroke(); } }
  else { g.fillStyle = '#c9b27a'; g.fillRect(18, 34, 60, 42); }
  return c;
}
/** The piles in the boxes and on the grass until the kit is in. Geometry sits where play/load.js puts each kind. */
export function look(pile, mat) {
  const wood = new THREE.MeshLambertMaterial({ color: '#8f7a50' });
  pile.posts = new THREE.CylinderGeometry(0.29, 0.31, 8, 9).rotateZ(PI / 2); mat.posts = wood; pile.pipe = new THREE.BoxGeometry(7, 0.13, 0.13); mat.pipe = new THREE.MeshLambertMaterial({ color: '#33553d' });
  pile.panel = new THREE.CylinderGeometry(0.18, 0.18, 7.6, 8).rotateZ(PI / 2); mat.panel = wood; pile.mesh = new THREE.CylinderGeometry(0.95, 0.95, 4, 18); mat.mesh = new THREE.MeshLambertMaterial({ color: '#9ba5a9' });
  pile.gate = new THREE.BoxGeometry(13.5, 4, 0.16); mat.gate = new THREE.MeshLambertMaterial({ color: '#c3cace', transparent: true, opacity: 0.8 });
}
export function dressFarm(tables) {
  const mine = { ARM, STEP, CARRY, WORD, FORKN, BACK, FLUNG: { mesh: 0, pipe: 0, posts: 0, concrete: 0 } }; for (const [name, o] of Object.entries(tables)) Object.assign(o, mine[name]);
  return { icon, count, arm, look, truck: () => ({ rolls: 0, gate: 0 }) };
}
