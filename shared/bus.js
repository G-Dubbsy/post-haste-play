// shared/bus.js — one place to shout what just happened. Sound, dust and money listen.
const subs = new Map();
export const on = (type, fn) => { (subs.get(type) || subs.set(type, new Set()).get(type)).add(fn); return () => subs.get(type).delete(fn); };
export const emit = (type, data = {}) => { for (const fn of subs.get(type) || []) fn(data); for (const fn of subs.get('*') || []) fn(type, data); };
