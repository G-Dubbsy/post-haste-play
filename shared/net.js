// src/game/net.js — two players, one job site: the link between them.
// Asked for 2026-10-03: "add multiplayer".
//
// A direct browser-to-browser link (WebRTC data channel). No game server: the
// two players swap two codes — the host's INVITE, then the helper's REPLY —
// by text message or anything else. A public STUN server tells each browser
// its own internet address; the game itself goes straight between the two.
// Some networks block direct links: then it goes through a relay, if
// shared/relay.js names one. Without one, both should try on home Wi-Fi.
//
// Messages are JSON. Big ones (the job itself) go in chunks.
// Up to four players: the host holds one link for each friend (makePeer), and the friends have none to each other.

import { RELAY } from './relay.js';

const STUN = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
const CHUNK = 15000;
// Codes are letters and numbers only (2026-12-23). Chat apps read __ _ - * ~ as formatting and
// take them out, so a code sent through one arrived damaged ("cut short or mixed up").
// PHI2 / PHR2, then z (deflated) or r (raw), then the bytes in base 62. Whatever is not a letter
// or a number in a pasted code is dropped. The old PHI1. / PHR1. codes can still be read.
const TAG = { offer: 'PHI2', answer: 'PHR2' }, OLD = { offer: 'PHI1.', answer: 'PHR1.' };
const B62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
function to62(bytes) { let v = 1n; for (const b of bytes) v = (v << 8n) | BigInt(b); let t = ''; while (v > 0n) { t = B62[Number(v % 62n)] + t; v /= 62n; } return t; }
function from62(t) {
  let v = 0n; for (const c of t) { const i = B62.indexOf(c); if (i < 0) throw new Error('cut short'); v = v * 62n + BigInt(i); }
  let h = v.toString(16); if (h.length % 2) h = '0' + h; if (h.slice(0, 2) !== '01') throw new Error('cut short');
  const out = new Uint8Array(h.length / 2 - 1); for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2 + 2, 2), 16); return out;
}

