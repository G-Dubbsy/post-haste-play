// play/prices.js: every price and every number about money in Career, in one place, to tune. All made up for the game. No three.js, no rules
// (those are play/spend.js and play/toolrules.js). dev/spend-days.mjs plays thirty pretend days on these numbers and prints what comes of them.
//
// does   one plain line for the shop: what it changes in the game today        later   what it will do once the game has it: said on the card as "Later"
// load   feet of fence the crew gets on it for one trip                          seats   for the crew that is hired in a later round
// needs  of no use without that one: greyed out until he owns it or has rented it today
// lock   not for sale until the company owns that one, or has finished that many Projects, whichever comes first

/** Trucks. load: in the truck's own box and on its rack. */
export const TRUCKS = [
  { id: 'old', name: 'Old Faithful', price: 0, load: 100, seats: 2, does: 'Your first truck.' },
  { id: 'half', name: 'Half-ton', price: 9500, load: 130, seats: 5, does: 'A bit more on every trip.', later: '5 seats for a bigger crew' },
  { id: 'dually', name: 'Dually', price: 24000, load: 200, seats: 5, does: 'Twice what Old Faithful carries: fewer trips back.', later: '5 seats for a bigger crew' },
  { id: 'rack', name: 'Rack truck', price: 38000, load: 200, seats: 6, does: 'Twice what Old Faithful carries: fewer trips back.', later: '6 seats, and a liftgate that unloads faster' },
  { id: 'rigpig', name: 'The Rig Pig', price: 65000, load: 240, seats: 5, does: 'Lifted, loud and far too clean for fence work. Carries more than any other truck in town.', later: '5 seats for a bigger crew', lock: { own: 'rack', built: 15 } },
];
/** Trailers. load: material on it with no machine there. both: material that still fits beside a machine. */
export const TRAILERS = [
  { id: 'small', name: 'Small trailer', price: 0, load: 80, both: 0, does: 'Takes a machine or material, not both.' },
  { id: 'big', name: 'Big trailer', price: 8500, load: 160, both: 80, does: 'Takes a machine and material in one trip.' },
];
/** The scissor lift, for a fence higher than he reaches from the grass (actors/lift.js). Only the tall backstop needs one, a day or two each time: bought, it has paid for itself after about 50 days of use. */
export const LIFT = { rent: 190, buy: 9800 };
/** Machines. rent: dollars a day. */
export const RIGS = [
  { id: 'auger', name: 'Auger', price: 0, rent: 0, does: 'Digs the post holes.' },
  { id: 'loader', name: 'Skid steer with forks', price: 36000, rent: 380, does: 'Carries whole bundles on its forks. Digs once you have the auger for it.' },
  { id: 'drill', name: 'Auger for the skid steer', price: 6500, rent: 110, needs: 'loader', does: 'Goes on the skid steer in place of the forks: digs the post holes from the seat, faster than the walk-behind. Rides on the trailer with it.' },
  { id: 'ex', name: 'Mini excavator', price: 28000, rent: 340, does: 'Digs the post holes with its boom, from further away.' },
  { id: 'pounder', name: 'Post pounder attachment', price: 5300, rent: 90, needs: ['ex', 'loader'], does: 'An attachment for the mini excavator or the skid steer: it does nothing without one of them. With it on, the machine drives every post: no holes, no concrete.' },
  { id: 'lift', name: 'Scissor lift', price: LIFT.buy, rent: LIFT.rent, does: 'For tall fences, like a backstop: takes you up to the parts you cannot reach from the grass. It is brought to the yard for you.' },
];
/** What the post pounder cost when it still came with a machine of its own (up to round 30): price in cash, down on payments. A company that bought it then keeps the attachment and gets the difference back (play/spend.js wasMachine). Now it costs what the other attachment does: about 59 days of its rent. */
export const POUNDER_WAS = { price: 9000, down: 900 };
/** The rest. */
export const EXTRAS = [
  { id: 'mats', name: 'Ground mats', price: 3600, does: 'Your wheels and tracks leave far fewer ruts, so the lawn costs less to fix.' },
  { id: 'twister', name: 'Power tie twister', price: 2400, does: 'Ties go on faster, chain link only.' },
  { id: 'laser', name: 'Laser kit', price: 4800, does: 'A post you are setting pulls half as hard out of plumb.' },
];
/** A crew sent out on its own (play/out.js, play/outsim.js). men: no fewer than that. Seconds of the day: start: loading and the drive, trip: every load more than the first, fetch: a walk to the pile, gate: hanging one. gatePay: what a gate counts in the grades.
 *  gas: dollars for the truck, each time it goes out. late: done after sundown, their wages for it on top, as a part of the day's. slip: how often something goes wrong with a man who does not care at all: back: they have to go back the next day (fix: how long that takes), broke: something is broken, from and to: what that costs. lawn: feet of ruts for every foot of fence. */
