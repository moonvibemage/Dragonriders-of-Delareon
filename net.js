// Connection layer. Messages are {v, type, ...}: HELLO, WELCOME, REJECT, PING, PONG, END_GAME.
// Game messages of later stages arrive through Net.onMessage.
(() => {
  const V = 1, TIMEOUT = 10000, RETRY = 2000, HOST_KEY = 'dod-host';
  const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
  const read = (store, k) => { try { return JSON.parse(store.getItem(k)); } catch { return null; } };
  const write = (store, k, v) => { try { v ? store.setItem(k, JSON.stringify(v)) : store.removeItem(k); } catch { /* storage blocked */ } };
  let peer = null, conn = null, S = null, seen = 0, timer = null;
  const Net = { onStatus: () => {}, onMessage: () => {} };
  const status = (state, note = '') => {
    const detail = { state, note, role: S && S.role, code: S && `${S.room}.${S.key}` };
    dispatchEvent(new CustomEvent('net', { detail }));
    Net.onStatus(detail);
  };
  const post = (c, type, data) => { if (c && c.open) c.send({ ...data, v: V, type }); };
  Net.send = (type, data) => post(conn, type, data);

  function teardown() {
    clearTimeout(timer); timer = null;
    const old = peer; peer = conn = null;
    if (old) old.destroy();
  }
  function retry(note) {
    teardown();
    status('reconnecting', note);
    timer = setTimeout(S.role === 'host' ? openRoom : dial, RETRY);
  }
  function stop(state, note) {
    if (!S) return;
    if (S.role === 'host') write(sessionStorage, HOST_KEY, null);
    else { write(localStorage, `dod-${S.room}`, null); history.replaceState(null, '', location.pathname + location.search); }
    teardown(); S = null; status(state, note);
  }
  function drop(c) {
    if (c !== conn) return;
    conn = null;
    if (S.role === 'host') { c.close(); status('waiting', 'Player 2 lost the connection. Waiting for them to return.'); }
    else retry('Lost the host. Trying again.');
  }

  function receive(c, m) {
    if (!S || !m || m.v !== V || typeof m.type !== 'string') return;
    if (S.role === 'host' && c !== conn) { // not yet admitted: only a valid HELLO counts
      if (m.type !== 'HELLO') return;
      const reason = m.key !== S.key ? 'That invitation is not valid.' : S.token && m.token !== S.token ? 'This game already has two players.' : '';
      if (reason) { post(c, 'REJECT', { reason }); setTimeout(() => c.close(), 500); return; }
      const old = conn; conn = c; seen = Date.now();
      if (old) { post(old, 'REJECT', { reason: 'You joined from another tab.' }); setTimeout(() => old.close(), 500); }
      const resumed = !!S.token;
      S.token = S.token || rand();
      write(sessionStorage, HOST_KEY, S);
      post(c, 'WELCOME', { token: S.token, resumed });
      return status('connected');
    }
    if (c !== conn) return;
    seen = Date.now();
    if (m.type === 'PING') post(c, 'PONG');
    else if (m.type === 'END_GAME') stop('ended', 'The other player ended the game.');
    else if (m.type === 'REJECT' && S.role === 'guest') { teardown(); S = null; status('ended', String(m.reason)); }
    else if (m.type === 'WELCOME' && S.role === 'guest') { S.token = m.token; write(localStorage, `dod-${S.room}`, m.token); status('connected'); }
    else if (m.type !== 'PONG') Net.onMessage(m);
  }
  function wire(c) {
    c.on('data', m => receive(c, m));
    c.on('close', () => drop(c));
    c.on('error', () => drop(c));
  }
  function heartbeat() {
    if (conn && Date.now() - seen > TIMEOUT) return drop(conn);
    if (S.role === 'guest' && Date.now() - seen > TIMEOUT) return retry('No answer from the host. Trying again.');
    post(conn, 'PING');
    timer = setTimeout(heartbeat, 3000);
  }
  function openRoom() {
    const me = peer = new Peer(S.room);
    me.on('open', () => { if (me === peer && !conn) status('waiting', 'Send Player 2 the invitation link.'); });
    me.on('connection', c => { if (me === peer) wire(c); });
    me.on('disconnected', () => { if (me === peer && !me.destroyed) me.reconnect(); });
    // after a refresh the server may hold the old ID briefly, so keep trying
    me.on('error', e => { if (me === peer && (me.destroyed || e.type === 'unavailable-id')) retry('Reopening the room.'); });
    clearTimeout(timer); heartbeat();
  }
  function dial() {
    const me = peer = new Peer();
    seen = Date.now();
    me.on('open', () => {
      if (me !== peer) return;
      const c = conn = me.connect(S.room, { reliable: true, serialization: 'json' });
      wire(c);
      c.on('open', () => post(c, 'HELLO', { key: S.key, token: S.token }));
    });
    me.on('error', e => { if (me === peer) retry(e.type === 'peer-unavailable' ? 'Host not found. Trying again.' : 'Connection problem. Trying again.'); });
    clearTimeout(timer); heartbeat();
  }

  Net.host = saved => {
    S = saved || { role: 'host', room: `dod-${rand()}`, key: rand(), token: null };
    write(sessionStorage, HOST_KEY, S);
    status('connecting'); openRoom();
  };
  Net.join = code => {
    const [room, key] = String(code).trim().split('#join=').pop().split('.');
    if (!/^dod-[0-9a-f]{24}$/.test(room) || !/^[0-9a-f]{24}$/.test(key || '')) return status('idle', 'That code is incomplete. Paste the whole link or code.');
    S = { role: 'guest', room, key, token: read(localStorage, `dod-${room}`) };
    history.replaceState(null, '', `#join=${room}.${key}`);
    status('connecting'); dial();
  };
  Net.end = () => { post(conn, 'END_GAME'); const s = S; setTimeout(() => { if (S === s) stop('ended', 'You ended the game.'); }, 200); };
  Net.start = () => {
    if (!window.Peer) return status('ended', 'The connection library did not load. Check your network and reload.');
    const saved = read(sessionStorage, HOST_KEY);
    if (location.hash.startsWith('#join=')) Net.join(location.hash);
    else if (saved) Net.host(saved);
    else status('idle');
  };
  addEventListener('hashchange', () => location.reload());
  addEventListener('pagehide', teardown);
  addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  window.Net = Net;
})();