const GRACE_MS = 8000;
// A friend's page waits this long for the host to paste the reply. The browser itself
// gives up after 15 s with no answer, and the host's router lets nothing in until the
// host has the reply, so no two people at two homes were ever fast enough (found
// 2026-12-23, the first try from two homes). Until the link opens the friend's page
// hands the browser the host's addresses again under a new label: it tries again, and
// the friend's own router stays open to the host. The host does the same from Connect
// on, for ACCEPT_MS: its browser would give up after the same 15 s.
const WAIT_MS = 10 * 60000, ACCEPT_MS = 40000, KNOCK_MS = 4000;
const INSIDE = /\.local$|^(10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\.|^(::1$|f[cde])/i;

// ── Codes: the session description, deflated and base64url'd ──────────────
async function pack(tag, desc) {
  const raw = new TextEncoder().encode(JSON.stringify({ type: desc.type, sdp: desc.sdp }));
  let bytes = raw;
  if (typeof CompressionStream !== 'undefined') {
    const s = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    bytes = new Uint8Array(await new Response(s).arrayBuffer());
    tag += 'z';
  } else tag += 'r';
  return tag + to62(bytes);
}
async function unpack(want, code) {
  code = String(code || '').replace(/\s+/g, '');
  let kind, bytes;
  if (code.startsWith(OLD[want])) {                    // a code from before 2026-12-23
    const tag = OLD[want], b64 = code.slice(tag.length + 1).replace(/-/g, '+').replace(/_/g, '/'); kind = code[tag.length];
    const bin = atob(b64 + '==='.slice((b64.length + 3) % 4)); bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  } else {
    code = code.replace(/[^A-Za-z0-9]/g, '');           // stars, underscores, quote marks: whatever a chat app put round it
    const tag = TAG[want];
    if (!code.startsWith(tag)) throw new Error(want === 'offer' ? 'That isn’t an invite code — it should start with PHI2' : 'That isn’t a reply code — it should start with PHR2');
    kind = code[tag.length]; bytes = from62(code.slice(tag.length + 1));
  }
  let text;
  if (kind === 'z') { const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')); text = await new Response(s).text(); }
  else text = new TextDecoder().decode(bytes);
  const d = JSON.parse(text);
  if (d.type !== want) throw new Error('That code is the wrong way round.');
  return d;
}
// Wait until the browser has found its addresses (or 4 s — enough for STUN; a relay can take longer).
function gathered(p) {
  return new Promise((res) => {
    if (p.iceGatheringState === 'complete') return res();
    const t = setTimeout(res, RELAY.length ? 8000 : 4000);
    p.addEventListener('icegatheringstatechange', () => { if (p.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
  });
}

/** One link to one other computer. Two players: one of these. The host of a bigger game holds one for each friend. */
export function makePeer() {
  let pc = null, dc = null, role = null, onMsg = () => {}, onState = () => {};
  const parts = new Map();
  let stopKnock = () => {}, waitTill = 0, knocks = 0;
  const holding = (p) => pc === p && state !== 'open' && performance.now() < waitTill;
  function keepKnocking(p, sdp) {
    const mid = (sdp.match(/^a=mid:(.*)$/m) || [])[1]?.trim() || '0', lines = sdp.split(/\r?\n/).filter((l) => l.startsWith('a=candidate:')).map((l) => l.slice(2));
    stopKnock();
    const again = () => {
      if (pc !== p || state === 'open') return stopKnock();
      if (performance.now() >= waitTill) { stopKnock(); if (p.connectionState !== 'connected') setState('failed'); return; }
      if (p.connectionState === 'connected') return;
      knocks++;
      for (const l of lines) p.addIceCandidate({ candidate: l.replace(/^candidate:\S+/, 'candidate:' + (7000000 + knocks)), sdpMid: mid }).catch(() => {});
    };
    // The clock runs in a worker: a page that is out of sight for five minutes gets its own timers once a minute only.
    let own = null; const plain = () => { own ||= setInterval(again, KNOCK_MS); };
    try {
      const at = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${KNOCK_MS})`], { type: 'text/javascript' })), w = new Worker(at);
      w.onmessage = again; w.onerror = plain;
      stopKnock = () => { stopKnock = () => {}; w.terminate(); URL.revokeObjectURL(at); clearInterval(own); };
    } catch { plain(); stopKnock = () => { stopKnock = () => {}; clearInterval(own); }; }
  }
  let found = null;
  function look(sdp) {
    found = { local: false, public: false, relay: false };
    for (const [, ip, typ] of sdp.matchAll(/^a=candidate:\S+ \d+ \S+ \d+ (\S+) \d+ typ (\w+)/gm)) {
      if (typ === 'relay') found.relay = true;
      else if (typ === 'srflx' || !INSIDE.test(ip)) found.public = true;
      else found.local = true;
    }
  }
  let state = 'off';                                   // off | waiting | open | closed | failed

  function setState(s) { if (state === s) return; state = s; if (s === 'open') waitTill = 0; try { onState(s); } catch (e) { console.error(e); } }

  function wire(channel) {
    const ch = channel;
    dc = ch;
    // Only the CURRENT channel speaks for the link. An old one closing late (the
    // host made a new invite, the friend reloaded) used to flip a live link to
    // 'closed' — and the host handed the friend's person back to the AI crew.
    ch.onopen = () => { if (dc === ch) setState('open'); };
    ch.onclose = () => { if (dc === ch) setState('closed'); };
    ch.onerror = () => { if (dc === ch) setState('failed'); };
    ch.onmessage = (e) => {
      if (dc !== ch) return;                             // a message from a link we've already replaced
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === '~') {
        // A chunk of something big.
        const p = parts.get(m.id) || { n: m.n, got: [] };
        p.got[m.i] = m.d; parts.set(m.id, p);
        if (p.got.filter(x => x != null).length === p.n) { parts.delete(m.id); let whole; try { whole = JSON.parse(p.got.join('')); } catch { return; } deliver(whole); }
        return;
      }
      deliver(m);
    };
  }
  function deliver(m) { try { onMsg(m); } catch (e) { console.error('net message', m?.t, e); } }
  function newPeer() {
    close();
    const p = new RTCPeerConnection({ iceServers: [...STUN, ...RELAY] });
    pc = p; found = null; waitTill = 0;
    let blip = null;
    p.onconnectionstatechange = () => {
      if (pc !== p) return;                              // an old link closing
      const cs = p.connectionState;
      if (cs !== 'disconnected') { clearTimeout(blip); blip = null; }
      if (cs === 'failed') { if (!holding(p)) setState('failed'); }   // still waiting for the other one: not the end, see keepKnocking
      else if (cs === 'closed') setState('closed');
      // 'disconnected' often comes back on its own within a few seconds (Wi-Fi
      // hiccup): give it GRACE_MS before calling it gone.
      else if (cs === 'disconnected') { if (!blip) blip = setTimeout(() => { blip = null; if (pc === p && p.connectionState !== 'connected' && !holding(p)) setState('closed'); }, GRACE_MS); }
      else if (cs === 'connected' && dc?.readyState === 'open') setState('open');
    };
    return p;
  }

  /** Host: make the invite code. */
  async function hostInvite() {
    const p = newPeer(); role = 'host';
    wire(p.createDataChannel('posthaste', { ordered: true }));
    await p.setLocalDescription(await p.createOffer());
    await gathered(p); look(p.localDescription.sdp);
    setState('waiting');
    return pack(TAG.offer, p.localDescription);
  }
  /** Host: the helper's reply code closes the loop. */
  async function hostAccept(reply) {
    if (!pc || role !== 'host') throw new Error('Make an invite first.');
    const d = await unpack('answer', reply);
    const p = pc; await p.setRemoteDescription(d);
    if (pc !== p || state === 'open') return;
    waitTill = performance.now() + ACCEPT_MS; keepKnocking(p, d.sdp);
  }
  /** Helper: the host's invite → my reply code. */
  async function guestJoin(invite) {
    const d = await unpack('offer', invite);
    const p = newPeer(); role = 'guest'; waitTill = performance.now() + WAIT_MS;
    p.ondatachannel = (e) => wire(e.channel);
    await p.setRemoteDescription(d);
    await p.setLocalDescription(await p.createAnswer());
    keepKnocking(p, d.sdp);                              // before the wait for addresses: Firefox gives up after about 8 s and can not be revived, only kept from giving up
    await gathered(p); look(p.localDescription.sdp);
    setState('waiting');
    return pack(TAG.answer, p.localDescription);
  }
  let msgId = 0;
  function send(m) {
    if (!dc || dc.readyState !== 'open') return false;
    const s = JSON.stringify(m);
    try {
      if (s.length <= CHUNK) dc.send(s);
      else { const id = ++msgId, n = Math.ceil(s.length / CHUNK); for (let i = 0; i < n; i++) dc.send(JSON.stringify({ t: '~', id, i, n, d: s.slice(i * CHUNK, (i + 1) * CHUNK) })); }
      return true;
    } catch (e) { console.error('net send', e); return false; }
  }
  /** How much is queued and not yet sent (to skip a snapshot when the link is slow). */
  const backlog = () => dc?.bufferedAmount || 0;
  function close() {
    stopKnock();
    try { dc?.close(); } catch { /* already */ }
    try { pc?.close(); } catch { /* already */ }
    dc = null; pc = null; parts.clear();
    if (role) setState('off');
    role = null;
  }
  return {
    /** What this computer found out about itself for the last code it made: { local, public, relay }. Null before that. */
    netFound: () => found, /** 'host' | 'guest' | null */ netRole: () => role, isOpen: () => state === 'open', netState: () => state,
    onMessage(fn) { onMsg = fn; }, onStateChange(fn) { onState = fn; }, hostInvite, hostAccept, guestJoin, send, backlog, close,
  };
}
/** The first link, by the names it always had. */
export const first = makePeer();
export const { netFound, netRole, isOpen, netState, onMessage, onStateChange, hostInvite, hostAccept, guestJoin, send, backlog, close } = first;
