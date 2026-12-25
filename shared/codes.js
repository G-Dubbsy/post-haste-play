// shared/codes.js: the invite and the reply, as short as they can be. No browser needed: dev/codes-check.mjs runs it in node.
//   await write(desc, to)       desc: { type: 'offer' | 'answer', sdp } as the browser gives it, to: for a reply, markOf() the invite it answers
//   await read(want, text)      { type, sdp, to, code }: a full description again, and the bare code. text: whatever was pasted, also with other words round it
//   markOf(code)                a number from 0 to 65535 that goes with one invite. The reply carries it, so the host's page knows whose reply it is
// What a browser writes about a link is about 700 letters long, and nearly all of it is the same every time. Only this travels: the fingerprint of the
// link's key (32 bytes, the lock on it, it can not be shorter), the two short secrets (21), and the addresses with their ports. The rest is written again here.
// The code: PHI3 or PHR3, two letters for how long it is, then the bytes in base 62. The last three bytes are a check on all of it.
// Letters and digits only: chat apps read _ - * ~ as formatting (2026-12-23). Whatever else is in the pasted text is dropped, so spaces and line breaks do no harm.
// A browser that writes something this does not know sends its whole description the old way, longer but just as good.

export const TAG = { offer: 'PHI3', answer: 'PHR3' };
/** friend.html?long=1: this page sends its whole description the old way (about 775 letters). The way back if the short codes ever fail to link two homes. Either kind is read. */
const OLDWAY = typeof location !== 'undefined' && /[?&]long=1(&|$)/.test(location.search);
const B62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', BITS = Math.log2(62) / 8, MOST = 10;
const HOST = 0, SEEN = 1, RELAYED = 2, TYPES = ['host', 'srflx', 'relay'], V4 = 0, V6 = 1, HIDDEN = 2, NAME = 3;
/** What is wrong with a pasted code. why: none (no code in it) | way (the other kind) | old | cut (short: so many letters missing) | mixed. */
const wrong = (why, short = 0) => Object.assign(new Error(`code: ${why}`), { why, short });

// ── Letters ──
const lettersFor = (n) => Math.ceil(n / BITS), bytesIn = (n) => Math.floor(n * BITS);
function to62(bytes) { let v = 0n, t = ''; for (const b of bytes) v = (v << 8n) | BigInt(b); for (let i = lettersFor(bytes.length); i > 0; i--) { t = B62[Number(v % 62n)] + t; v /= 62n; } return t; }
function from62(t) { let v = 0n; for (const c of t) v = v * 62n + BigInt(B62.indexOf(c)); const out = new Uint8Array(bytesIn(t.length)); for (let i = out.length - 1; i >= 0; i--) { out[i] = Number(v & 255n); v >>= 8n; } return v ? null : out; }
/** CRC-24, the one of OpenPGP. */
function crc(bytes) { let c = 0xb704ce; for (const b of bytes) { c ^= b << 16; for (let i = 0; i < 8; i++) { c <<= 1; if (c & 0x1000000) c ^= 0x1864cfb; } } return c & 0xffffff; }
const ascii = (t) => [...t].map((c) => c.charCodeAt(0)), words = (b) => String.fromCharCode(...b), hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join(''), unhex = (t) => t.match(/../g).map((x) => parseInt(x, 16));
const from64 = (t) => { const out = []; for (let i = 0; i < t.length; i += 4) { const v = [...t.slice(i, i + 4)].reduce((a, c) => a * 64 + B64.indexOf(c), 0); out.push(v >> 16, (v >> 8) & 255, v & 255); } return out; };
const to64 = (b) => { let t = ''; for (let i = 0; i < b.length; i += 3) { const v = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2]; t += B64[v >> 18] + B64[(v >> 12) & 63] + B64[(v >> 6) & 63] + B64[v & 63]; } return t; };
export const markOf = (code) => crc(ascii(code)) & 0xffff;