export const OUT = { men: 2, start: 90, trip: 75, fetch: 6, gate: 70, gatePay: 60, gas: 60, late: 0.5, fix: 240, back: 0.75, broke: 0.6, from: 60, to: 240, lawn: 0.8, most: 10800, day: 2160, tear: { foot: 1.1, post: 16, pays: 3, pull: 18 } };      // day: seconds in a man's day, for one who is called off: he is paid by the hour then. tear: an old fence, seconds a foot to strip it and to pull a post, for one middling man, and what that work counts for, as when you do it yourself
/** Buying on payments (play/spend.js): trucks, trailers and machines from this price on. down: a part of the price today. days: how many day sheets it is on. more: what it all comes to on top of the cash price.
 *  fee: a payment missed costs this part of the payment, at least so many dollars. miss: so many missed in a row, and they come and take it back. most: no more things on payments at a time. own: something with its own terms. */
export const PAY = { from: 5000, down: 0.1, days: 30, more: 0.12, fee: 0.15, feeMin: 25, miss: 3, most: 3, own: { rigpig: { days: 84, more: 0.28, say: '84 payments, just like it says on the back window.' } } };
/** How well the extras work. ruts: how deep a wheel or track goes with mats down, 1 = as on bare lawn. Most then stays too shallow to count. ties: how fast, 1 = by hand. pull: how much of the pull is left. */
export const PERK = { ruts: 0.35, ties: 1.5, pull: 0.5 };

/** What the first one of each hand tool costs, and what each level is times that (rusty, basic, blue, red, black, gold). Speeds: play/toolrules.js. */
export const TOOL = { mixbarrow: 2600, winch: 2900, bandsaw: 3000, nailer: 3200, saw: 2800, pounder: 4200 };
export const STEPS = [0, 1, 1.5, 2.2, 3.2, 4.8];

/** The company's name in town, 0 to 100 (play/stars.js). points: what 1, 2, 3, 4 and 5 stars add to it. start: what a company nobody knows gets of the going price; at 100 it gets all of it (play/career.js). */
export const FAME = { start: 0.72, full: 100, points: [-2, 1, 3, 5, 7] };
/** The price he asks (play/career.js bid): x: times what they offer. star: what it does to the stars; a high one only costs them when the work is less than nearly perfect (play/stars.js). */
export const ASK = { low: { name: 'Low', x: 0.85, star: 0.4 }, fair: { name: 'Fair', x: 1, star: 0 }, high: { name: 'High', x: 1.2, star: -0.5 } };
/** Word of mouth (play/career.js spread). odds: how likely a customer with this many stars sends a neighbour, the next morning. again: how likely one from the last part of town rings on any morning. next, back: what they pay on top, as a share of the going price. */
export const WORD = { odds: { 5: 0.8, 4: 0.4 }, most: 2, again: 0.35, next: 0.1, back: 0.15, near: 420 };
/** The levels: from this much of a name on. opens: the kinds of Projects that start to ring (play/career.js needs). crew: how many the company is, him with it, so one less to hire (play/hire.js). A level once reached stays. */
export const RANKS = [
  { name: 'One-man band', crew: 1, at: 0, opens: 'chain link' },
  { name: 'Small crew', crew: 2, at: 12, opens: 'wood, tear-outs, temp fence, the playground and the backstop' },
  { name: 'Contractor', crew: 3, at: 30, opens: 'pools, ornamental, the farm, the park and the ball diamond' },
  { name: 'Commercial', crew: 4, at: 55, opens: 'storage yards with barbed wire, the school yard, and the tall backstop' },
  { name: 'Industrial', crew: 5, at: 85, opens: 'the whole field at the farm: 600 ft and up' },
];
/** Hiring (play/hire.js). n: how many stand at the shop, a new lot every so many days. A man's speed, accuracy and care lie round mid, up a bit with every level of the company, wide from the worst to the best. His wage a day: base, and skill on top for a man who is 1 at everything; haggle: he asks so much more or less.
 *  Set against what he gets done (dev/crew-pay.mjs): about 40% of what the first man brings in is his. The third and the fourth only pay on the long Projects and a full board. */
