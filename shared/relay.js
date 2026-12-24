// shared/relay.js: the relay servers for two players (TURN), for when two routers refuse a direct link. Each one is
//   { urls, username, credential }      urls may be a list, such as ['turn:host:3478?transport=udp', 'turns:host:443?transport=tcp']
// An empty list means direct links only. Whatever is written here can be read by anybody who opens the page.
export const RELAY = [];
