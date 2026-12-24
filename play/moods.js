// play/moods.js: Career K3, customers: what kind of customer lives at an address. Plain data and one roll of the dice, no three.js.
//   moodOf(seed, lot)   the mood's id, the same on every computer: it goes by the town and the address
//   MOODS[id]           name: on the board. note: what it means, in one line. odds: how often. weigh: what counts more or less in the stars (play/stars.js rate)
//                       more: stars they give on top. tip: times the usual tip. looks: when they come and look, in parts of the fence built. home: false, nobody comes out
//                       say: what they say instead of the usual (play/folks.js SAY)
//                       no: how likely they say no to a high price. asks: times what a high price costs in stars
// All guesses, to be played in.
import { stream } from '../gen/rand.js';
import { CAST } from './castwords.js';

export const MOODS = {
  easy: { name: 'Easy', note: 'happy with most things', odds: 30, weigh: { work: 0.8, time: 0.6 }, more: 0.3, tip: 1, no: 0.1, asks: 0.6,
    say: { hello: ['Hi there! No hurry. Come along, I will show you where it goes'], fair: ['Looks fine to me', 'That will do nicely'], poor: ['Oh well. Nobody will look that closely'] } },
  picky: { name: 'Picky', note: 'every bad post counts, and so does the lawn', odds: 17, weigh: { work: 1.5, lawn: 1.6, fines: 1.3, left: 1.4 }, more: 0, tip: 1.4, no: 0.4, asks: 1.8, looks: [0.2, 0.45, 0.7],
    say: { hello: ['I have measured it twice. Come, I will show you exactly where it goes'], way: ['Along here. Exactly here'], good: ['Straight. Good. Keep it like that', 'I checked it. It is plumb'], fair: ['That one leans a little', 'Hmm. The one before was better'], poor: ['No. That is not straight', 'I will be measuring that'], tip: ['I looked at every post. Well done'], none: ['I have a list of things here'] } },
  rush: { name: 'In a rush', note: 'the clock counts most', odds: 15, weigh: { work: 0.85, time: 1.7, pace: 1.7, lawn: 0.7, wait: 1.6 }, more: 0, tip: 1.1, no: 0.05, asks: 1,
    say: { hello: ['Good, you are here. It has to be up today. Quick, this way'], way: ['Along here. Quick'], good: ['Good. How much longer?'], fair: ['Fine, fine. Keep going'], poor: ['Is it done yet?'], tip: ['Just in time. This is for you'], none: ['It is up. I have to go'] } },
  cheap: { name: 'Cheap', note: 'small tip, and broken things count double', odds: 14, weigh: { fines: 2, lawn: 1.2, work: 1 }, more: 0, tip: 0.3, no: 0.6, asks: 1.6,
    say: { hello: ['You are not charging me for the drive, are you? Come, it goes here'], good: ['Looks good. I hope that is included'], fair: ['For that money it could be straighter'], poor: ['I am paying for that?'], tip: ['Here. Do not spend it all at once'], none: ['No tip. The price was plenty'] } },
  chatty: { name: 'Chatty', note: 'walk the line with them and they are happy', odds: 12, weigh: { alone: 1, time: 0.6 }, more: 0, walked: 0.6, tip: 1.2, no: 0.15, asks: 0.8, looks: [0.15, 0.35, 0.55, 0.8],
    say: { hello: ['There you are! I have so much to tell you. Walk with me'], way: ['My first fence stood right here', 'Did I tell you about the last crew?', 'This is where the good soil starts'], end: ['That was nice. We should do this again'], alone: ['Oh. I will talk to the cat, then'], good: ['Beautiful! It looks like the one my uncle had, only his was blue'], fair: ['Lovely. Where was I?'], tip: ['It was so nice to talk. Here, this is for you'] } },
  away: { name: 'Away', note: 'nobody home, no tip. Only the fence counts', odds: 12, weigh: { left: 0, lawn: 0, fines: 0, time: 0, wait: 0 }, more: 0, tip: 0, no: 0.25, asks: 1, home: false, say: {} },
};
/** The storage yard and the shop's own yard have nobody who wants a chat. */
const quiet = (lot) => !!(lot.works || lot.shop);
export function moodOf(seed, lot) {
  if (CAST[lot.who]) return CAST[lot.who].mood;      // somebody everybody knows is always the same
  const L = Object.keys(MOODS).filter((k) => !(quiet(lot) && k === 'chatty')), all = L.reduce((a, k) => a + MOODS[k].odds, 0); let r = stream(seed, `mood/${lot.key}`).next() * all;
  for (const k of L) if ((r -= MOODS[k].odds) < 0) return k; return 'easy';
}
/** What the stars ask for: rate(told, ...weighOf(mood, walked)). */
export const weighOf = (id, walked = false) => { const m = MOODS[id]; return m ? [m.weigh, m.more + (walked ? m.walked || 0 : 0)] : [{}, 0]; };
