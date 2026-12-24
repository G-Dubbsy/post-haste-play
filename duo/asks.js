// duo/asks.js: does somebody at work want a second pair of hands right now? With three or four in the yard that decides who you work with (duo/game.js pair):
// the one who could use you comes before the one who happens to stand closest. No three.js.
//
//   asks(pal)     pal: what he last said of himself, { c, w, ph, mode }
import { driveAsks } from './drivework.js';
import { helps } from './farmwork.js';
import { wants } from './tempwork.js';

export const asks = (pal) => !!pal.on && !!pal.w && ((!!pal.c?.startsWith('mesh') && (pal.ph === 'pull' || pal.ph === 'rig')) || (!!pal.c?.startsWith('stringer') && pal.ph === 'level') || driveAsks(pal) || helps(pal.c, pal.ph) || !!wants(pal) || (pal.ph === 'drive' && !!pal.c?.startsWith('dig')));
