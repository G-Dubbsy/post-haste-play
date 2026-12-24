// src/game/net.js — two players, one job site: the link between them.
// Asked for 2026-10-03: "add multiplayer".
//
// A direct browser-to-browser link (WebRTC data channel). No game server: the
// two players swap two codes — the host's INVITE, then the helper's REPLY —
// by text message or anything else. A public STUN server tells each browser
// its own internet address; the game itself goes straight between the two.
// Some phone networks block direct links: then both should try on Wi-Fi.
//
// Messages are JSON. Big ones (the job itself) go in chunks.

const STUN = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
const CHUNK = 15000;
const TAG = { offer: 'PHI1.', answer: 'PHR1.' };

let pc = null, dc = null, role = null, onMsg = () => {}, onState = () => {};
const parts = new Map();
const GRACE_MS = 8000;
// A friend's page waits this long for the host to paste the reply. The browser itself
// gives up after 15 s with no answer, and the host's router lets nothing in until the
// host has the reply, so no two people at two homes were ever fast enough (found
// 2026-12-23, the first try from two homes). Until the link opens the friend's page
// hands the browser the host's addresses again under a new label: it tries again, and
// the friend's own router stays open to the host.
const WAIT_MS = 10 * 60000, KNOCK_MS = 5000;
let knock = null, waitTill = 0, knocks = 0;
const holding = (p) => pc === p && role === 'guest' && state !== 'open' && performance.now() < waitTill;
function keepKnocking(p, sdp) {
  const mid = (sdp.match(/^a=mid:(.*)$/m) || [])[1]?.trim() || '0', lines = sdp.split(/\r?\n/).filter((l) => l.startsWith('a=candidate:')).map((l) => l.slice(2));
  clearInterval(knock);
  knock = setInterval(() => {
    if (pc !== p || state === 'open') { clearInterval(knock); knock = null; return; }
    if (performance.now() >= waitTill) { clearInterval(knock); knock = null; if (p.connectionState !== 'connected') setState('failed'); return; }
    if (p.connectionState === 'connected') return;
    knocks++;
    for (const l of lines) p.addIceCandidate({ candidate: l.replace(/^candidate:\S+/, 'candidate:' + (7000000 + knocks)), sdpMid: mid }).catch(() => {});
  }, KNOCK_MS);
}
let state = 'off';                                   // off | waiting | open | closed | failed

export const netRole = () => role;                   // 'host' | 'guest' | null
export const isOpen = () => state === 'open';
export const netState = () => state;
export function onMessage(fn) { onMsg = fn; }
export function onStateChange(fn) { onState = fn; }
function setState(s) { if (state === s) return; state = s; if (s === 'open') waitTill = 0; try { onState(s); } catch (e) { console.error(e); } }

// ── Codes: the session description, deflated and base64url'd ──────────────
async function pack(tag, desc) {
  const raw = new TextEncoder().encode(JSON.stringify({ type: desc.type, sdp: desc.sdp }));
  let bytes = raw;
  if (typeof CompressionStream !== 'undefined') {
    const s = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    bytes = new Uint8Array(await new Response(s).arrayBuffer());
    tag += 'z';
  } else tag += 'r';
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  return tag + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function unpack(want, code) {
  code = String(code || '').replace(/\s+/g, '');
  const tag = TAG[want];
  if (!code.startsWith(tag)) throw new Error(want === 'offer' ? 'That isn’t an invite code — it should start with PHI1.' : 'That isn’t a reply code — it should start with PHR1.');
  const kind = code[tag.length], b64 = code.slice(tag.length + 1).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '==='.slice((b64.length + 3) % 4)), bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  let text;
  if (kind === 'z') { const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')); text = await new Response(s).text(); }
  else text = new TextDecoder().decode(bytes);
  const d = JSON.parse(text);
  if (d.type !== want) throw new Error('That code is the wrong way round.');
  return d;
}
// Wait until the browser has found its addresses (or 4 s — enough for STUN).
function gathered(p) {
  return new Promise((res) => {
    if (p.iceGatheringState === 'complete') return res();
    const t = setTimeout(res, 4000);
    p.addEventListener('icegatheringstatechange', () => { if (p.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
  });
}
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
  const p = new RTCPeerConnection({ iceServers: STUN });
  pc = p;
  let blip = null;
  p.onconnectionstatechange = () => {
    if (pc !== p) return;                              // an old link closing
    const cs = p.connectionState;
    if (cs !== 'disconnected') { clearTimeout(blip); blip = null; }
    if (cs === 'failed') { if (!holding(p)) setState('failed'); }   // a friend still waiting for the host: not the end, see keepKnocking
    else if (cs === 'closed') setState('closed');
    // 'disconnected' often comes back on its own within a few seconds (Wi-Fi
    // hiccup): give it GRACE_MS before calling it gone.
    else if (cs === 'disconnected') { if (!blip) blip = setTimeout(() => { blip = null; if (pc === p && p.connectionState !== 'connected' && !holding(p)) setState('closed'); }, GRACE_MS); }
    else if (cs === 'connected' && dc?.readyState === 'open') setState('open');
  };
  return p;
}

/** Host: make the invite code. */
export async function hostInvite() {
  const p = newPeer(); role = 'host';
  wire(p.createDataChannel('posthaste', { ordered: true }));
  await p.setLocalDescription(await p.createOffer());
  await gathered(p);
  setState('waiting');
  return pack(TAG.offer, p.localDescription);
}
/** Host: the helper's reply code closes the loop. */
export async function hostAccept(reply) {
  if (!pc || role !== 'host') throw new Error('Make an invite first.');
  const d = await unpack('answer', reply);
  await pc.setRemoteDescription(d);
}
/** Helper: the host's invite → my reply code. */
export async function guestJoin(invite) {
  const d = await unpack('offer', invite);
  const p = newPeer(); role = 'guest'; waitTill = performance.now() + WAIT_MS;
  p.ondatachannel = (e) => wire(e.channel);
  await p.setRemoteDescription(d);
  await p.setLocalDescription(await p.createAnswer());
  await gathered(p);
  setState('waiting');
  keepKnocking(p, d.sdp);
  return pack(TAG.answer, p.localDescription);
}
let msgId = 0;
export function send(m) {
  if (!dc || dc.readyState !== 'open') return false;
  const s = JSON.stringify(m);
  try {
    if (s.length <= CHUNK) dc.send(s);
    else { const id = ++msgId, n = Math.ceil(s.length / CHUNK); for (let i = 0; i < n; i++) dc.send(JSON.stringify({ t: '~', id, i, n, d: s.slice(i * CHUNK, (i + 1) * CHUNK) })); }
    return true;
  } catch (e) { console.error('net send', e); return false; }
}
/** How much is queued and not yet sent (to skip a snapshot when the link is slow). */
export const backlog = () => dc?.bufferedAmount || 0;
export function close() {
  clearInterval(knock); knock = null;
  try { dc?.close(); } catch { /* already */ }
  try { pc?.close(); } catch { /* already */ }
  dc = null; pc = null; parts.clear();
  if (role) setState('off');
  role = null;
}
