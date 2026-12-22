// play/woodload.js — what the truck carries for a wood fence, and how it looks and reads (play/load.js puts it on). The kinds are
// the same five: posts are 4x4s, pipe is 2x4 stringers, panel is a bundle of boards (one a bay), and the gate is a wood gate.
import * as THREE from 'three';

export const WOOD = {
  ARM: { posts: [4, 8], pipe: [6, 12], panel: [2, 4] }, STEP: { posts: 1, pipe: 2, panel: 1 }, FORKN: { posts: 24, pipe: 30, panel: 8 },
  CARRY: { posts: 'posts4', pipe: 'lumber', panel: 'boards' }, WORD: { posts: '4x4 posts', pipe: '2x4s', panel: 'boards', gate: 'the wood gate' },
};
export const woodCount = (k, n) => (k === 'posts' ? `${n} 4x4 posts` : k === 'pipe' ? `${n} 2x4s` : k === 'panel' ? `${n} ${n === 1 ? 'bundle' : 'bundles'} of boards` : k === 'gate' ? 'The wood gate' : null);
/** The pictures on the grab strip and over the boxes. */
export function woodIcon(kind, size = 96) {
  if (!['posts', 'pipe', 'panel', 'gate'].includes(kind)) return null;
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), s = size / 96; g.scale(s, s); g.lineJoin = 'round';
  const wood = '#c99a6b', dark = '#5a3a22', side = '#a97a4c'; g.strokeStyle = dark; g.lineWidth = 3;
  if (kind === 'posts') for (let i = 0; i < 3; i++) { const x = 22 + i * 18, y = 12 + (i % 2) * 6; g.fillStyle = i === 1 ? '#d6aa7a' : wood; g.fillRect(x, y, 15, 72); g.strokeRect(x, y, 15, 72); g.fillStyle = side; g.fillRect(x, y, 15, 5); }
  else if (kind === 'pipe') for (let i = 0; i < 4; i++) { const y = 22 + i * 14; g.fillStyle = i % 2 ? '#d2ad7c' : wood; g.fillRect(8, y, 80, 10); g.strokeRect(8, y, 80, 10); g.fillStyle = side; g.fillRect(84, y, 4, 10); }
  else if (kind === 'panel') { for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#d2ad7c' : wood; g.fillRect(12 + i * 12, 12, 11, 70); g.strokeRect(12 + i * 12, 12, 11, 70); } g.fillStyle = '#2f6fb8'; for (const y of [28, 62]) g.fillRect(8, y, 80, 6); }
  else { g.fillStyle = wood; g.fillRect(16, 16, 64, 66); g.strokeRect(16, 16, 64, 66); g.fillStyle = side; for (const y of [22, 70]) g.fillRect(16, y, 64, 8); g.save(); g.translate(48, 50); g.rotate(-0.72); g.fillRect(-40, -4, 80, 8); g.restore(); g.fillStyle = '#222'; for (const y of [26, 74]) g.fillRect(10, y - 3, 22, 6); }
  return c;
}
/** What a pile of each looks like in the orange boxes and on the grass. */
export function woodPile() {
  return { posts: new THREE.BoxGeometry(9, 0.29, 0.29), pipe: new THREE.BoxGeometry(8, 0.29, 0.125), panel: new THREE.BoxGeometry(6, 0.13, 2.8), gate: new THREE.BoxGeometry(4, 4, 0.2) };
}
export function woodLook(stain) {
  const m = (c) => new THREE.MeshLambertMaterial({ color: c }), board = stain === 'brown' ? '#7b4c2e' : '#c99a6b';
  return { posts: m(stain === 'brown' ? '#6c4127' : '#b98a5c'), pipe: m('#c9a170'), panel: m(board), gate: m(board) };
}