// ── Addresses ──
const four = (t) => (/^\d+(\.\d+){3}$/.test(t) && t.split('.').every((n) => +n < 256) ? t.split('.').map(Number) : null);
function six(t) {
  if (!/^[0-9a-f:.]+$/i.test(t) || !t.includes(':')) return null; const last = t.slice(t.lastIndexOf(':') + 1); if (last.includes('.')) { const q = four(last); if (!q) return null; t = t.slice(0, -last.length) + ((q[0] << 8) | q[1]).toString(16) + ':' + ((q[2] << 8) | q[3]).toString(16); }
  const [a, b, c] = t.split('::'), part = (s) => (s ? s.split(':') : []); if (c !== undefined) return null; const A = part(a), Z = part(b), gap = 8 - A.length - Z.length; if (b === undefined ? gap : gap < 1) return null;
  const all = [...A, ...Array(b === undefined ? 0 : gap).fill('0'), ...Z]; return all.every((x) => /^[0-9a-f]{1,4}$/i.test(x)) ? all.flatMap((x) => { const v = parseInt(x, 16); return [v >> 8, v & 255]; }) : null;
}
const hidden = (t) => { const m = t.match(/^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/); return m ? unhex(m.slice(1).join('')) : null; };
const LONG = [4, 16, 16, 0], sayIt = [(b) => [...b].join('.'), (b) => { const h = hex(b).match(/..../g).map((x) => parseInt(x, 16).toString(16)); return h.join(':'); }, (b) => hex(b).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5') + '.local', words];
/** The addresses worth sending. Two computers at two homes need the public one, two in one home the hidden one (a made-up name, which only the home network can look up). */
function addresses(sdp) {
  const L = [], had = new Set();
  for (const [, part, how, prio, ip, port, typ] of sdp.matchAll(/^a=candidate:\S+ (\d+) (\S+) (\d+) (\S+) (\d+) typ (\w+)/gm)) {
    const type = { host: HOST, srflx: SEEN, prflx: SEEN, relay: RELAYED }[typ]; if (part !== '1' || how.toLowerCase() !== 'udp' || !+port || type === undefined || had.has(ip + ' ' + port)) continue; had.add(ip + ' ' + port);      // over TCP a browser only ever calls, nobody can call it there
    const a = four(ip), b = !a && six(ip), c = !a && !b && hidden(ip), kind = a ? V4 : b ? V6 : c ? HIDDEN : NAME; L.push({ kind, type, bytes: a || b || c || ascii(ip), port: +port, was6: kind === HIDDEN && ((+prio >>> 8) & 255) > 30, out6: kind === V6 && (type === SEEN || (b[0] & 0xe0) === 0x20), near: (kind === V4 && (a[0] === 127 || (a[0] === 169 && a[1] === 254))) || (kind === V6 && ((b[0] === 0xfe && (b[1] & 0xc0) === 0x80) || (b.slice(0, 15).every((x) => !x) && b[15] === 1))) });
  }
  let K = L.filter((o) => !o.near); if (!K.length) K = L;      // this machine only: of use to nobody else, unless there is nothing more
  // The hidden name of the IPv6 address adds nothing once that address goes along itself and there is a name for the IPv4 one. Chrome's number says which is which: 30 for IPv4.
  if (K.some((o) => o.out6) && K.some((o) => o.kind === HIDDEN && !o.was6)) K = K.filter((o) => !o.was6);
  if (K.length > MOST) { const rank = (o) => (o.type === RELAYED ? 0 : o.type === SEEN ? 1 : 2); K = K.map((o, i) => [rank(o), i, o]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, MOST).map((q) => q[2]); } return K;
}

// ── There ──
/** The bytes of a description, or null when there is something in it that the other side could not write again. */
function squeeze({ type, sdp }, to) {
  const get = (r) => sdp.match(r)?.[1].trim(), print = get(/^a=fingerprint:sha-256 (.*)$/im), user = get(/^a=ice-ufrag:(.*)$/m), pass = get(/^a=ice-pwd:(.*)$/m), setup = get(/^a=setup:(.*)$/m);
  if (!/^([0-9a-f]{2}:){31}[0-9a-f]{2}$/i.test(print || '') || !user || !pass || user.length > 250 || pass.length > 250 || (sdp.match(/^m=/gm) || []).length !== 1 || !/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel/m.test(sdp) || get(/^a=mid:(.*)$/m) !== '0' || get(/^a=sctp-port:(.*)$/m) !== '5000' || (type === 'offer' ? setup !== 'actpass' : setup !== 'active' && setup !== 'passive')) return null;
  const L = addresses(sdp), how = /^[A-Za-z0-9+/]{4}$/.test(user) && /^[A-Za-z0-9+/]{24}$/.test(pass) ? 0 : /^[0-9a-f]{8}$/.test(user) && /^[0-9a-f]{32}$/.test(pass) ? 1 : 2;      // 0: Chrome, Edge, Safari. 1: Firefox. 2: any other
  if (L.some((o) => o.bytes.length > 250)) return null;
  return [how | (setup === 'passive' ? 4 : 0) | (L.length << 4), ...unhex(print.replaceAll(':', '')), ...(how === 0 ? from64(user + pass) : how === 1 ? unhex(user + pass) : [user.length, pass.length, ...ascii(user + pass)]), ...(type === 'answer' ? [to >> 8, to & 255] : []),
    ...L.flatMap((o) => [o.kind | (o.type << 2), ...(o.kind === NAME ? [o.bytes.length] : []), ...o.bytes, o.port >> 8, o.port & 255])];
}
const through = async (bytes, s) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer());
export async function write(desc, to = 0) {
  const { type, sdp } = desc; let b = OLDWAY ? null : squeeze({ type, sdp }, to);
  if (!b) { const raw = new TextEncoder().encode(sdp), z = typeof CompressionStream !== 'undefined'; b = [3 | (z ? 0 : 4), to >> 8, to & 255, ...(z ? await through(raw, new CompressionStream('deflate-raw')) : raw)]; }
  const c = crc([type.length, ...b]), t = to62([...b, c >> 16, (c >> 8) & 255, c & 255]); return TAG[type] + B62[Math.floor(t.length / 62)] + B62[t.length % 62] + t;
}

