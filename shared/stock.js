// shared/stock.js — how long a stick of top rail is, in feet: 10 ft at a house, 21 ft at the shop (?at=a9 or b9, gen/street.js).
// Read from the address, because shapes and armfuls are sized as the files load, before the town is made.
export const stock = { rail: typeof location !== 'undefined' && /^[ab]9$/.test(new URLSearchParams(location.search).get('at') || '') ? 21 : 10 };
