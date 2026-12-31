// Create/join controls and opponent status.
(() => {
  const $ = id => document.getElementById(id);
  const TEXT = { idle: 'No game yet', connecting: 'Connecting', waiting: 'Opponent offline', reconnecting: 'Reconnecting', connected: 'Opponent connected', away: 'Opponent away', ended: 'Game over' };
  Net.onStatus = ({ state, note, role, code }) => {
    const playing = !!role;
    $('resume').hidden = playing || !Net.lastGame();
    $('status').textContent = TEXT[state];
    $('status').dataset.state = state;
    $('menu').dataset.state = state;
    $('note').textContent = note;
    $('start').hidden = playing;
    $('debugRow').hidden = role === 'guest';
    $('end').hidden = !playing;
    $('invite').hidden = !(role === 'host' && state !== 'connected');
    if (role === 'host') { $('link').value = `${location.href.split('#')[0]}#join=${code}`; }
    $('seat').textContent = role ? `You are Player ${role === 'host' ? 1 : 2}` : '';
  };
  $('menu').onclick = () => { document.body.classList.toggle('menu'); dispatchEvent(new Event('fit')); };
  $('create').onclick = () => Net.host();
  $('resume').onclick = () => Net.host(Net.lastGame());
  $('join').onclick = () => Net.join($('code').value);
  $('end').onclick = () => { if (confirm('End the game for both players?')) Net.end(); };
  $('copy').onclick = async () => {
    try { await navigator.clipboard.writeText($('link').value); $('copy').textContent = 'Copied'; }
    catch { $('link').select(); }
    setTimeout(() => { $('copy').textContent = 'Copy link'; }, 1500);
  };
  // asks the TURN server for a relay address, which proves it is reachable and accepts the login
  $('relay').onclick = async () => {
    const say = t => { $('relayResult').textContent = t; };
    say('Testing…');
    try {
      const pc = new RTCPeerConnection({ iceServers: window.DOD_ICE, iceTransportPolicy: 'relay' });
      let found = false;
      const done = new Promise(end => {
        pc.onicecandidate = e => { if (e.candidate && e.candidate.candidate.includes(' typ relay')) found = true; if (found || !e.candidate) end(); };
        setTimeout(end, 10000);
      });
      pc.createDataChannel('test');
      await pc.setLocalDescription(await pc.createOffer());
      await done; pc.close();
      say(found ? 'Relay works on this network.' : 'Relay not reachable: check the login in config.js, or this network blocks it.');
    } catch (e) { say(`Relay test failed: ${e.message}`); }
  };
  if (matchMedia('(pointer: coarse)').matches) {
    const safe = $('safe');
    safe.style.cssText = 'position:fixed;inset:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
    $('lobby').append(MobileView.checkbox());
    // no redraw needed: the CSS follows the stage size
    MobileView.init(safe, $('stage'), () => dispatchEvent(new Event('fit')));
  }
  Net.start();
})();
