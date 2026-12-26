// Connection layer. Messages are {v, type, ...}: HELLO, WELCOME, REJECT, PING, PONG, END_GAME.
// Game messages of later stages arrive through Net.onMessage.
(() => {
  const V = 1, CONNECT = 25000, AWAY = 10000, DEAD = 45000, RETRY = 2000, HOST_KEY = 'dod-host';
  const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
  const read = (store, k) => { try { return JSON.parse(store.getItem(k)); } catch { return null; } };
  const write = (store, k, v) => { try { v ? store.setItem(k, JSON.stringify(v)) : store.removeItem(k); } catch { /* storage blocked */ } };
  let peer = null, conn = null, S = null, seen = 0, timer = null, linked = false, away = false, probe = null, lock = null;
  const saveHost = v => { write(sessionStorage, HOST_KEY, v); write(localStorage, HOST_KEY, v); }; // localStorage survives a closed tab
  let tries = 0, ice = 'new', hiddenAt = 0;
  const options = relay => (window.DOD_ICE && window.DOD_ICE.length ? { config: { iceServers: window.DOD_ICE, ...(relay && { iceTransportPolicy: 'relay' }) } } : undefined);
  const lost = () => {
    if (linked) return 'Lost the host. Trying again.';
    if (!peer || !peer.open) return 'Cannot reach the PeerJS introduction service. Trying again.';
    if (ice === 'new') return 'Player 1’s page did not answer. Ask them to bring the game on screen or reload it. Trying again.';
    return `Player 1 answered, but no network route opened (${ice}). Trying again.`;
  };
  const Net = { onStatus: () => {}, onMessage: () => {} };
  const status = (state, note = '') => {
    const detail = { state, note, role: S && S.role, code: S && `${S.room}.${S.key}` };
    dispatchEvent(new CustomEvent('net', { detail }));
    Net.onStatus(detail);
  };
  const post = (c, type, data) => { if (!c || !c.open) return false; c.send({ ...data, v: V, type }); return true; };
  Net.send = (type, data) => post(conn, type, data);
  // the signalling socket only introduces the players, so restore it without touching a working link
  const resignal = () => { if (peer && peer.disconnected && !peer.destroyed) peer.reconnect(); };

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
    if (S.role === 'host') saveHost(null);
    else { write(localStorage, `dod-${S.room}`, null); history.replaceState(null, '', location.pathname + location.search); }
    teardown(); S = null; status(state, note);
  }
  function drop(c) {
    if (c !== conn) return;
    conn = null; away = false;
    if (S.role === 'host') { c.close(); status('waiting', 'Player 2 lost the connection. Waiting for them to return.'); }
    else retry(lost());
  }

  function receive(c, m) {
    if (!S || !m || m.v !== V || typeof m.type !== 'string') return;
    if (S.role === 'host' && c !== conn) { // not yet admitted: only a valid HELLO counts
      if (m.type !== 'HELLO') return;
      const reason = m.key !== S.key ? 'That invitation is not valid.' : S.token && m.token !== S.token ? 'This game already has two players.' : '';
      if (reason) { post(c, 'REJECT', { reason }); setTimeout(() => c.close(), 500); return; }
      const old = conn; conn = c; seen = Date.now();
      if (old) { post(old, 'REJECT', { reason: 'You joined from another tab.' }); setTimeout(() => old.close(), 500); }
      linked = true; away = false;
      const resumed = !!S.token;
      S.token = S.token || (/^[0-9a-f]{24}$/.test(m.token) ? m.token : rand());
      saveHost(S);
      post(c, 'WELCOME', { token: S.token, resumed });
      return status('connected');
    }
    if (c !== conn) return;
    seen = Date.now();
    if (away) { away = false; status('connected'); }
    if (m.type === 'PING') post(c, 'PONG');
    else if (m.type === 'END_GAME') stop('ended', 'The other player ended the game.');
    else if (m.type === 'REJECT' && S.role === 'guest') { teardown(); S = null; status('ended', String(m.reason)); }
    else if (m.type === 'WELCOME' && S.role === 'guest') { linked = true; tries = 0; status('connected'); }
    else if (m.type !== 'PONG') Net.onMessage(m);
  }
  function wire(c) {
    c.on('data', m => receive(c, m));
    c.on('close', () => drop(c));
    c.on('error', e => { console.warn(e); if (!c.open) drop(c); }); // an error on an open link is not a lost link
  }
  function heartbeat() {
    resignal();
    const quiet = Date.now() - seen, guest = S.role === 'guest', open = !!(conn && conn.open);
    if (guest && !linked && quiet > CONNECT) return retry(lost());
    if (guest && linked && quiet > DEAD && document.visibilityState === 'visible') return retry(lost());
    if (!guest && peer && peer.destroyed && !open) return retry('Reopening the room.');
    // silence alone never closes a link: a phone in another app simply stops answering for a while
    if (open && linked && !away && quiet > AWAY) { away = true; status('away', 'Your opponent’s page is paused or their network dropped. The game waits for them.'); }
    post(conn, 'PING');
    timer = setTimeout(heartbeat, 3000);
  }
  function openRoom() {
    const me = peer = new Peer(S.room, options());
    me.on('open', () => { if (me === peer && !conn) status('waiting', 'Send Player 2 the invitation link.'); });
    me.on('connection', c => { if (me === peer) wire(c); });
    me.on('disconnected', () => { if (me === peer && !me.destroyed) me.reconnect(); });
    // after a refresh the server may hold the old ID briefly, so keep trying
    me.on('error', e => { if (me === peer && !(conn && conn.open) && (me.destroyed || e.type === 'unavailable-id')) retry('Reopening the room.'); });
    clearTimeout(timer); heartbeat();
  }
  function dial() {
    const me = peer = new Peer(undefined, options(tries++ % 2 === 1));
    linked = false; ice = 'new';
    seen = Date.now();
    me.on('open', () => {
      if (me !== peer || conn) return;
      const c = conn = me.connect(S.room, { reliable: true }); // default format splits large messages
      wire(c);
      c.on('iceStateChanged', state => { if (c === conn) ice = state; });
      c.on('open', () => post(c, 'HELLO', { key: S.key, token: S.token }));
    });
    me.on('disconnected', () => { if (me === peer) resignal(); });
    me.on('error', e => {
      if (me !== peer) return;
      console.warn(e.type, e);
      if (linked && conn && conn.open) return; // the direct link still works
      retry(e.type === 'peer-unavailable' ? 'Player 1 is not reachable. Their game page must be open and on screen. Trying again.' : `Connection problem (${e.type}). Trying again.`);
    });
    clearTimeout(timer); heartbeat();
  }

  Net.host = saved => {
    S = saved || { role: 'host', room: `dod-${rand()}`, key: rand(), token: null };
    saveHost(S);
    status('connecting'); openRoom();
  };
  Net.join = code => {
    const [room, key] = String(code).trim().split('#join=').pop().split('.');
    if (!/^dod-[0-9a-f]{24}$/.test(room) || !/^[0-9a-f]{24}$/.test(key || '')) return status('idle', 'That code is incomplete. Paste the whole link or code.');
    S = { role: 'guest', room, key, token: read(localStorage, `dod-${room}`) || rand() };
    write(localStorage, `dod-${room}`, S.token);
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
  // Coming back from another app or tab: check the link at once and rebuild it only if it is really gone.
  function resume() {
    if (!S || document.visibilityState !== 'visible') return;
    seen = Date.now();
    keepAwake();
    const away_ms = hiddenAt ? Date.now() - hiddenAt : 0;
    hiddenAt = 0;
    if (away_ms > 3000 && !(conn && conn.open && linked)) { teardown(); return S.role === 'host' ? openRoom() : dial(); } // start afresh
    if (!peer) { clearTimeout(timer); return S.role === 'host' ? openRoom() : dial(); } // skip the retry delay
    resignal();
    post(conn, 'PING');
    clearTimeout(probe);
    probe = setTimeout(() => {
      if (!S || S.role !== 'guest' || !linked) return;
      const pc = conn && conn.peerConnection;
      if (!conn || !conn.open || (pc && ['failed', 'closed', 'disconnected'].includes(pc.connectionState))) retry(lost());
    }, 4000);
  }
  async function keepAwake() { // stops the screen from sleeping during a game, where supported
    try { if (navigator.wakeLock && (!lock || lock.released)) lock = await navigator.wakeLock.request('screen'); } catch { /* not allowed */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') hiddenAt = Date.now(); else resume(); });
  document.addEventListener('click', () => { if (S) keepAwake(); });
  addEventListener('online', () => { hiddenAt = 1; resume(); }); // new network: register afresh
  addEventListener('focus', resume);
  Net.lastGame = () => read(localStorage, HOST_KEY);
  addEventListener('hashchange', () => location.reload());
  addEventListener('pagehide', e => { if (!e.persisted) teardown(); });
  addEventListener('pageshow', e => { if (e.persisted) resume(); });
  window.Net = Net;
})();
