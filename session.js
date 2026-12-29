// Carries moves and views between the two seats: INIT, ACTION, VIEW, ERROR.
(() => {
  let role = null, n = Date.now(), asking = null, got = false, pov = 0;
  const box = document.getElementById('debugMode');
  try { box.checked = localStorage.getItem('dod-debug') === '1'; } catch { /* storage blocked */ }
  box.addEventListener('change', async () => {
    try { localStorage.setItem('dod-debug', box.checked ? '1' : '0'); } catch { /* storage blocked */ }
    if (role === 'host') { await Host.setDebug(box.checked); await push(); }
  });
  const emit = (type, detail) => dispatchEvent(new CustomEvent(type, { detail }));
  async function push() {
    let mine = await Host.view(pov);
    if (!mine) return;
    if (pov && !mine.debug) { pov = 0; mine = await Host.view(0); }
    emit('view', mine);
    Net.send('VIEW', { view: await Host.view(1) });
  }
  addEventListener('net', ({ detail: d }) => {
    role = d.role || null;
    if (role === 'host') Host.open(d.code.split('.')[0]).then(async () => {
      if (d.state === 'connected') await Host.ensure(); // do not wait for the guest's request to start setup
      await Host.setDebug(box.checked);
      await push();
    });
    else if (!role) { pov = 0; Host.clear(); }
    clearInterval(asking);
    if (role === 'guest' && d.state === 'connected') { // ask again until the first view arrives
      got = false; Net.send('INIT');
      asking = setInterval(() => (got ? clearInterval(asking) : Net.send('INIT')), 3000);
    }
  });
  Net.onMessage = async m => {
    if (role === 'host') {
      if (m.type === 'INIT') { await Host.ensure(); return push(); }
      if (m.type !== 'ACTION') return;
      const error = await Host.act(1, m.n, m.name, m.args);
      if (error) Net.send('ERROR', { n: m.n, message: error });
      return push(); // also resyncs the guest after a refused move
    }
    if (m.type === 'VIEW') { got = true; emit('view', m.view); }
    if (m.type === 'ERROR') emit('refused', String(m.message));
  };
  window.Session = {
    switchPov() { if (role === 'host') { pov = 1 - pov; push(); } },
    async act(name, args) {
      n += 1;
      if (role === 'guest') {
        if (!Net.send('ACTION', { n, name, args })) emit('refused', 'Not connected to Player 1, so your choice was not sent. Try again once connected.');
        return;
      }
      const error = await Host.act(pov, n, name, args, true);
      if (error) emit('refused', error);
      await push();
    },
  };
  addEventListener('refused', e => { document.getElementById('note').textContent = e.detail; });
})();
