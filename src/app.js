// The Android app shows this same game in a WebView. Its phone side hands over a small object called MultiFlight, see android/.
const A = typeof window !== 'undefined' && window.MultiFlight && typeof window.MultiFlight.version === 'function' ? window.MultiFlight : null, [name, code] = A ? String(A.version()).split(' ') : [];
export const app = A && {
  name, code: +code || 0,
  get server() { return String(A.server() || ''); }, set server(v) { A.keep(v); }, // the address that worked last time
  // asks every address on the Wi-Fi for a game server. Answers with the first one that says yes, or with nothing
  find: () => new Promise((ok) => { const t = setTimeout(() => ok(''), 12000); window.__found = (h) => { clearTimeout(t); ok(String(h || '')); }; A.find(); }),
  share: (text) => A.share(text), open: (url) => A.open(url),
  flying: (on) => A.flying(!!on), // keeps the back gesture off the edges, where the stick is
};
// what somebody types as an address, as a full one: "192.168.1.5" becomes "http://192.168.1.5:8480/"
export function serverUrl(v) {
  const s = String(v || '').trim().replace(/\s+/g, ''); if (!s) return ''; const given = /^https?:\/\//i.test(s); let u; try { u = new URL(given ? s : 'http://' + s); } catch { return ''; }
  if (!u.hostname || !/^[a-z0-9.-]+$|^\[[0-9a-f:]+\]$/i.test(u.hostname) || u.username || u.password) return '';
  return `${u.protocol}//${u.hostname}${u.port ? ':' + u.port : given ? '' : ':8480'}/`;
}
export const shortUrl = (u) => String(u || '').replace(/^http:\/\//, '').replace(/\/$/, '');
