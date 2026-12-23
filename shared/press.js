// shared/press.js — E does one thing: the one whose label is on screen. play/pick.js chooses it every step and writes it here;
// everything that listens for E on foot asks mine('its own key') before it takes the press.
// job: the piece of work Space would start, by its id (duo/points.js). Space is for the work, E for everything you pick up, put down, open or drive.
// on: false means nobody is choosing (a page that plays itself, a test, on a machine, at work): then it goes as it always did, first come first served.
export const E = { on: false, key: null, at: null, job: null };
export const mine = (k) => !E.on || E.key === k;
/** Work that is ready to start, for play/pick.js. need: the big tool it wants and you haven't got ("the chop saw"), or nothing. again: you left off in the middle. */
export const startChoice = (x, z, name, need = '', again = false) => ({ key: 'start', x, z, y: 5, near: 4, w: need ? 3.5 : 1, say: `${again ? 'Carry on' : 'Start'}: ${name[0].toLowerCase()}${name.slice(1)}${need ? `. You need ${need} first` : ''}`, bare: true });
