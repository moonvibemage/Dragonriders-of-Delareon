// STUN finds a direct route; the TURN relay carries the game when networks block one.
// This file is public on GitHub Pages, so anyone can read these credentials.
(() => {
  const username = '000000002113604521', credential = 'FvCkPdQvE97jm22Iap2XrbL+tCY=';
  window.DOD_ICE = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:free.expressturn.com:3478' },
    { urls: ['turn:free.expressturn.com:3478?transport=udp', 'turn:free.expressturn.com:3478?transport=tcp'], username, credential },
  ];
})();
