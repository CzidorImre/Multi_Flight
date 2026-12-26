// Player side of the network: one WebSocket, a shared clock, and a short history per pilot for smooth playback.
import { VERSION, RATE, packState, readWorld, sampleTrack, F } from './proto.js';
export function createNet(base = '') { // base: address of the server, empty when it is the one that sent this page
  const N = { base, can: false, on: false, id: 0, room: '', info: null, players: new Map(), rtt: 0 }, H = {}; let ws = null, want = null, tries = 0, off = 0, best = 1e9, last = 0, pt = 0, rt = 0;
  N.on_ = (k, f) => { H[k] = f; }; const fire = (k, m) => H[k] && H[k](m);
  const U32 = 4294967296, clock = () => performance.timeOrigin + performance.now(); // finer than Date.now(), which only counts whole milliseconds and makes others stutter
  N.now = () => clock() + off;
  N.root = () => N.base || location.origin + location.pathname.replace(/[^/]*$/, '');
  N.probe = async (ms = 5000) => { if (!/^https?:/.test(N.root())) return null; const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(N.root() + 'api/info', { cache: 'no-store', signal: c.signal }), j = r.ok ? await r.json() : null; N.can = !!(j && j.game === 'multi-flight'); N.info = N.can ? j : null; } catch { N.can = false; N.info = null; } clearTimeout(t); return N.info; };
  N.send = (o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
  const add = (p) => { const q = N.players.get(p.id); if (q) Object.assign(q, p); else N.players.set(p.id, { ...p, tr: [], gap: 0.12, want: 0.12, at: 0, seen: 0, say: '', sayT: 0 }); };
  const ping = () => N.send({ k: 'ping', t: clock() });
  function open(first) {
    return new Promise((ok, no) => {
      let s; try { s = new WebSocket(N.root().replace(/^http/, 'ws') + 'ws'); } catch (e) { return no(e); } s.binaryType = 'arraybuffer'; ws = s; let up = false; const slow = setTimeout(() => { if (!up) s.close(); }, 9000);
      s.onopen = () => N.send({ k: 'hi', v: VERSION, ...want });
      s.onmessage = (e) => {
        if (typeof e.data !== 'string') { const now = N.now() >>> 0, wall = performance.now(); for (const [id, b] of readWorld(e.data)) { const q = N.players.get(id); if (!q) continue; const l = q.tr[q.tr.length - 1]; if (l && b.t <= l.t) continue; q.tr.push(b); if (q.tr.length > 24) q.tr.shift(); const need = Math.min(1.2, Math.max(0.08, (now - b.t) / 1000 + (l ? Math.min(0.6, (b.t - l.t) / 1000) : 0.07) * 1.12 + 0.02)); q.want += (need - q.want) * (need > q.want ? 0.35 : 0.02); q.seen = wall; } return; }
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (m.k === 'pong') { const r = clock() - m.t; if (r <= best + 4 || r < 40) { const o = m.s - (m.t + r / 2), e = o - off; off = best > 1e8 || Math.abs(e) > 80 ? o : off + e * 0.2; best = Math.min(best, r); } N.rtt = N.rtt ? N.rtt * 0.8 + r * 0.2 : r; return; }
        if (m.k === 'you') { up = true; clearTimeout(slow); tries = 0; N.on = true; N.id = m.id; N.room = m.room; want.room = m.room; off = m.now - clock(); best = 1e9; N.players.clear(); m.players.forEach(add); for (let i = 0; i < 5; i++) setTimeout(ping, 60 + i * 250); clearInterval(pt); pt = setInterval(ping, 5000); fire(first ? 'joined' : 'back', m); return ok(m); }
        if (m.k === 'no') { want = null; clearTimeout(slow); return no(Object.assign(new Error(m.why), { map: m.map })); }
        if (m.k === 'in' || m.k === 'is') add(m.p); if (m.k === 'say') { const q = N.players.get(m.id); if (q) { q.say = m.i; q.sayT = performance.now(); } } fire(m.k, m); if (m.k === 'out') N.players.delete(m.id);
      };
      s.onclose = () => { clearTimeout(slow); if (ws !== s) return; const was = N.on; N.on = false; clearInterval(pt); if (!up && first) return no(new Error('unreachable')); if (!want) return; if (was) fire('lost'); clearTimeout(rt); rt = setTimeout(() => { if (want) open(false).catch(() => {}); }, Math.min(15000, 800 * 2 ** tries++)); };
    });
  }
  N.join = (room, me) => { N.leave(); want = { room, ...me }; tries = 0; return open(true).catch((e) => { want = null; throw e; }); };
  N.leave = () => { want = null; clearTimeout(rt); clearInterval(pt); N.on = false; N.players.clear(); if (ws) { const s = ws; ws = null; try { s.close(); } catch { /* already closed */ } } };
  // closing the page leaves at once, coming back to it with the back button joins again
  addEventListener('pagehide', () => { if (!ws) return; const s = ws; ws = null; N.on = false; clearTimeout(rt); clearInterval(pt); try { s.close(); } catch { /* already closed */ } }); addEventListener('pageshow', (e) => { if (e.persisted && want) open(false).catch(() => {}); });
  N.me = (o) => { if (want) Object.assign(want, o); N.send({ k: 'me', ...want }); };
  N.state = (p, f, held) => { if (!N.on || !ws || ws.readyState !== 1) return; const t = performance.now(); if (t - last < 1000 / (N.players.size ? RATE : 1.5) - 4) return; last = t; ws.send(packState({ t: N.now() >>> 0, p: p.pos, q: p.q, v: held ? [0, 0, 0] : p.vel, d: [p.d.a, p.d.e, p.d.r], rpm: p.rpm, flap: p.flapPos, gear: p.gearPos, f })); };
  // where another pilot is right now (played back a fraction of a second late so it can be smooth)
  // the delay itself changes gently, so a slow packet stretches time a little and never makes a plane jump
  N.where = (q) => { const wall = performance.now(); if (!q.tr.length || wall - q.seen > 5000) return null; const dt = Math.min(0.1, (wall - (q.at || wall)) / 1000), e = q.want - q.gap; q.at = wall; q.gap = Math.abs(e) > 0.6 ? q.want : q.gap + Math.max(-0.04 * dt, Math.min(0.2 * dt, e)); return sampleTrack(q.tr, (N.now() % U32) - q.gap * 1000); };
  N.F = F; return N;
}