export const HIRE = { n: 4, days: 3, mid: 0.4, up: 0.07, wide: 0.7, base: 60, skill: 420, haggle: 25 };
/** The other fence company in town (play/rival.js).
 *  from: the first day they bid. odds: on how many of the calls. wins: how often they get it, by the price he asks. night: how often one he gave no price for is theirs the next morning. */
export const RIVAL = { name: 'Picketly', from: 2, odds: 0.35, wins: { low: 0, fair: 0.15, high: 0.45 }, night: 0.5 };
/** Ground that is hard to dig (fence/ground.js LOTS) pays more: this much on top of the price of a Project with holes to dig. Easy ground nothing, the weather nothing. */
export const HARD = { clay: 0.08, wet: 0.1, roots: 0.1, mixed: 0.12, fill: 0.12, rock: 0.15 };
/** What the drive to a Project can bring in Career: quick, and nothing lost off the load. It is on top, not a living (play/drive.js; Quick Build has its own). */
export const DRIVE = { quick: 40, clean: 20 };

/** A fence on a slope (gen/slopelot.js, shape 'hill') pays this much on top: every post and wheelbarrow is harder there. It adds up with hard ground. */
export const HILL = 0.15;
/** A tall fence: every foot of fence that hangs over the first height (J.more), dollars, and how much of that is material. The big posts, their concrete and the braces are in it. */
export const TALL = { foot: 75, material: 0.47 };

/** A cantilever slide gate (J.slide: 20 or 24, the opening in feet), on top of the yard by the foot. base: its three big posts, their concrete, the rollers and the catches. foot: every foot of opening, for the frame and its mesh. material: how much of that is material. */
export const GATE = { base: 1400, foot: 95, material: 0.5 };
/** A bend a line post can't do (fence/bend.js, from 15 degrees up): a terminal post, bent bands, a tension bar each way and swivel rail ends. pays: on top for each, material: how much more it costs him. */
export const BENT = { pays: 60, material: 40 };

/** Money that goes out whatever you buy. wage: a day for each helper who works beside you. shop: a day. rut: a foot of rutted lawn. rutMost: the most for one Project. armful: what the yard crew asks for every armful you leave them to load (play/shopload.js). fetch: for coming out to a finished Project for what was left there, and the armfuls on top. */
export const COST = { wage: 140, shop: 60, rut: 0.5, rutMost: 250, armful: 5, fetch: 40 };

/** A Project of so many feet of fence or more takes several days (play/site.js): the yard stays as it stands overnight, and its concrete cures. Temp fence and tear-outs never do.
 *  wait: so many days in a row with nothing done there, and the customer gets somebody else: he is paid for what stands, and it is one star. Every morning before that is a bit of a star (play/stars.js). */
export const LONG = { feet: 300, wait: 3 };

/** The concrete truck (play/ready.js). holes: it comes to a Project with that many. order: what it costs to come, with so many seconds of waiting (free) in it, and post: for each post still to be set. bag: what comes off the material bill
 *  for every post set in its concrete, for no bags went in there. So with 20 holes it costs him $80 more than bags, with 40 the same, with more it is cheaper; and it is always quicker. soon: seconds till it
 *  shows up the road. late: dollars for every so many (every) seconds after that, and for no more than so many (most). load: posts out of one wheelbarrow. pace: how much faster a hole fills. */
export const READY = { holes: 20, order: 160, post: 5, bag: 9, soon: 25, free: 300, late: 20, every: 30, most: 300, load: 8, pace: 1.5 };

/** How much room a foot of fence takes, against a foot of chain link. Temp fence is not in here: its panels stand on any trailer, all of them. */
export const BULK = { farm: 0.5, over: 0.1 };      // over: how much too much the crew still squeezes on, so nobody drives back for three pieces
