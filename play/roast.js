// play/roast.js: what people say about a very big truck and whoever drives it. Only the words, which truck, and how often. Who says it and when: play/folks.js.
//
//   ROAST.trucks     the trucks people talk about, by their id in play/prices.js. Nothing else switches it on
//   const r = makeRoast(seed)     r.on(id) is that such a truck      r.line(who) the next one, none twice until all of them have been said (also not tomorrow)
// It is always about "whoever drives a truck like that". No names. The kid's lines are only about how high the truck is: keep the rest out of a kid's mouth.
import { stream } from '../gen/rand.js';

/** Guesses. arrive: how often there is one when he pulls up. more: how often one more during the work, and when, in seconds. shop: while the truck is loaded. secs: how long it stays up. */
export const ROAST = { trucks: ['rigpig'], arrive: { calm: 0.4, some: 0.85, full: 0.95 }, more: { calm: 0, some: 0.5, full: 0.75 }, shop: { calm: 0, some: 0.6, full: 0.8 }, later: [110, 280], secs: 5, near: 42 };

export const LINES = {
  customer: [
    'I ordered a fence. The cry for help is extra?',
    'I heard you coming. So did the next town',
    'Take your time getting down. Should I get a ladder?',
    'Park it anywhere. It already has three spots',
    'Big truck. My condolences',
    'That is a lot of truck for such a small... crew',
  ],
  farmer: [
    'My tractor is smaller than that, and it works for a living',
    'I had a bull who strutted like that. He was all noise too',
    'Out here the big ones live in the barn. What is your excuse?',
    'Not one scratch on the box. Does it haul anything but feelings?',
    'That thing eats more than my whole herd',
    'I have seen ponies with more to brag about than whoever drives that',
  ],
  crew: [
    'I would load it, but I can not reach the box. How do you?',
    'The step stool goes in last. You need it first',
    'It hauls a ton. That is a ton more than the driver is packing',
    'We sent the bank your fuel bill. They asked if it was a boat',
    'Long box, short driver. Every time',
    'Finally, a full load. Must be a nice change for you',
  ],
  kid: [
    'Whoa! How do you even get up there?',
    'You looked way taller in the truck!',
    'Do you sit on a phone book?',
    'My bike is easier to park',
    'Is it a monster truck? Where is the monster?',
  ],
  any: [
    'Big truck. Small dick. I do not make the rules',
    'An inch of lift for every inch that is missing, I heard',
    'What are we making up for? Round up to the nearest inch',
    'I thought nobody was driving. Then I saw the hat',
    'Can you see over the wheel, or do you go by sound?',
    '84 months of payments, and it still only adds four inches',
    'My ex drove one of those. The truck was the big one',
    'Nobody with a big one needs one that big',
    'You do not climb out of that. You get rescued',
    'What does it get, four gallons to the mile?',
    'Your truck called. You can stop overcompensating now',
    'The longer the box, the shorter the... never mind',
    'Nice step stool. Did it come with the truck?',
    'Truck like that, I expected somebody taller. And humbler',
    'Relax. They say it is how you use it. Can you park it?',
  ],
};
const KEY = 'ph3d.roast';

export function makeRoast(seed) {
  const R = stream(seed, 'roast'); let used = null; const said = () => { if (!used) { try { used = JSON.parse(localStorage.getItem(KEY)) || []; } catch { used = []; } if (!Array.isArray(used)) used = []; } return used; };
  return {
    on: (id) => ROAST.trucks.includes(id), R,
    line(who) {
      const pool = who === 'kid' ? LINES.kid : [...(LINES[who] || []), ...LINES.any]; let left = pool.filter((l) => !said().includes(l)); if (!left.length) { used = said().filter((l) => !pool.includes(l)); left = pool; }
      const l = R.pick(left); used.push(l); try { localStorage.setItem(KEY, JSON.stringify(used)); } catch { /* no room to remember: fine */ } return l;
    },
  };
}