// ── And back ──
export async function read(want, text) {
  const t = String(text || '').replace(/[^A-Za-z0-9]/g, ''), at = t.indexOf(TAG[want]);
  if (at < 0) throw wrong(t.includes(TAG[want === 'offer' ? 'answer' : 'offer']) ? 'way' : /PH[IR][12][zr]/.test(t) ? 'old' : 'none');
  if (t.length < at + 6) throw wrong('cut'); const n = B62.indexOf(t[at + 4]) * 62 + B62.indexOf(t[at + 5]), body = t.substr(at + 6, n); if (body.length < n) throw wrong('cut', n - body.length);
  const all = from62(body), c = all && all.length > 3 && crc([want.length, ...all.subarray(0, -3)]); if (!c || c !== ((all.at(-3) << 16) | (all.at(-2) << 8) | all.at(-1))) throw wrong('mixed');
  const b = all.subarray(0, -3), code = t.substr(at, 6 + n); let i = 1; const how = b[0] & 3, take = (k) => { if (i + k > b.length) throw wrong('mixed'); i += k; return b.subarray(i - k, i); };
  if (how === 3) { const to = (b[1] << 8) | b[2], rest = b.subarray(3); return { type: want, sdp: new TextDecoder().decode(b[0] & 4 ? rest : await through(rest, new DecompressionStream('deflate-raw'))), to, code }; }
  const print = hex(take(32)).toUpperCase().match(/../g).join(':'); let user, pass;
  if (how === 0) { const s = to64(take(21)); user = s.slice(0, 4); pass = s.slice(4); } else if (how === 1) { const s = hex(take(20)); user = s.slice(0, 8); pass = s.slice(8); } else { const [u, p] = take(2); user = words(take(u)); pass = words(take(p)); }
  const to = want === 'answer' ? take(2).reduce((a, x) => a * 256 + x, 0) : 0, L = [];
  for (let k = 0; k < b[0] >> 4; k++) { const [q] = take(1), kind = q & 3, ip = sayIt[kind](take(kind === NAME ? take(1)[0] : LONG[kind])), [h, l] = take(2), type = TYPES[(q >> 2) & 3]; L.push(`a=candidate:${k + 1} 1 udp ${((type === 'host' ? 126 : type === 'srflx' ? 100 : 2) * 2 ** 24 + (65535 - k) * 256 + 255)} ${ip} ${h * 256 + l} typ ${type}${type === 'host' ? '' : ` raddr ${kind === V6 ? '::' : '0.0.0.0'} rport 0`}`); }
  const sdp = ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', ...L, `a=ice-ufrag:${user}`, `a=ice-pwd:${pass}`, 'a=ice-options:trickle', `a=fingerprint:sha-256 ${print}`, `a=setup:${want === 'offer' ? 'actpass' : b[0] & 4 ? 'passive' : 'active'}`, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', ''].join('\r\n');
  return { type: want, sdp, to, code };
}
