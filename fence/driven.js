// fence/driven.js: every kind of post that can be driven, as data. To drive another kind, add a row here; the work (fence/passes/drive.js), the
// picture (play/driveview.js, fence/drivenlook.js) and two players (duo/drivework.js) all read it from here. No three.js.
//
// Which posts are driven is on the post: p.driven = true and p.state = 'stake'. makeFence does it from the spec: driven true = the line posts,
// 'all' = every post that is not bolted down, 'machine' = every post, with the machine. A fence with its own rules sets it on its own posts, on
// both screens alike, before the work starts. Which kind is p.make, else spec.drivenPost for the whole fence, else what the fence is made of.
//
//   name     what the player reads, 'Drive the <name>'
//   shape    'own' (drawn by the fence's own view, with its cap), 'tee' or 'round' (fence/drivenlook.js)     r     half its width, feet
//   wood     it knocks like wood                                                                    machine  only a machine can drive it
//   color    of a tee or a round post                                                               top   of a tee: the painted tip
//   tall     feet out of the ground when it is on the ring. null: the height of the fence
//   ring     the depth mark: [colour, half its width in feet]                                       fat   how much wider the driver is drawn
//   carry    what is on his shoulder on the way to it (actors/props.js)
//   first    the normal tool, 'pounder' or 'hand'. 'hand': nobody is sent to fetch the pounder, but in his hands it still goes faster
//   hand     how fast the hand driver goes, 1 = the pounder. null: BIG.pounder.slow in play/toolrules.js
//   pay      for a perfect one                                                                       tune  any number of DRIVE in fence/passes/drive.js, just for this kind
import { rawTop } from './wood.js';

/** How deep, in feet: 3 on houses and farms, 4 on everything else (industrial fence). It is the ring on the post. */
export const DEPTH = { house: 3, big: 4 };
export const POSTS = {
  pipe: { name: 'line posts', shape: 'own', r: 0.1, tall: null, ring: ['#ff6a10', 0.118], fat: 1, carry: 'post', first: 'pounder', hand: null, pay: 38, tune: {} },
  end: { name: 'end and corner posts', shape: 'own', r: 0.13, tall: null, ring: ['#ff6a10', 0.172], fat: 1.25, carry: 'post', first: 'pounder', hand: null, pay: 52, tune: { feet: 0.5, drift: 3.9 } },
  square: { name: 'posts', shape: 'own', r: 0.084, tall: null, ring: ['#ff6a10', 0.126], fat: 1, carry: 'post', first: 'pounder', hand: null, pay: 42, tune: {} },
  four: { name: '4x4 posts', shape: 'own', wood: true, r: 0.146, tall: null, ring: ['#ff6a10', 0.218], fat: 1.4, carry: 'post', first: 'pounder', hand: 0.28, pay: 46, tune: { feet: 0.48, drift: 3.6 } },
  tee: { name: 'T-posts', shape: 'tee', r: 0.075, color: '#2f5a3a', top: '#e9ece8', tall: null, ring: ['#ff6a10', 0.105], fat: 1, carry: 'teepost', first: 'hand', hand: 0.6, pay: 14, tune: { feet: 0.9, drift: 3.4 } },
  // farm fence (fence/farm.js FARM: top): drawn by fence/farmview.js. The wood ones take a machine
  ftee: { name: 'T-posts', shape: 'tee', r: 0.06, color: '#2f5139', top: '#f1f1ea', tall: 4.55, ring: ['#ff6a10', 0.105], fat: 1, carry: 'teepost', first: 'hand', hand: 0.6, pay: 12, tune: { feet: 0.9, drift: 3.4 } },
  fwood: { name: 'wood line posts', shape: 'round', wood: true, machine: true, r: 0.21, color: '#a98455', tall: 4.5, ring: ['#ff6a10', 0.228], fat: 1.5, carry: 'roundpost', first: 'hand', hand: 0.4, pay: 26, tune: {} },
  round: { name: 'wood posts', shape: 'round', wood: true, r: 0.18, color: '#a98455', tall: null, ring: ['#ff6a10', 0.196], fat: 1.35, carry: 'roundpost', first: 'pounder', hand: 0.25, pay: 45, tune: { feet: 0.45, drift: 3.2 } },
};
/** The row for one post. */
export const makeOf = (f, p) => POSTS[p?.make || f.spec.drivenPost] || (f.spec.wood ? POSTS.four : f.spec.panel ? POSTS.square : p?.terminal ? POSTS.end : POSTS.pipe);
/** Feet out of the ground when it is down to the ring. */
export const tallOf = (f, p) => makeOf(f, p).tall ?? (f.spec.wood ? rawTop(f.spec) : f.spec.height);
/** Feet in the ground when it is down to the ring. */
export const driveDepth = (f) => (f.spec.barb ? DEPTH.big : DEPTH.house);
/** Does this one take the machine? Wood farm posts always do, and big Projects do all of theirs with it. */
export const byMachine = (f, p) => !!p?.driven && (!!makeOf(f, p).machine || f.spec.driven === 'machine');
export const anyMachine = (f) => f.posts.some((p) => byMachine(f, p));
/** 'T-posts', or 'wood posts and T-posts' when a fence has both. which: only some of them. */
export function drivenNames(f, which = null) {
  const a = f.posts.filter((p) => p.driven && (!which || which(p))), n = [...new Set(a.map((p) => makeOf(f, p).name))]; return n.length > 1 && a.some((p) => p.terminal) ? 'posts' : n.join(' and ') || POSTS.pipe.name;
}
/** Are any posts of this fence driven? */
export const anyDriven = (f) => f.posts.some((p) => p.driven);
/** Every one of them: no hole and no concrete anywhere on this Project. */
export const allDriven = (f) => anyDriven(f) && f.posts.every((p) => p.driven || p.plate);
/** Is nobody to be sent for the gas pounder? The hand driver is the normal tool for everything driven here, or the machine does it. */
export const handFirst = (f) => anyDriven(f) && f.posts.every((p) => !p.driven || byMachine(f, p) || makeOf(f, p).first === 'hand');
