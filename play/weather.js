// play/weather.js: the one place that knows the weather. Picked from the seed, so a reload and every player see the same; the host's page also says it to the others.
//
//   WX                          what it is like right now, for anybody to read. Nobody else writes in it:
//     kind      'clear' | 'overcast' | 'rain' | 'snow'
//     rain, snow   0..1 how hard it comes down now          wet    0..1 how wet the ground is: up in a minute of rain, dry again in four
//     lying     0..1 snow lying on roofs and lawns (a winter town: all of the time)
//     grey      0..1 how much of the sky is shut            wind   1 an ordinary day, 2 a hard wind; it gusts
//     slick     0..1 how much it bothers feet, tires and the pour: wet or snow, times the level (WEATHER.pour, feet, truck)
//   dayOf({ seed, n, winter, calm })   the plan of a day: { kind, from, to, wind }     n: the day in Career, the number of the Project in Quick Build
//   kindAt(plan, hour)                 what it does at that hour                        saysOf(plan, hour)   in words, for a card or the screen
//   makeWeather({ winter, plan, hour, force })   step(dt), pack(), hear(now)            plan() -> { seed, n, calm, career }
// Calm stays clear. No three.js in here.
import { stream } from '../gen/rand.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), near = (v, to, s) => (v < to ? Math.min(to, v + s) : Math.max(to, v - s));
/** Everything to change is here. odds: clear, overcast, wet. */
export const WEATHER = { odds: [0.5, 0.22, 0.28], winter: [0.42, 0.25, 0.33], soak: 55, dry: 230, turn: 14, grey: { clear: 0, overcast: 0.75, rain: 1, snow: 0.85 }, wind: { clear: [0.8, 1.2], overcast: [1, 1.5], rain: [1.4, 2.1], snow: [0.7, 1.3] },
  // What it does to the work, on Full in soaked ground. Some gets 0.45 of it, Calm none. pour: how much smaller the good mark on the pour is. feet: how much slower he gets going, stops and turns on grass and dirt. truck: grip lost off the road, and road: on it. snowy: snow on the ground counts as this much of soaked.
  pour: 0.3, feet: 0.45, truck: 0.22, road: 0.1, snowy: 0.6 };
export const KINDS_OF = ['clear', 'overcast', 'rain', 'snow'];
export const WX = { kind: 'clear', rain: 0, snow: 0, wet: 0, lying: 0, grey: 0, wind: 1, slick: 0 };

export function dayOf({ seed = 1, n = 0, winter = false, calm = false, career = false } = {}) {
  const R = stream(seed, `weather/${n}`), r = R.next(), o = winter ? WEATHER.winter : WEATHER.odds, kind = r < o[0] ? 'clear' : r < o[0] + o[1] ? 'overcast' : winter ? 'snow' : 'rain', part = R.next(), k = R.next(), w = WEATHER.wind[kind], P = { kind, from: 0, to: 24, wind: w[0] + (w[1] - w[0]) * k };
  if (calm) return { kind: 'clear', from: 0, to: 24, wind: 1 };
  if (career && (kind === 'rain' || kind === 'snow')) { if (part < 0.35) P.to = 11.5 + 2 * k; else if (part < 0.7) P.from = 12.5 + 2.5 * k; } return P;      // a day in Career: all of it, the morning, or from the afternoon on
}
export const kindAt = (P, hour) => (hour >= P.from && hour < P.to ? P.kind : P.kind === 'rain' || P.kind === 'snow' ? (Math.min(Math.abs(hour - P.from), Math.abs(hour - P.to)) < 1.5 ? 'overcast' : 'clear') : P.kind);
const clock = (h) => { const q = Math.round(h); return q === 12 ? 'noon' : `${q > 12 ? q - 12 : q} ${q > 12 ? 'pm' : 'am'}`; };
/** What the day will be like, in a few words. */
export function saysOf(P, windy = P.wind > 1.6) {
  if (P.kind === 'clear') return 'Clear'; if (P.kind === 'overcast') return windy ? 'Grey and windy' : 'Grey, no rain'; const w = P.kind === 'snow' ? 'Snow' : windy ? 'Rain and wind' : 'Rain';
  return P.from > 0 ? `${w} from ${clock(P.from)}` : P.to < 24 ? `${w} until ${clock(P.to)}` : `${w} all day`;
}

export function makeWeather({ winter = false, plan, hour, force = null }) {
  let key = '', P = null, heard = null, t = 0, base = 1; WX.lying = winter ? 1 : 0;
  const W = {
    get plan() { return P; }, at: (n) => dayOf({ ...plan(), n, winter }), /** The plan of today, also before the first step. */ today: () => (force && KINDS_OF.includes(force) ? P || { kind: force, from: 0, to: 24, wind: 1 } : dayOf({ ...plan(), winter })),
    /** The host said so (duo/game.js). */ hear(now) { if (now.wx !== undefined) heard = { kind: KINDS_OF[now.wx] || 'clear', wet: now.wt ?? 0 }; },
    pack: () => ({ wx: KINDS_OF.indexOf(WX.kind), wt: Math.round(WX.wet * 20) / 20 }),
    step(dt) {
      const q = plan(), k = `${q.seed}/${q.n}/${q.calm ? 1 : 0}`, fresh = k !== key; if (fresh) { key = k; P = dayOf({ ...q, winter }); if (force && KINDS_OF.includes(force)) P = { kind: force, from: 0, to: 24, wind: (WEATHER.wind[force][0] + WEATHER.wind[force][1]) / 2 }; base = P.wind; }
      const first = fresh && !heard; WX.kind = heard ? heard.kind : kindAt(P, hour()); const rain = WX.kind === 'rain' ? 1 : 0, snow = WX.kind === 'snow' ? 1 : 0, grey = WEATHER.grey[WX.kind], s = first ? 1 : dt / WEATHER.turn;
      WX.rain = near(WX.rain, rain, s); WX.snow = near(WX.snow, snow, s); WX.grey = near(WX.grey, grey, s); if (first) WX.wet = rain * 0.8; else if (heard && Math.abs(heard.wet - WX.wet) > 0.12) WX.wet = near(WX.wet, heard.wet, dt / 3); else WX.wet = clamp(WX.wet + (rain ? dt / WEATHER.soak : -dt / WEATHER.dry));
      WX.slick = (q.level ?? (q.calm ? 0 : 1)) * Math.max(WX.wet, WX.lying * WEATHER.snowy); t += dt; const g = Math.sin(t * 0.31) * 0.5 + Math.sin(t * 0.83 + 1) * 0.3 + Math.sin(t * 0.13 + 4) * 0.4; WX.wind = base * (1 + 0.28 * g);
    },
  };
  return W;
}
