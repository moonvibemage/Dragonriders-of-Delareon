// Create/join controls and opponent status.
(() => {
  const $ = id => document.getElementById(id);
  const TEXT = { idle: 'No game yet', connecting: 'Connecting', waiting: 'Opponent offline', reconnecting: 'Reconnecting', connected: 'Opponent connected', ended: 'Game over' };
  Net.onStatus = ({ state, note, role, code }) => {
    const playing = !!role;
    $('status').textContent = TEXT[state];
    $('status').dataset.state = state;
    $('note').textContent = note;
    $('start').hidden = playing;
    $('end').hidden = !playing;
    $('invite').hidden = !(role === 'host' && state !== 'connected');
    if (role === 'host') { $('link').value = `${location.href.split('#')[0]}#join=${code}`; }
    $('seat').textContent = role ? `You are Player ${role === 'host' ? 1 : 2}` : '';
  };
  $('create').onclick = () => Net.host();
  $('join').onclick = () => Net.join($('code').value);
  $('end').onclick = () => { if (confirm('End the game for both players?')) Net.end(); };
  $('copy').onclick = async () => {
    try { await navigator.clipboard.writeText($('link').value); $('copy').textContent = 'Copied'; }
    catch { $('link').select(); }
    setTimeout(() => { $('copy').textContent = 'Copy link'; }, 1500);
  };
  Net.start();
})();
